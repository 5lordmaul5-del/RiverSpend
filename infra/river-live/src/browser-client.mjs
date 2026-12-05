const ACTION_PATH = '/rooms';

export function createRiverLiveBrowserClient({ Device, signalingUrl, accessToken, roomId, fetchImpl = fetch }) {
  if (typeof Device !== 'function' || !signalingUrl || !accessToken || !roomId || typeof fetchImpl !== 'function') {
    throw new TypeError('riverlive_browser_client_configuration_required');
  }
  const base = signalingUrl.replace(/\/$/, '');
  const transports = [];
  const consumers = new Map();
  let recvTransport;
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

  async function createTransport(direction) {
    const created = await signal('transport.create', { direction });
    if (!created.transport?.id) throw new Error('riverlive_transport_response_invalid');
    const transport = direction === 'send'
      ? device.createSendTransport(created.transport)
      : device.createRecvTransport(created.transport);
    transports.push(transport);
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
    return transport;
  }

  return Object.freeze({
    async connect() {
      if (device) throw new Error('riverlive_client_already_connected');
      const { rtpCapabilities } = await signal('router.capabilities');
      if (!rtpCapabilities) throw new Error('riverlive_router_capabilities_missing');
      device = new Device();
      await device.load({ routerRtpCapabilities: rtpCapabilities });
      const sendTransport = await createTransport('send');
      const recvTransport = await createTransport('recv');
      return Object.freeze({
        sendTransport,
        recvTransport,
        canSendAudio: device.canProduce('audio'),
        canSendVideo: device.canProduce('video')
      });
    },
    async publishLocalTrack(track) {
      if (!device || !transports.length) throw new Error('riverlive_client_not_connected');
      if (!track || !['audio', 'video'].includes(track.kind)) throw new TypeError('riverlive_media_track_required');
      const sendTransport = transports.find((transport) => transport.appData?.direction === 'send') || transports[0];
      if (!device.canProduce(track.kind)) throw new Error('riverlive_track_kind_not_supported');
      return sendTransport.produce({ track });
    },
    async listRemoteProducers() {
      const result = await signal('producers.list');
      return Array.isArray(result.producers) ? result.producers : [];
    },
    async consumeRemoteProducer(producerId) {
      if (!device || !recvTransport) throw new Error('riverlive_client_not_connected');
      if (consumers.has(producerId)) return consumers.get(producerId);
      const result = await signal('track.consume', {
        transportId: recvTransport.id,
        producerId,
        rtpCapabilities: device.rtpCapabilities
      });
      if (!result.consumer?.id) throw new Error('riverlive_consumer_response_invalid');
      const consumer = await recvTransport.consume(result.consumer);
      await signal('track.resume', { transportId: recvTransport.id, consumerId: consumer.id });
      consumers.set(producerId, consumer);
      return consumer;
    },
    async close() {
      if (closed) return;
      closed = true;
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
