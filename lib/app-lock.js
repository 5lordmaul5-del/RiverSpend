// Optional RiverSpend app lock, WhatsApp-style: the login session stays open
// in the background forever (see lib/supabase.js); this only covers the
// screen when the app is reopened, if the user turned it on. Unlock is local:
// fingerprint/face through WebAuthn where the phone/browser supports a
// platform authenticator, otherwise a local PIN. It is a screen lock, not
// encryption and not a server login: no email is ever asked again here.
const SETTINGS_KEY = 'rs-app-lock-v1'
const UNLOCKED_KEY = 'rs-app-unlocked'
const HIDDEN_AT_KEY = 'rs-app-hidden-at'

export function loadAppLock() {
  try {
    return JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null')
  } catch {
    return null
  }
}

export function saveAppLock(settings) {
  if (settings) window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  else window.localStorage.removeItem(SETTINGS_KEY)
}

export function isUnlocked(settings) {
  if (!settings?.enabled) return true
  try {
    if (window.sessionStorage.getItem(UNLOCKED_KEY) !== '1') return false
    const hiddenAt = Number(window.sessionStorage.getItem(HIDDEN_AT_KEY) || 0)
    const relockMs = (settings.relockMinutes ?? 5) * 60 * 1000
    return !hiddenAt || Date.now() - hiddenAt < relockMs
  } catch {
    return false
  }
}

export function markUnlocked() {
  try {
    window.sessionStorage.setItem(UNLOCKED_KEY, '1')
    window.sessionStorage.removeItem(HIDDEN_AT_KEY)
  } catch {}
}

export function markHidden() {
  try {
    window.sessionStorage.setItem(HIDDEN_AT_KEY, String(Date.now()))
  } catch {}
}

function toBase64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

function fromBase64(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
}

async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256
  )
  return toBase64(bits)
}

export async function createPinLock(pin, relockMinutes = 5) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return {
    enabled: true,
    method: 'pin',
    salt: toBase64(salt),
    pinHash: await hashPin(pin, salt),
    relockMinutes
  }
}

export async function verifyPin(settings, pin) {
  if (!settings?.pinHash || !settings?.salt) return false
  return (await hashPin(pin, fromBase64(settings.salt))) === settings.pinHash
}

export async function biometricAvailable() {
  try {
    return Boolean(
      window.PublicKeyCredential &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
    )
  } catch {
    return false
  }
}

export async function createBiometricLock(relockMinutes = 5) {
  const userId = crypto.getRandomValues(new Uint8Array(16))
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'RiverSpend' },
      user: { id: userId, name: 'riverspend', displayName: 'RiverSpend' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred'
      },
      timeout: 60000
    }
  })
  return {
    enabled: true,
    method: 'biometric',
    credentialId: toBase64(credential.rawId),
    relockMinutes
  }
}

export async function verifyBiometric(settings) {
  if (!settings?.credentialId) return false
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: fromBase64(settings.credentialId) }],
      userVerification: 'required',
      timeout: 60000
    }
  })
  return Boolean(assertion)
}
