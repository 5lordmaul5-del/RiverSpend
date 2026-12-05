/**
 * Authenticated application boundary for RiverLive media sessions.
 * The caller must pass the server-authenticated SpaceSignals user and a
 * persistent room service that verifies active group membership/participation.
 */
export function createMediaSessionService({ rooms, mediaEngine, listenIps }) {
  if (!rooms || !mediaEngine || typeof rooms.touch !== 'function') {
    throw new TypeError('rooms_and_media_engine_required');
  }
  if (!Array.isArray(listenIps) || listenIps.length === 0 ||
      listenIps.some((entry) => !entry || typeof entry.ip !== 'string' || !entry.ip.trim())) {
    throw new TypeError('server_listen_ips_required');
  }

  const sessions = new Map();
  const producers = new Map();

  function sessionKey(roomId, userId) { return roomId + ':' + userId; }
  function fail(error) { return { ok: false, error }; }

  async function authorize(user, roomId) {
    if (!user?.id) return fail('unauthenticated');
    if (typeof roomId !== 'string' || !roomId) return fail('invalid_room_id');
    const presence = await rooms.touch(user, roomId);
    if (!presence?.ok) return presence || fail('room_access_denied');
    return { ok: true };
  }

  function ownedSession(roomId, userId) {
    return sessions.get(sessionKey(roomId, userId)) || null;
  }

  return Object.freeze({
    async getRtpCapabilities(user, roomId) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      return { ok: true, rtpCapabilities: mediaEngine.rtpCapabilities };
    },

    async createTransport(user, roomId, { direction = 'send' } = {}) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      if (!['send', 'recv'].includes(direction)) return fail('invalid_transport_direction');
      const transport = await mediaEngine.createWebRtcTransport({
        listenIps: listenIps.map((entry) => ({ ...entry })),
        enableUdp: true,
        enableTcp: true,
        preferUdp: true,
        appData: { roomId, userId: user.id, direction }
      });
      const key = sessionKey(roomId, user.id);
      const session = ownedSession(roomId, user.id) || { send: new Map(), recv: new Map(), producers: new Set(), consumers: new Map() };
      session[direction].set(transport.id, transport);
      sessions.set(key, session);
      return {
        ok: true,
        transport: {
          id: transport.id,
          direction,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
          sctpParameters: transport.sctpParameters || undefined
        }
      };
    },

    async connectTransport(user, roomId, { transportId, dtlsParameters } = {}) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      const session = ownedSession(roomId, user.id);
      const transport = session && (session.send.get(transportId) || session.recv.get(transportId));
      if (!transport) return fail('transport_not_found');
      await mediaEngine.connectWebRtcTransport(transport, dtlsParameters);
      return { ok: true, connected: true };
    },

    async produce(user, roomId, { transportId, kind, rtpParameters } = {}) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      const session = ownedSession(roomId, user.id);
      const transport = session?.send.get(transportId);
      if (!transport) return fail('send_transport_not_found');
      const producer = await mediaEngine.produce(transport, {
        kind, rtpParameters, appData: { roomId, userId: user.id }
      });
      const key = sessionKey(roomId, user.id);
      producers.set(producer.id, { roomId, userId: user.id, producer });
      session.producers.add(producer.id);
      return { ok: true, producerId: producer.id, kind: producer.kind };
    },

    async listProducers(user, roomId) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      return {
        ok: true,
        producers: [...producers.entries()]
          .filter(([, source]) => source.roomId === roomId && source.userId !== user.id && !source.producer.closed)
          .map(([producerId, source]) => ({ producerId, kind: source.producer.kind, userId: source.userId }))
      };
    },

    async consume(user, roomId, { transportId, producerId, rtpCapabilities } = {}) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      const session = ownedSession(roomId, user.id);
      const transport = session?.recv.get(transportId);
      if (!transport) return fail('recv_transport_not_found');
      const source = producers.get(producerId);
      if (!source || source.roomId !== roomId || source.userId === user.id) return fail('producer_not_available');
      const consumer = await mediaEngine.consume(transport, {
        producerId, rtpCapabilities, paused: true,
        appData: { roomId, userId: user.id }
      });
      session.consumers.set(consumer.id, consumer);
      return {
        ok: true,
        consumer: {
          id: consumer.id,
          producerId: consumer.producerId,
          kind: consumer.kind,
          rtpParameters: consumer.rtpParameters,
          type: consumer.type
        }
      };
    },

    async resumeConsumer(user, roomId, { transportId, consumerId } = {}) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      const session = ownedSession(roomId, user.id);
      const transport = session?.recv.get(transportId);
      if (!transport) return fail('recv_transport_not_found');
      const consumer = session.consumers.get(consumerId);
      if (!consumer || consumer.closed) return fail('consumer_not_found');
      await consumer.resume();
      return { ok: true, resumed: true };
    },

    async closeParticipant(user, roomId) {
      const access = await authorize(user, roomId);
      if (!access.ok) return access;
      const key = sessionKey(roomId, user.id);
      const session = sessions.get(key);
      if (!session) return { ok: true, closed: false };
      for (const producerId of session.producers) producers.delete(producerId);
      for (const consumer of session.consumers.values()) consumer.close();
      for (const transport of [...session.send.values(), ...session.recv.values()]) {
        mediaEngine.closeTransport(transport);
      }
      sessions.delete(key);
      return { ok: true, closed: true };
    },

    get participantSessionCount() { return sessions.size; }
  });
}
