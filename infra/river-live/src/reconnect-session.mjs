/**
 * Rebuild one RiverLive media session without changing its durable room.
 * Every awaited boundary is followed by a lifecycle check so a leave/unmount
 * cannot resurrect a client after the user has exited.
 */
export async function recoverRiverLiveSession({
  roomId,
  getCurrentRoomId,
  isMounted,
  getSession,
  getPreviousClient,
  setActiveClient,
  unsubscribe,
  createClient,
  signalingUrl,
  tracks,
  attachRemote
}) {
  const isCurrent = () => isMounted() && getCurrentRoomId() === roomId;
  const session = await getSession();
  if (session?.error) throw session.error;
  const accessToken = session?.data?.session?.access_token;
  if (!accessToken) throw new Error('Sessione scaduta: accedi di nuovo a SpaceSignals.');
  if (!isCurrent()) return { stale: true };

  unsubscribe?.();
  const previous = getPreviousClient();
  setActiveClient(null);
  if (previous) { try { await previous.close(); } catch {} }
  if (!isCurrent()) return { stale: true };

  const client = await createClient({ signalingUrl, accessToken, roomId });
  if (!isCurrent()) {
    try { await client.close(); } catch {}
    return { stale: true };
  }
  setActiveClient(client);
  try {
    await client.connect();
    if (!isCurrent()) {
      if (getPreviousClient() === client) setActiveClient(null);
      try { await client.close(); } catch {}
      return { stale: true };
    }
    for (const track of tracks || []) {
      if (!isCurrent()) {
        if (getPreviousClient() === client) setActiveClient(null);
        try { await client.close(); } catch {}
        return { stale: true };
      }
      if (track.readyState === 'live') await client.publishLocalTrack(track);
    }
    if (!isCurrent()) {
      if (getPreviousClient() === client) setActiveClient(null);
      try { await client.close(); } catch {}
      return { stale: true };
    }
    await attachRemote?.(client);
    if (!isCurrent()) {
      if (getPreviousClient() === client) setActiveClient(null);
      try { await client.close(); } catch {}
      return { stale: true };
    }
    return { client, accessToken, stale: false };
  } catch (error) {
    if (getPreviousClient() === client) setActiveClient(null);
    try { await client.close(); } catch {}
    throw error;
  }
}
