import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { supabase } from "../lib/supabase";

const APPS = [
  { match: "/riverspace-signals", name: "SpaceSignals", label: "Video per SpaceSignals" },
  { match: "/scrollchat", name: "ScrollChat", label: "Crea video per ScrollChat" },

  { match: "/", name: "RiverSpendShop", label: "Video per RiverSpendShop" }
];

export default function RiverAIVideoLauncher() {
  const router = useRouter();
  const isSocialNetwork = /social[-/]?network|socialnetwork/i.test(router.pathname);
  const app = isSocialNetwork
    ? { name: "RiverSpendSocialNetwork", label: "Video per la community" }
    : APPS.find((item) => item.match === "/" ? router.pathname === "/" : router.pathname === item.match || router.pathname.startsWith(item.match + "/"));
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [videoId, setVideoId] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [token, setToken] = useState("");

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setToken(data?.session?.access_token || "");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setToken(session?.access_token || ""));
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  if (!app) return null;

  async function createVideo(event) {
    event.preventDefault();
    if (!token || !prompt.trim() || busy) return;
    setBusy(true); setStatus("Invio della richiesta a HeyGen..."); setVideoId(""); setVideoUrl("");
    const key = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "rs-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    try {
      const response = await fetch("/api/river-ai/heygen", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, "Idempotency-Key": key },
        body: JSON.stringify({ app: app.name, prompt: prompt.trim() })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Richiesta non riuscita.");
      const job = body.job || {};
      const id = job.video_id || "";
      setVideoId(id);
      setStatus(body.message || "Richiesta inviata. Controlla lo stato nella libreria HeyGen.");
      if (id) {
        const check = await fetch("/api/river-ai/heygen?videoId=" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + token } });
        const result = await check.json().catch(() => ({}));
        const video = result.video || {};
        if (video.video_url) setVideoUrl(video.video_url);
        if (video.status) setStatus("Stato HeyGen: " + video.status + (video.video_url ? " · video pronto" : ""));
      }
    } catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ position: "fixed", right: 14, bottom: 18, zIndex: 9998, fontFamily: "Arial,sans-serif" }}>
      {open && <section style={{ width: "min( min( calc(100vw - 28px), 360px), 360px)", marginBottom: 10, padding: 16, borderRadius: 16, background: "#071d2b", color: "#effcff", border: "1px solid #28758a", boxShadow: "0 12px 40px #00131fcc" }}>
        <strong style={{ display: "block", fontSize: 17, marginBottom: 6 }}>RiverAI Video Engine</strong>
        <p style={{ fontSize: 13, lineHeight: 1.45, color: "#b8d7e1", margin: "0 0 12px" }}>{app.label}. Nova coordina; HeyGen genera il video.</p>
        <form onSubmit={createVideo}>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} placeholder="Descrivi il video che vuoi creare..." rows={4} style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 9, border: "1px solid #397184", background: "#0c2b3b", color: "white", resize: "vertical" }} />
          <p style={{ fontSize: 11, color: "#e7c77c", lineHeight: 1.4 }}>La generazione può consumare crediti API HeyGen. Premi crea solo quando vuoi avviare un lavoro.</p>
          <button disabled={!token || !prompt.trim() || busy} style={{ width: "100%", padding: 12, border: 0, borderRadius: 9, background: "#75e3dc", color: "#052b35", fontWeight: 800, opacity: !token || !prompt.trim() || busy ? .5 : 1 }}>{busy ? "Invio..." : token ? "Crea video con HeyGen" : "Accedi per continuare"}</button>
        </form>
        {status && <p role="status" style={{ fontSize: 12, lineHeight: 1.45, overflowWrap: "anywhere" }}>{status}</p>}
        {videoId && <p style={{ fontSize: 12 }}>ID lavoro: {videoId}</p>}
        {videoUrl && <a href={videoUrl} target="_blank" rel="noreferrer" style={{ color: "#75e3dc" }}>Apri il video generato</a>}
      </section>}
      <button onClick={() => setOpen((value) => !value)} aria-label="Apri RiverAI Video Engine" style={{ border: "1px solid #a6f4f4", borderRadius: 999, padding: "12px 16px", background: "#087e91", color: "white", fontWeight: 800, boxShadow: "0 5px 20px #00131f88" }}>✦ RiverAI Video</button>
    </div>
  );
}
