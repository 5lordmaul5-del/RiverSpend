import { createSignalsAdminClient, getSignalsUser } from '../../../../lib/signals-lifetime-paypal';
import { createSupabaseRoomStore } from '../../../../infra/river-live/src/supabase-room-store.mjs';
import { createPersistentSpaceSignalsRoomService } from '../../../../infra/river-live/src/persistent-space-signals-rooms.mjs';
import { createRiverLiveRoomsHandler } from '../../../../infra/river-live/src/rooms-http-handler.mjs';

export const config = {
  api: { bodyParser: false, responseLimit: '1mb' }
};

export default async function riverLiveRoomsApi(req, res) {
  try {
    const admin = createSignalsAdminClient();
    const store = createSupabaseRoomStore({
      admin,
      maxParticipants: Number(process.env.RIVERLIVE_MAX_PARTICIPANTS || 32)
    });
    const rooms = createPersistentSpaceSignalsRoomService({ admin, store });
    const handler = createRiverLiveRoomsHandler({
      authenticate: async (request) => {
        const { user, error } = await getSignalsUser(admin, request);
        if (error || !user) return null;
        return user;
      },
      rooms
    });

    // The shared handler has a service-relative route namespace.
    const originalUrl = req.url || '/';
    const parsed = new URL(originalUrl, 'http://river-live.local');
    const marker = parsed.pathname.indexOf('/rooms');
    if (marker < 0 || !parsed.pathname.startsWith('/api/river-live/rooms')) {
      return res.status(404).json({ error: 'not_found' });
    }
    req.url = parsed.pathname.slice(marker) + parsed.search;
    try {
      return await handler(req, res);
    } finally {
      req.url = originalUrl;
    }
  } catch (error) {
    console.error('RiverLive rooms API:', error?.message || error);
    return res.status(503).json({ error: 'riverlive_unavailable' });
  }
}
