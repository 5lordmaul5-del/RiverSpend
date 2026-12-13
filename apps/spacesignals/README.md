# SpaceSignals V2 — clean rebuild

This folder is the isolated rebuild track. It does not replace or delete the legacy SpaceSignals routes, data, accounts, or deployments.

## Product scope
- Email magic-link authentication and persistent sessions
- Direct and group chat, read state, presence, replies, edits, attachments
- 24-hour statuses
- Push notifications
- One-to-one calls and group meetings (WebRTC/LiveKit provider adapter)
- Organization workspaces, roles, CEO Room, reports and meeting rooms
- Morse/field tools, ENIGMA consent-based encryption, assistant, Karma Zen Relax
- Mobile-first installable PWA

## Isolation
- Supabase project: `spacesignals-preview-isolated` (EU West, currently empty)
- Dedicated `SS_*` tables with RLS; no legacy tables are modified.
- All provider secrets stay server-side.
- No payment activation in the first release; tester access is controlled separately.

## Release gates
1. Auth link opens a session on Android and desktop without typing a numeric code.
2. Two real test accounts can create a direct chat and exchange realtime messages.
3. Group membership and role checks are verified.
4. Push, attachments, call and meeting flows are tested on supported devices.
5. RLS and storage policies pass security review.
6. Vercel production deployment and PWA install/update are verified on a real phone.

A feature is not marked complete because a build passes; it must pass its user-visible end-to-end test.
