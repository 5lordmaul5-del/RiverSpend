# RiverSpaceSignals ENIGMA device-key lifecycle checks

## Scope
Focused review checklist for the browser-held ECDH P-256 device keys used by ENIGMA. This is a test plan, not a cryptographic certification.

## Current implementation observations
- Device ID is stored in localStorage under `rs-signals-device-id`.
- Private/public key pair is stored in IndexedDB (`riverspace-signals-enigma`, `device-keys`) under a user ID + device ID key.
- Private key is imported as non-extractable before it is stored.
- Public JWK is upserted into `rs_chat_device_keys`.
- Reinstallation, browser storage clearing, concurrent tabs, and account switching can affect key availability or device registration.

## Required test cases before treating ENIGMA as production-ready
1. **First registration:** one keypair is generated, private key is persisted, public key is registered remotely.
2. **Reload persistence:** reload does not generate a replacement pair; decrypt a previously received test message.
3. **Storage loss:** clearing IndexedDB or site data produces an explicit recovery warning and does not silently imply old messages are recoverable.
4. **Account switch:** verify key lookup and storage remain scoped to the authenticated user; no cross-account key reuse.
5. **Concurrent tabs:** open two tabs simultaneously on a fresh device and verify that both tabs converge on the same persisted key and registered public key. If not, add synchronization/locking.
6. **Registration failure:** network/RLS failure does not falsely indicate successful device setup.
7. **Key rotation:** a changed public key/device ID is handled explicitly; existing ciphertext may remain undecryptable and this must be communicated.
8. **Peer key changes:** display or otherwise communicate changes to a peer's device key; fingerprint verification is currently absent.
9. **Multi-device:** test sending to and receiving from each peer device, not only the peer's most recently updated device.
10. **Recovery:** document the fact that browser-held private keys currently have no recovery/export mechanism.

## Known limitation
ENIGMA remains beta. This checklist does not establish independent cryptographic review, end-to-end security certification, or verified runtime behavior. Do not promise recovery or authenticity until implemented and tested.
