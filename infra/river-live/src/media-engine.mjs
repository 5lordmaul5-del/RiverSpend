const DEFAULT_AUDIO_VIDEO_CODECS = [
  { kind: 'audio', mimeType: 'audio/opus', clockRate: 48000, channels: 2 },
  { kind: 'video', mimeType: 'video/VP8', clockRate: 90000 },
  { kind: 'video', mimeType: 'video/H264', clockRate: 90000, parameters: { 'packetization-mode': 1, 'profile-level-id': '42e01f', 'level-asymmetry-allowed': 1 } }
];

function validatePortRange(min, max) {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1024 || max > 65535 || min >= max) {
    throw Object.assign(new Error('Invalid RiverLive RTC UDP port range.'), { code: 'invalid_rtc_port_range' });
  }
}

function assertOpen(resource, code = 'media_resource_closed') {
  if (!resource || resource.closed) throw Object.assign(new Error('RiverLive media resource is closed.'), { code });
}

/**
 * Starts a mediasoup worker/router and exposes a small, transport-scoped
 * lifecycle API. Authentication, room membership and signaling stay outside
 * this module and must be enforced by the caller before invoking it.
 */
export async function createMediaEngine({
  mediasoup,
  rtcMinPort = 40000,
  rtcMaxPort = 40100,
  mediaCodecs = DEFAULT_AUDIO_VIDEO_CODECS
} = {}) {
  if (!mediasoup || typeof mediasoup.createWorker !== 'function') {
    throw Object.assign(new Error('mediasoup worker factory is required.'), { code: 'mediasoup_unavailable' });
  }
  validatePortRange(rtcMinPort, rtcMaxPort);
  const worker = await mediasoup.createWorker({ logLevel: 'warn', rtcMinPort, rtcMaxPort });
  let router;
  try {
    router = await worker.createRouter({ mediaCodecs });
  } catch (error) {
    worker.close();
    throw error;
  }

  const transports = new Set();
  const producers = new Set();
  const consumers = new Set();
  let closed = false;

  function assertEngineOpen() {
    if (closed || worker.closed || router.closed) {
      throw Object.assign(new Error('RiverLive media engine is closed.'), { code: 'media_engine_closed' });
    }
  }

  async function createWebRtcTransport({
    listenIps,
    enableUdp = true,
    enableTcp = true,
    preferUdp = true,
    initialAvailableOutgoingBitrate = 1_000_000,
    appData = {}
  } = {}) {
    assertEngineOpen();
    if (!Array.isArray(listenIps) || listenIps.length === 0 ||
        listenIps.some(item => !item || typeof item.ip !== 'string' || !item.ip.trim())) {
      throw Object.assign(new Error('At least one valid RiverLive listen IP is required.'), { code: 'invalid_listen_ips' });
    }
    const transport = await router.createWebRtcTransport({
      listenIps,
      enableUdp,
      enableTcp,
      preferUdp,
      initialAvailableOutgoingBitrate,
      appData
    });
    transports.add(transport);
    transport.on?.('close', () => transports.delete(transport));
    return transport;
  }

  async function connectWebRtcTransport(transport, dtlsParameters) {
    assertEngineOpen();
    assertOpen(transport, 'transport_closed');
    if (!transports.has(transport)) throw Object.assign(new Error('Transport does not belong to this RiverLive engine.'), { code: 'unknown_transport' });
    if (!dtlsParameters || typeof dtlsParameters !== 'object') {
      throw Object.assign(new Error('DTLS parameters are required.'), { code: 'invalid_dtls_parameters' });
    }
    await transport.connect({ dtlsParameters });
    return { connected: true };
  }

  async function produce(transport, { kind, rtpParameters, appData = {} } = {}) {
    assertEngineOpen();
    assertOpen(transport, 'transport_closed');
    if (!transports.has(transport)) throw Object.assign(new Error('Transport does not belong to this RiverLive engine.'), { code: 'unknown_transport' });
    if (!['audio', 'video'].includes(kind) || !rtpParameters) {
      throw Object.assign(new Error('A valid audio/video kind and RTP parameters are required.'), { code: 'invalid_produce_parameters' });
    }
    const producer = await transport.produce({ kind, rtpParameters, appData });
    producers.add(producer);
    producer.on?.('close', () => producers.delete(producer));
    return producer;
  }

  async function consume(transport, { producerId, rtpCapabilities, paused = false, appData = {} } = {}) {
    assertEngineOpen();
    assertOpen(transport, 'transport_closed');
    if (!transports.has(transport)) throw Object.assign(new Error('Transport does not belong to this RiverLive engine.'), { code: 'unknown_transport' });
    if (typeof producerId !== 'string' || !producerId || !rtpCapabilities ||
        !router.canConsume({ producerId, rtpCapabilities })) {
      throw Object.assign(new Error('The requested producer cannot be consumed with these RTP capabilities.'), { code: 'cannot_consume' });
    }
    const consumer = await transport.consume({ producerId, rtpCapabilities, paused, appData });
    consumers.add(consumer);
    consumer.on?.('close', () => consumers.delete(consumer));
    return consumer;
  }

  function closeTransport(transport) {
    if (!transports.has(transport)) return false;
    for (const consumer of consumers) if (consumer.producerId && transport.id === consumer.transportId) consumer.close();
    transport.close();
    transports.delete(transport);
    return true;
  }

  return {
    worker,
    router,
    rtpCapabilities: router.rtpCapabilities,
    createWebRtcTransport,
    connectWebRtcTransport,
    produce,
    consume,
    closeTransport,
    get resourceCounts() {
      return { transports: transports.size, producers: producers.size, consumers: consumers.size };
    },
    async close() {
      if (closed) return;
      closed = true;
      for (const consumer of consumers) consumer.close();
      for (const producer of producers) producer.close();
      for (const transport of transports) transport.close();
      consumers.clear();
      producers.clear();
      transports.clear();
      if (!worker.closed) worker.close();
    }
  };
}

export async function createMediasoupMediaEngine(options = {}) {
  const imported = await import('mediasoup');
  return createMediaEngine({ ...options, mediasoup: imported.default || imported });
}
