import { createClient } from '@supabase/supabase-js';
import { createSupabaseRoomStore } from './supabase-room-store.mjs';
import { createPersistentSpaceSignalsRoomService } from './persistent-space-signals-rooms.mjs';
import { createMediaSessionService } from './media-session-service.mjs';
import { createRiverLiveMediaHandler } from './media-http-handler.mjs';

export function createRiverLiveRuntime({ env = process.env, mediaEngine }) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const listenIp = env.RIVERLIVE_LISTEN_IP;
  const announcedAddress = env.RIVERLIVE_ANNOUNCED_ADDRESS;
  if (!url || !serviceKey || !anonKey || !listenIp || !announcedAddress) {
    throw new Error('riverlive_runtime_configuration_incomplete');
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const store = createSupabaseRoomStore({ admin });
  const rooms = createPersistentSpaceSignalsRoomService({ admin, store });
  const mediaSessions = createMediaSessionService({
    rooms,
    mediaEngine,
    listenIps: [{ ip: listenIp, announcedAddress }]
  });
  const authenticate = async (req) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    if (!token || token.length > 8192) return null;
    const { data, error } = await authClient.auth.getUser(token);
    return error || !data?.user?.id ? null : data.user;
  };
  return Object.freeze({
    mediaHandler: createRiverLiveMediaHandler({ authenticate, mediaSessions }),
    close: async () => {
      await mediaEngine.close();
      await admin.auth.signOut({ scope: 'local' }).catch(() => {});
      await authClient.auth.signOut({ scope: 'local' }).catch(() => {});
    }
  });
}
