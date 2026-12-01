# RiverSpaceSignals — independent runtime path

This path runs the existing Next.js app in a Docker container without Vercel.
It is **not** a replacement for the Supabase backend: authentication, database,
realtime, and storage still require a configured Supabase project.

## Prerequisites
- Docker Engine + Compose
- Supabase project URL and publishable/legacy anon key

## Start
1. Copy `.env.signals.example` to `.env.signals`.
2. Fill in the two Supabase public configuration values.
3. Run: `docker compose --env-file .env.signals -f compose.signals.yml up --build -d`
4. Open: `http://localhost:3000/riverspace-signals`

## Stop
`docker compose --env-file .env.signals -f compose.signals.yml down`

## Important
- Configuration values are passed as Docker build arguments; because Next.js public variables are embedded at build time, changing them requires rebuilding the image.
- Never put a Supabase service-role key in the browser-facing environment.
- This container path does not provision Supabase, alter data, deploy to Vercel,
  or provide a live service until an operator starts it with valid configuration.
- Production runtime requires a valid Supabase URL/key. Missing runtime values
  are surfaced as a configuration error instead of being silently treated as valid.
