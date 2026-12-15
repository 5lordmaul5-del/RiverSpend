# RiverAI Video Engine — HeyGen

## Scope

The shared launcher is mounted from `pages/_app.js` and is visible on:
- SpaceSignals (`/riverspace-signals`)
- ScrollChat (`/scrollchat`)
- RiverSpendShop (home route `/`)
- RiverSpendSocialNetwork routes whose pathname identifies the social network

The launcher sends a video brief to the shared server endpoint `POST /api/river-ai/heygen`. The endpoint authenticates the Supabase session and calls HeyGen Video Agent v3. The browser never receives the HeyGen API key.

## Required configuration

Set `HEYGEN_API_KEY` as a server-side environment secret on the hosting platform. Do not use a `NEXT_PUBLIC_*` name and do not commit the value. The example is documented in `.env.production.example`.

The existing Supabase public URL and publishable key must also be configured so the endpoint can validate the signed-in user.

## Cost and safety

A user must explicitly press **Crea video con HeyGen** to submit a job. Video generation may consume HeyGen API credits. The UI warns before submission. No generation runs automatically on page load.

The API requires a valid Supabase user session, validates app name and prompt length, sends an idempotency key, and returns a sanitized error for common provider failures. It does not expose provider credentials.

## Current limitations

- The HeyGen API key has not been configured or tested in this repository's hosting environment.
- No live HeyGen video has been generated as part of this code change.
- The initial status lookup supports a returned `video_id`; Video Agent job/session responses that do not return that field remain visible as an accepted request and must be checked in the HeyGen library.
- Generated videos are not yet saved to RiverSpend storage or attached automatically to posts, products, or chat messages. Those workflows require separate product-specific permissions and storage decisions.
- The launcher is a shared creation entry point, not yet a full in-app video editor or automatic publishing system.
