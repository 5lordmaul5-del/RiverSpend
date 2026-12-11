// Canonical RiverSpend CEO identity, verified against the owner and admin records
// in the canonical Supabase project. This is an identifier, not an authentication secret.
export const RIVERSPEND_OWNER_USER_ID = "dd579cdd-5365-4973-ab58-ef6579f97f73";

export function createOwnerAuthClient(createClient, supabaseUrl, publishableKey) {
  return createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export async function verifyRiverSpendOwner(client, token) {
  if (!token) return { user: null, error: new Error("Missing access token") };
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return { user: null, error: error || new Error("Invalid session") };
  if (data.user.id !== RIVERSPEND_OWNER_USER_ID) return { user: null, error: new Error("Not the RiverSpend owner") };
  return { user: data.user, error: null };
}
