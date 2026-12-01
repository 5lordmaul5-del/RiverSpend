# RiverSpaceSignals — independent runtime path

This path runs RiverSpaceSignals in Docker independently of Vercel and connects its public client configuration to the existing RiverSpend Supabase project.

## Requirements
- Docker Engine + Compose

## Start
1. Copy `.env.signals.example` to `.env.signals` (these values are public client configuration).
2. Run: `docker compose --env-file .env.signals -f compose.signals.yml up --build -d`.
3. Open `http://localhost:3000/riverspace-signals`.

## Stop
`docker compose --env-file .env.signals -f compose.signals.yml down`

The URL and publishable key are public client values, not server secrets. Never place the Supabase service-role key in the browser or this file. Supabase already contains Signals-related tables and private media buckets; actual auth, realtime, file access, and two-user behavior still require functional runtime testing. This branch does not deploy or change production data.
