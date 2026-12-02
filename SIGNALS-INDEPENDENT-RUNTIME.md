# RiverSpaceSignals — independent runtime path

This path runs RiverSpaceSignals in Docker independently of Vercel and connects its public client configuration to the existing RiverSpend Supabase project.

## Requirements
- Docker Engine + Compose

## Configuration
1. Copy `.env.signals.example` to `.env.signals`. It contains only public browser configuration.
2. Provide server-only values to the Docker Compose process through the host environment (or a protected secrets manager):
   - `SUPABASE_SERVICE_ROLE_KEY` **or** `SUPABASE_SECRET_KEY` for server-side administrative operations.
   - `PAYPAL_MODE=sandbox`, `PAYPAL_CLIENT_ID`, and `PAYPAL_CLIENT_SECRET` to configure PayPal sandbox.
   - `SIGNALS_LIFETIME_PAYMENTS_ENABLED=true` only when the sandbox payment flow is intentionally enabled.
   - Keep `SIGNALS_LIFETIME_LIVE_ENABLED=false`. Live payments remain disabled unless separately authorized.
3. Never put service-role, Supabase secret, or PayPal secret values in `.env.signals.example`, browser variables, Docker build args, or source control. The Compose file passes them only as runtime environment variables. Empty/missing values leave privileged operations or payments unavailable.

## Start
Run: `docker compose --env-file .env.signals -f compose.signals.yml up --build -d`.
Open `http://localhost:3000/riverspace-signals`.

## Stop
`docker compose --env-file .env.signals -f compose.signals.yml down`

The URL and publishable key are public client values, not server secrets. Supabase authentication, realtime, private file access, and two-user behavior still require functional runtime testing. This branch does not deploy or change production data.
