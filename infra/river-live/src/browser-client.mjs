const ACTION_PATH = '/rooms';

export function createRiverLiveBrowserClient({ Device, signalingUrl, accessToken, roomId, fetchImpl = fetch }) {
  if (typeof Device !== 'function' || !signalingUrl || !accessToken || !roomId || typeof fetchImpl !== 'function') {
    throw new TypeError('riverlive_browser_client_configuration_required');
  }
  const base = signalingUrl.replace(/\/$/, '');
  const transports = [];
  const consumers = new Map();
  const pendingConsumers = new Map();
  const connectionListeners = new Set();
  const connectionStates = new Map();
  let recvTransport;
  let sendTransport;
  let device;
  let closed = false;

  async function signal(action, payload = {}) {
    if (closed) throw new Error('riverlive_client_closed');
    const response = await fetchImpl(base + ACTION_PATH + '/' + encodeURIComponent(roomId) + '/media/' + action, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json'
      },
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'riverlive_signaling_failed');
    return result;
  }

  function emitConnectionState(transport, direction, state) {
    connectionStates.set(direction, state);
    const event = Object.freeze({ direction, transportId: transport.id, state });
    for (const listener of connectionListeners) {
      try { listener(event); } catch (error) { queueMicrotask(() => { throw error; }); }
    }
  }

  async function createTransport(direction) {
    const created = await signal('transport.create', { direction });
    if (!created.transport?.id) throw new Error('riverlive_transport_response_invalid');
    const transport = direction === 'send'
      ? device.createSendTransport(created.transport)
      : device.createRecvTransport(created.transport);
    transports.push(transport);
    connectionStates.set(direction, transport.connectionState || 'new');
    transport.on('connectionstatechange', (state) => emitConnectionState(transport, direction, state));
    transport.on('connect', ({ dtlsParameters }, callback, errback) => {
      signal('transport.connect', { transportId: transport.id, dtlsParameters })
        .then(() => callback())
        .catch(errback);
    });
    if (direction === 'send') {
      transport.on('produce', ({ kind, rtpParameters }, callback, errback) => {
        signal('track.produce', { transportId: transport.id, kind, rtpParameters })
          .then((result) => {
            if (!result.producerId) throw new Error('riverlive_producer_response_invalid');
            callback({ id: result.producerId });
          })
          .catch(errback);
      });
    }
    if (direction === 'recv') recvTransport = transport;
    if (direction === 'send') sendTransport = transport;
    return transport;
  }

  return Object.freeze({
    async connect() {
      if (device) throw new Error('riverlive_client_already_connected');
      const { rtpCapabilities } = await signal('router.capabilities');
      if (!rtpCapabilities) throw new Error('riverlive_router_capabilities_missing');
      device = new Device();
      await device.load({ routerRtpCapabilities: rtpCapabilities });
      await createTransport('send');
      await createTransport('recv');
      return Object.freeze({
        sendTransport,
        recvTransport,
        canSendAudio: device.canProduce('audio'),
        canSendVideo: device.canProduce('video')
      });
    },
    onConnectionStateChange(listener) {
      if (typeof listener !== 'function') throw new TypeError('riverlive_connection_listener_required');
      connectionListeners.add(listener);
      return () => connectionListeners.delete(listener);
    },
    getConnectionStates() {
      return Object.freeze({ ...Object.fromEntries(connectionStates) });
    },
    async publishLocalTrack(track) {
      if (!device || !transports.length) throw new Error('riverlive_client_not_connected');
      if (!track || !['audio', 'video'].includes(track.kind)) throw new TypeError('riverlive_media_track_required');
      if (!sendTransport) throw new Error('riverlive_send_transport_missing');
      if (!device.canProduce(track.kind)) throw new Error('riverlive_track_kind_not_supported');
      return sendTransport.produce({ track });
    },
    async listRemoteProducers() {
      const result = await signal('producers.list');
      return Array.isArray(result.producers) ? result.producers : [];
    },
    async consumeRemoteProducer(producerId) {
      if (!device || !recvTransport) throw new Error('riverlive_client_not_connected');
      if (typeof producerId !== 'string' || !producerId) throw new TypeError('riverlive_producer_id_required');
      if (consumers.has(producerId)) return consumers.get(producerId);
      if (pendingConsumers.has(producerId)) return pendingConsumers.get(producerId);
      const pending = (async () => {
      const result = await signal('track.consume', {
        transportId: recvTransport.id,
        producerId,
        rtpCapabilities: device.rtpCapabilities
      });
      if (!result.consumer?.id) throw new Error('riverlive_consumer_response_invalid');
      const consumer = await recvTransport.consume(result.consumer);
      try {
        await signal('track.resume', { transportId: recvTransport.id, consumerId: consumer.id });
      } catch (error) {
        try { consumer.close(); } catch {}
        throw error;
      }
      if (closed) {
        try { consumer.close(); } catch {}
        throw new Error('riverlive_client_closed');
      }
      consumers.set(producerId, consumer);
      const cleanup = () => {
        if (consumers.get(producerId) === consumer) consumers.delete(producerId);
      };
      consumer.on?.('transportclose', cleanup);
      consumer.on?.('producerclose', cleanup);
      consumer.on?.('trackended', cleanup);
      return consumer;
      })();
      pendingConsumers.set(producerId, pending);
      try { return await pending; }
      finally { if (pendingConsumers.get(producerId) === pending) pendingConsumers.delete(producerId); }
    },
    closeRemoteProducer(producerId) {
      const consumer = consumers.get(producerId);
      if (!consumer) return false;
      consumers.delete(producerId);
      try { consumer.close(); } catch {}
      return true;
    },
    getRemoteConsumers() {
      return [...consumers.entries()].map(([producerId, consumer]) => ({ producerId, consumer }));
    },
    async close() {
      if (closed) return;
      closed = true;
      connectionListeners.clear();
      for (const consumer of consumers.values()) { try { consumer.close(); } catch {} }
      consumers.clear();
      for (const transport of transports) {
        try { transport.close(); } catch {}
      }
      try {
        await fetchImpl(base + ACTION_PATH + '/' + encodeURIComponent(roomId) + '/media/participant.close', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: '{}'
        });
      } catch {}
    }
  });
}
