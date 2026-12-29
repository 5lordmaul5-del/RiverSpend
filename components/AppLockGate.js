import { useEffect, useState } from 'react'
import {
  loadAppLock, saveAppLock, isUnlocked, markUnlocked, markHidden,
  createPinLock, verifyPin, biometricAvailable,
  createBiometricLock, verifyBiometric
} from '../lib/app-lock'

// Screen lock only: the RiverSpend session stays signed in behind this
// overlay, like WhatsApp/Amazon/Facebook. Off by default. Turn it on or off
// from any RiverSpend page with ?blocco=imposta (setup) after unlocking.
export default function AppLockGate() {
  const [settings, setSettings] = useState(null)
  const [locked, setLocked] = useState(false)
  const [setup, setSetup] = useState(false)
  const [pin, setPin] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [canBiometric, setCanBiometric] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const current = loadAppLock()
    setSettings(current)
    setLocked(!isUnlocked(current))
    setSetup(new URLSearchParams(window.location.search).get('blocco') === 'imposta')
    biometricAvailable().then(setCanBiometric)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') markHidden()
      else setLocked(!isUnlocked(loadAppLock()))
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  if (!locked && !setup) return null

  const unlock = () => {
    markUnlocked()
    setLocked(false)
    setPin('')
    setMessage('')
  }

  const tryPin = async () => {
    if (await verifyPin(settings, pin)) unlock()
    else setMessage('PIN non corretto, riprova.')
  }

  const tryBiometric = async () => {
    try {
      if (await verifyBiometric(settings)) unlock()
      else setMessage('Sblocco non riuscito, riprova o usa il PIN.')
    } catch {
      setMessage('Impronta/volto non disponibile ora: usa il PIN se lo hai impostato.')
    }
  }

  const savePin = async () => {
    if (!/^\d{4,6}$/.test(pin)) return setMessage('PIN di 4-6 cifre.')
    if (pin !== pinConfirm) return setMessage('I due PIN non coincidono.')
    const next = await createPinLock(pin)
    saveAppLock(next)
    setSettings(next)
    setSetup(false)
    unlock()
    setMessage('')
  }

  const saveBiometric = async () => {
    try {
      const next = await createBiometricLock()
      saveAppLock(next)
      setSettings(next)
      setSetup(false)
      unlock()
    } catch {
      setMessage('Questo telefono/browser non permette impronta/volto qui: imposta un PIN.')
    }
  }

  const disable = () => {
    saveAppLock(null)
    setSettings(null)
    setSetup(false)
    setLocked(false)
  }

  const inputStyle = {
    width: '100%', padding: '14px', fontSize: '20px', textAlign: 'center',
    borderRadius: '12px', border: '1px solid #155e75', marginBottom: '10px'
  }
  const buttonStyle = {
    width: '100%', padding: '14px', fontSize: '17px', borderRadius: '12px',
    border: 'none', background: '#0891b2', color: '#fff', marginBottom: '10px'
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 99999, background: '#073b4c',
      color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '24px', fontFamily: 'system-ui, sans-serif'
    }}>
      <div style={{ width: '100%', maxWidth: '360px', textAlign: 'center' }}>
        <div style={{ fontSize: '44px' }}>🌊</div>
        <h2>RiverSpend</h2>
        {setup && !locked ? (
          <>
            <p>Blocco facoltativo: resti sempre dentro, sblocchi solo lo schermo.</p>
            {canBiometric && (
              <button style={buttonStyle} onClick={saveBiometric}>
                Usa impronta / volto di questo telefono
              </button>
            )}
            <input style={inputStyle} inputMode="numeric" type="password"
              placeholder="Nuovo PIN 4-6 cifre" value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
            <input style={inputStyle} inputMode="numeric" type="password"
              placeholder="Ripeti PIN" value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))} />
            <button style={buttonStyle} onClick={savePin}>Imposta PIN</button>
            {settings?.enabled && (
              <button style={{ ...buttonStyle, background: '#155e75' }} onClick={disable}>
                Disattiva blocco
              </button>
            )}
            <button style={{ ...buttonStyle, background: 'transparent' }}
              onClick={() => setSetup(false)}>Annulla</button>
          </>
        ) : (
          <>
            <p>Sei già dentro: sblocca solo lo schermo, nessuna email.</p>
            {settings?.method === 'biometric' && (
              <button style={buttonStyle} onClick={tryBiometric}>
                Sblocca con impronta / volto
              </button>
            )}
            {settings?.method === 'pin' && (
              <>
                <input style={inputStyle} inputMode="numeric" type="password"
                  placeholder="PIN" value={pin} autoFocus
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={(e) => e.key === 'Enter' && tryPin()} />
                <button style={buttonStyle} onClick={tryPin}>Sblocca</button>
              </>
            )}
          </>
        )}
        {message && <p>{message}</p>}
      </div>
    </div>
  )
}
