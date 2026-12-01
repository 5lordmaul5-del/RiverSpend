import { isToolInvocation, dispatchToolInvocation } from "./apiToolPath.mjs";

export async function authorizeToolRequest(adminClient, accessToken) {
  if (!accessToken) return { status: 401, body: { error: "Accesso richiesto." } };
  const { data: authData, error: authError } = await adminClient.auth.getUser(accessToken);
  const user = authData?.user;
  if (authError || !user) return { status: 401, body: { error: "Sessione non valida. Accedi di nuovo." } };
  const { data: ownerAccess, error: ownerError } = await adminClient
    .from("river_ai_owner_access").select("tier").eq("singleton", true).eq("user_id", user.id).maybeSingle();
  if (ownerError || ownerAccess?.tier !== "nova_ultra_power_mega") {
    return { status: 403, body: { error: "Nova Ultra Power Mega è riservata esclusivamente al proprietario RiverSpend." } };
  }
  return { status: 200, user };
}

export async function authorizedToolRequest(adminClient, accessToken, body) {
  const auth = await authorizeToolRequest(adminClient, accessToken);
  if (auth.status !== 200) return auth;
  if (!isToolInvocation(body)) return { status: 400, body: { error: "Invocazione strumento non valida." } };
  return dispatchToolInvocation(body.toolInvocation);
}
