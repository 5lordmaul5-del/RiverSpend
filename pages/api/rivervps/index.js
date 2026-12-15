import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";

function fail(res, status, error) {
  return res.status(status).setHeader("Cache-Control", "no-store").json({ error });
}

async function getAdmin(req) {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return { error: "Sessione RiverSpend richiesta.", status: 401 };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return { error: "Configurazione server RiverVPS incompleta.", status: 503 };

  const db = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return { error: "Sessione non valida.", status: 401 };

  // Authorization uses trusted app_metadata only, never user-editable user_metadata.
  if (data.user.app_metadata?.role !== "admin" &&
      data.user.app_metadata?.rivervps_admin !== true) {
    return { error: "Accesso amministratore RiverVPS non autorizzato.", status: 403 };
  }
  return { db, user: data.user };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const auth = await getAdmin(req);
  if (auth.error) return fail(res, auth.status, auth.error);
  const { db, user } = auth;

  if (req.method === "GET") {
    const [hosts, instances, jobs] = await Promise.all([
      db.from("river_vps_hosts").select("id,name,provider,hypervisor,status,cpu_threads,memory_mb,storage_gb,last_heartbeat_at,created_at").order("created_at", { ascending: false }).limit(50),
      db.from("river_vps_instances").select("id,name,image_key,vcpu,memory_mb,disk_gb,status,created_at,updated_at").order("created_at", { ascending: false }).limit(50),
      db.from("river_vps_jobs").select("id,instance_id,action,status,error_code,created_at,started_at,finished_at").order("created_at", { ascending: false }).limit(30)
    ]);
    const error = hosts.error || instances.error || jobs.error;
    if (error) return fail(res, 503, "Registro RiverVPS non disponibile. Verifica prima lo schema RiverVPS.");
    return res.status(200).json({
      service: "RiverVPS Control Plane",
      mode: "design-and-queue-only",
      provisioningEnabled: false,
      hosts: hosts.data || [],
      instances: instances.data || [],
      jobs: jobs.data || []
    });
  }

  if (req.method !== "POST") return fail(res, 405, "Metodo non consentito.");
  const action = req.body?.action;
  if (action !== "provision") return fail(res, 400, "Azione non disponibile in questa fase.");

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const imageKey = typeof req.body?.imageKey === "string" ? req.body.imageKey : "";
  const vcpu = Number(req.body?.vcpu);
  const memoryMb = Number(req.body?.memoryMb);
  const diskGb = Number(req.body?.diskGb);

  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{1, thirty}$/.test(name)) {
    // Re-check below with an explicit length limit to avoid accepting arbitrary labels.
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{1,29}$/.test(name)) return fail(res, 400, "Nome server non valido (2-30 caratteri).");
  }
  if (!["ubuntu-24.04-lts"].includes(imageKey)) return fail(res, 400, "Immagine base non disponibile.");
  if (!Number.isInteger(vcpu) || vcpu < 1 || vcpu > 2 ||
      !Number.isInteger(memoryMb) || memoryMb < 512 || memoryMb > 4096 ||
      !Number.isInteger(diskGb) || diskGb < 10 || diskGb > 40) {
    return fail(res, 400, "Limite laboratorio: massimo 2 vCPU, 4096 MB RAM e 40 GB disco.");
  }

  const idempotencyKey = typeof req.headers["idempotency-key"] === "string"
    ? req.headers["idempotency-key"].slice(0, 120)
    : randomUUID();

  const { data: instance, error: instanceError } = await db.from("river_vps_instances").insert({
    tenant_user_id: user.id,
    name,
    image_key: imageKey,
    vcpu,
    memory_mb: memoryMb,
    disk_gb: diskGb,
    status: "requested"
  }).select("id,name,image_key,vcpu,memory_mb,disk_gb,status,created_at").single();

  if (instanceError || !instance) return fail(res, 503, "Impossibile registrare la richiesta VPS.");

  const { data: job, error: jobError } = await db.from("river_vps_jobs").insert({
    instance_id: instance.id,
    requested_by: user.id,
    action: "provision",
    status: "queued",
    idempotency_key: idempotencyKey,
    request: { image_key: imageKey, vcpu, memory_mb: memoryMb, disk_gb: diskGb }
  }).select("id,action,status,created_at").single();

  if (jobError || !job) {
    await db.from("river_vps_instances").delete().eq("id", instance.id);
    return fail(res, 503, "Richiesta non accodata. Nessuna macchina virtuale è stata creata.");
  }

  await db.from("river_vps_audit_events").insert({
    actor_user_id: user.id,
    event_type: "instance.provision.requested",
    resource_type: "instance",
    resource_id: instance.id,
    outcome: "accepted",
    details_redacted: { job_id: job.id, vcpu, memory_mb: memoryMb, disk_gb: diskGb, image_key: imageKey }
  });

  return res.status(202).json({
    instance,
    job,
    message: "Richiesta registrata. Non è stata creata una VM: il provisioning resta disabilitato finché non sarà installato e collaudato un host RiverVPS."
  });
}
