# RiverSignals Web Push (VAPID)

Web Push delivers message and incoming-call alerts when the Signals page is in the background or closed, provided the browser/OS allows notifications and the device has network connectivity.

## 1. Generate a VAPID key pair

After installing project dependencies, run:

```bash
node scripts/generate-signals-vapid.mjs
```

The script prints one public and one private key. Generate a new pair for each production environment. Do not commit the generated values, paste the private key into chat, or expose it in browser code.

## 2. Configure server environment

Set these server-side environment variables in the hosting project (Production and Preview as appropriate):

- `SIGNALS_VAPID_PUBLIC_KEY`
- `SIGNALS_VAPID_PRIVATE_KEY` (secret; never use a NEXT_PUBLIC_ prefix)
- `SIGNALS_VAPID_SUBJECT` (a valid mailto: contact or HTTPS contact URL)

The public key is returned to the browser only by the authenticated app's public-key endpoint. The private key remains on the server.

## 3. Apply the database migration

Apply `supabase/migrations/20261203120000_signals_web_push_subscriptions.sql` to the intended Supabase project. It creates a private table; browser roles receive no direct table permissions. Subscription writes and notification dispatch use the server service role after validating the user's Supabase access token.

## 4. Runtime flow

1. The user taps **Attiva avvisi** and grants the browser notification permission.
2. Signals registers a PushManager subscription with the browser's service worker.
3. The subscription endpoint and encryption keys are saved server-side against the authenticated user.
4. After a message or call invitation is successfully inserted, Signals calls the authenticated dispatch endpoint.
5. The server verifies the sender and underlying message/call record, resolves recipients from the conversation, and sends encrypted Web Push notifications using VAPID.
6. Expired endpoints (HTTP 404/410) are removed.

## 5. Platform notes and safety

- HTTPS is required; localhost is the development exception.
- Android Chromium-based browsers generally support installed-PWA push. iOS/iPadOS Web Push requires an installed Home Screen web app and a supported OS version. Desktop support depends on browser and OS notification settings.
- A notification can make a sound/vibrate only according to browser/OS settings, focus modes, and device policy; the web app cannot force a ringtone or override silent mode.
- This is a PWA notification flow, not a native telephony service. It cannot guarantee wake-up or delivery when the OS restricts background networking, the user has disabled notifications, or the browser has removed the subscription.
- Incoming call notifications open Signals. The user still confirms **Rispondi** inside Signals so microphone/camera permission and WebRTC setup occur in a valid foreground interaction.
- Supabase Realtime remains the active in-app signaling path. Web Push is the wake-up/alert path, not a replacement for WebRTC or Realtime.

## 6. Verification still required

Before production use: apply the migration, configure the three VAPID variables, deploy the server code, and test with two distinct accounts on Android and desktop. No real push delivery is considered verified until those steps succeed.
