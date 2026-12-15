# RiverControl AI foundation

This branch introduces the first RiverControl data and authenticated request API.

## Supabase
- Private schema: `river_control`
- Tables: apps, operations, deployments, api_key_metadata
- Edge Function: `river-control-api` (JWT verification enabled)

## API
- GET: lists registered apps and the signed-in user's recent operations.
- POST: records an operation request as `pending`; it does not execute code or deploy anything.

## Safety boundary
This is an authenticated request queue, not yet an autonomous code executor. A future executor must add explicit administrator authorization, scoped repository access, secret management, preview builds, tests, and rollback before it can modify or publish projects.

Never store provider secrets in browser code or in the `api_key_metadata` table. That table stores references/metadata only.
