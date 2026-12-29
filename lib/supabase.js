import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

// One RiverSpend login for the whole ecosystem, WhatsApp-style: sign in once
// and stay signed in. The session already persisted with automatic refresh,
// but localStorage is separate per origin, so www, signals and scrollchat
// subdomains each saw a different (often guest) session. Storing the auth
// session in a cookie for .riverspend.com shares that single login across
// SpaceSignals, ScrollChat, Shop, River and SocialNetwork. Only the auth
// session key passes through this adapter: chat contents and E2EE device
// keys live elsewhere and are untouched. Existing localStorage sessions are
// migrated on first read, so nobody is signed out by this change.
const CHUNK_SIZE = 3000
const MAX_CHUNKS = 12
const COOKIE_MAX_AGE = 60 * 60 * 24 * 400

function cookieDomain() {
  if (typeof window === 'undefined') return ''
  return window.location.hostname.endsWith('riverspend.com')
    ? '; Domain=.riverspend.com'
    : ''
}

function cookieAttrs(maxAge) {
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:'
    ? '; Secure'
    : ''
  return `; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}${cookieDomain()}`
}

function readCookie(name) {
  if (typeof document === 'undefined') return null
  const prefix = `${name}=`
  for (const part of document.cookie.split('; ')) {
    if (part.startsWith(prefix)) return part.slice(prefix.length)
  }
  return null
}

function writeChunks(key, value) {
  const encoded = encodeURIComponent(value)
  const chunks = []
  for (let i = 0; i < encoded.length; i += CHUNK_SIZE) {
    chunks.push(encoded.slice(i, i + CHUNK_SIZE))
  }
  chunks.forEach((chunk, index) => {
    document.cookie = `${key}.${index}=${chunk}${cookieAttrs(COOKIE_MAX_AGE)}`
  })
  for (let index = chunks.length; index < MAX_CHUNKS; index += 1) {
    if (readCookie(`${key}.${index}`) === null) break
    document.cookie = `${key}.${index}=${cookieAttrs(0)}`
  }
}

function readChunks(key) {
  let encoded = ''
  for (let index = 0; index < MAX_CHUNKS; index += 1) {
    const chunk = readCookie(`${key}.${index}`)
    if (chunk === null) break
    encoded += chunk
  }
  if (!encoded) return null
  try {
    return decodeURIComponent(encoded)
  } catch {
    return null
  }
}

const sharedSessionStorage = {
  getItem(key) {
    if (typeof window === 'undefined') return null
    const fromCookie = readChunks(key)
    if (fromCookie) return fromCookie
    try {
      const legacy = window.localStorage.getItem(key)
      if (legacy) writeChunks(key, legacy)
      return legacy
    } catch {
      return null
    }
  },
  setItem(key, value) {
    if (typeof window === 'undefined') return
    writeChunks(key, value)
    try {
      window.localStorage.setItem(key, value)
    } catch {}
  },
  removeItem(key) {
    if (typeof window === 'undefined') return
    for (let index = 0; index < MAX_CHUNKS; index += 1) {
      if (readCookie(`${key}.${index}`) === null && index > 0) break
      document.cookie = `${key}.${index}=${cookieAttrs(0)}`
    }
    try {
      window.localStorage.removeItem(key)
    } catch {}
  }
}

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: sharedSessionStorage
    }
  }
)
