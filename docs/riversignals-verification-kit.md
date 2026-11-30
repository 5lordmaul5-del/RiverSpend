# RiverSignals Verification Kit

This checklist tracks functional verification of RiverSignals without touching production, live user data, credentials, or database configuration.

## Environment
- [ ] Preview deployment available and tied to the exact commit under test
- [ ] Preview host is explicitly allowed in Supabase Auth redirect URLs
- [ ] Test accounts A and B created (no real user data)
- [ ] Two Android/browser devices or isolated browser sessions
- [ ] Storage and database policies reviewed for test environment

## Acceptance checks
### Authentication / return flow
- [ ] Request magic link from device A
- [ ] Open link from Gmail on Android
- [ ] Return to the same Preview host and Signals route
- [ ] Confirm session survives refresh and sign-out works
- [ ] Confirm cooldown/error states for rate-limited requests

### Conversation
- [ ] A starts a conversation with B
- [ ] B receives it and replies
- [ ] Verify ordering, refresh persistence and unread count
- [ ] Mark/read flow updates without duplicate messages
- [ ] Verify two separate sessions; no cross-account visibility

### Attachments and statuses
- [ ] Upload and view ordinary image/file attachment
- [ ] Signed media URLs are not publicly accessible
- [ ] Status media and caption publish and expire as configured
- [ ] Revoke temporary decrypted blob URLs on refresh/conversation switch

### ENIGMA (beta; not security audited)
- [ ] Both accounts enable consent explicitly
- [ ] Both devices register public keys
- [ ] Text decrypts only for intended recipient device
- [ ] Encrypted file and encrypted metadata round-trip
- [ ] Wrong device / missing key fails closed with a readable message
- [ ] Key backup/recovery limitations are shown to users
- [ ] Never clear site data or uninstall during this test before securing keys

### Field Tools
- [ ] NATO conversion, copy and speech output
- [ ] Morse encode, decode and tone playback
- [ ] PTT permission denied path
- [ ] PTT recording, release, empty recording and attachment-ready path
- [ ] Microphone tracks stop after recording and after dialog closes

### RiverSSAI Base
- [ ] Authenticated POST returns an answer in Preview
- [ ] Invalid token returns 401
- [ ] Non-POST request returns 405
- [ ] Missing server configuration returns 503 without leaking secrets
- [ ] Provider timeout and rate-limit handling tested

### PWA / Karma
- [ ] Install on Android from Preview
- [ ] Launch standalone and return from magic-link flow
- [ ] Worker update does not erase app data or ENIGMA key store
- [ ] Karma audio starts only after user interaction and stops appropriately

## Evidence log
Record each test with date, commit SHA, environment, device/browser, result (PASS/FAIL/BLOCKED), and sanitized evidence. Do not record tokens, private keys, or personal data.

## Release gate
Signals is not considered verified until the checks above are either passed or explicitly documented as blocked. ENIGMA remains beta and must not be described as audited or guaranteed secure.

## Risks identified during source inspection
- ENIGMA message send currently selects the most recently updated recipient device key. Multi-device delivery/key fan-out is not implemented or verified; test and document the single-device limitation.
- ENIGMA has no independent fingerprint verification and remains beta; do not advertise as audited.
- Magic-link Android/PWA return and two-account cross-device tests are runtime-only; source inspection cannot validate them.
- For attachments, message metadata is inserted before storage upload completes; verify failure/retry behavior and cleanup of failed uploads.
