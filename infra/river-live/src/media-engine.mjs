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

/**
 * Starts one mediasoup worker and one WebRTC router.
 * Signaling, transports and public ICE addressing are deliberately separate
 * increments; a ready router does not mean clients can exchange media yet.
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
  const worker = await mediasoup.createWorker({
    logLevel: 'warn',
    rtcMinPort,
    rtcMaxPort
  });
  let router;
  try {
    router = await worker.createRouter({ mediaCodecs });
  } catch (error) {
    worker.close();
    throw error;
  }
  let closed = false;
  return {
    worker,
    router,
    rtpCapabilities: router.rtpCapabilities,
    async close() {
      if (closed) return;
      closed = true;
      if (!worker.closed) worker.close();
    }
  };
}

export async function createMediasoupMediaEngine(options = {}) {
  const imported = await import('mediasoup');
  return createMediaEngine({ ...options, mediasoup: imported.default || imported });
}
