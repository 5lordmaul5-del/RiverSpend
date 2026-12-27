import turnCredentialsHandler from './turn-credentials';

// The call client requests /api/signals/ice. Serve it from the same
// session-validated Metered TURN logic as turn-credentials, without
// routing through the Edge Function or any service role key.
export default async function handler(req, res) {
  return turnCredentialsHandler(req, res);
}
