// Prevent duplicate anonymous accounts when React mounts the Signals route more than once.
let guestSignInPromise = null;

export async function ensureSignalsUser(auth) {
  const { data: current, error: sessionError } = await auth.getSession();
  if (sessionError) throw sessionError;
  if (current?.session?.user) return current.session.user;

  if (!guestSignInPromise) {
    guestSignInPromise = (async () => {
      // Recheck after acquiring the in-module single-flight lock. Another
      // caller may have completed authentication while this one was waiting.
      const { data: latest, error: latestError } = await auth.getSession();
      if (latestError) throw latestError;
      if (latest?.session?.user) return latest.session.user;

      const { data, error } = await auth.signInAnonymously();
      if (error) throw error;
      const user = data?.user || data?.session?.user || null;
      if (!user) throw new Error('Supabase non ha restituito un utente ospite.');
      return user;
    })().finally(() => {
      guestSignInPromise = null;
    });
  }

  return guestSignInPromise;
}
