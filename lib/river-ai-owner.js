// CEO authorization is derived only from trusted server-controlled metadata
// or a server-only allowlist variable. No owner identity is embedded in source.
export function createOwnerAuthClient(createClient, supabaseUrl, publishableKey) {
  return createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export async function verifyRiverSpendOwner(client, token, configuredOwnerId = process.env.RIVERSPEND_OWNER_USER_ID) {
  if (!token) return { user: null, error: new Error("Missing access token") };
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return { user: null, error: error || new Error("Invalid session") };

  const appMetadata = data.user.app_metadata || {};
  const roles = Array.isArray(appMetadata.roles) ? appMetadata.roles : [];
  const trustedRole = [appMetadata.role, appMetadata.riverspend_role, ...roles]
    .some((role) => typeof role === "string" && ["owner", "ceo", "riverspend_owner"].includes(role.toLowerCase()));
  const configuredOwner = typeof configuredOwnerId === "string" &&
    configuredOwnerId.length > 0 &&
    data.user.id === configuredOwnerId;

  if (!trustedRole && !configuredOwner) {
    return { user: null, error: new Error("Not the RiverSpend owner") };
  }
  return { user: data.user, error: null };
}
