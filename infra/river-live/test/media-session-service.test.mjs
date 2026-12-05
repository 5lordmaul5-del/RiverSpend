import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaSessionService } from '../src/media-session-service.mjs';

function fixture() {
  const calls = [];
  let next = 0;
  const engine = {
    async createWebRtcTransport(options) {
      const id = 'transport-' + (++next);
      const transport = {
        id, options, iceParameters: {}, iceCandidates: [], dtlsParameters: {},
        async connect({ dtlsParameters }) { calls.push(['connect', id, dtlsParameters]); },
        async produce({ kind }) {
          return { id: 'producer-' + id, kind, close() { calls.push(['producer.close', id]); } };
        },
        async consume({ producerId, paused }) {
          const consumer = {
            id: 'consumer-' + id, producerId, kind: 'audio', rtpParameters: {}, type: 'simple',
            closed: false,
            async resume() { calls.push(['resume', id]); },
            close() { this.closed = true; calls.push(['consumer.close', id]); }
          };
          calls.push(['consume', producerId, paused]);
          return consumer;
        }
      };
      calls.push(['create', options]);
      return transport;
    },
    async connectWebRtcTransport(transport, params) { return transport.connect({ dtlsParameters: params }); },
    async produce(transport, options) { return transport.produce(options); },
    async consume(transport, options) { return transport.consume(options); },
    closeTransport(transport) { calls.push(['transport.close', transport.id]); }
  };
  const rooms = {
    async touch(user, roomId) {
      calls.push(['authorize', user?.id, roomId]);
      if (!user?.id) return { ok: false, error: 'unauthenticated' };
      if (roomId === 'forbidden') return { ok: false, error: 'not_active_group_member' };
      return { ok: true };
    }
  };
  const service = createMediaSessionService({
    rooms, mediaEngine: engine,
    listenIps: [{ ip: '10.0.0.5', announcedAddress: '203.0.113.5' }]
  });
  return { service, calls };
}

test('creates participant-scoped send/receive transports only after room authorization', async () => {
  const { service, calls } = fixture();
  assert.deepEqual(await service.createTransport(null, 'room-1'), { ok: false, error: 'unauthenticated' });
  assert.deepEqual(await service.createTransport({ id: 'u1' }, 'forbidden'), { ok: false, error: 'not_active_group_member' });
  const result = await service.createTransport({ id: 'u1' }, 'room-1', { direction: 'send' });
  assert.equal(result.ok, true);
  assert.equal(result.transport.direction, 'send');
  assert.equal(calls.find(([kind]) => kind === 'create')[1].listenIps[0].announcedAddress, '203.0.113.5');
  assert.equal(service.participantSessionCount, 1);
});

test('connects and publishes only through the authenticated participant send transport', async () => {
  const { service, calls } = fixture();
  const user = { id: 'u1' };
  const created = await service.createTransport(user, 'room-1', { direction: 'send' });
  const id = created.transport.id;
  assert.deepEqual(await service.connectTransport(user, 'room-1', { transportId: id, dtlsParameters: { role: 'auto' } }), { ok: true, connected: true });
  const produced = await service.produce(user, 'room-1', { transportId: id, kind: 'audio', rtpParameters: { codecs: [] } });
  assert.equal(produced.producerId, 'producer-' + id);
  assert.equal(calls.some(([kind]) => kind === 'connect'), true);
  assert.deepEqual(await service.produce({ id: 'u2' }, 'room-1', { transportId: id, kind: 'audio', rtpParameters: {} }), { ok: false, error: 'send_transport_not_found' });
});

test('consumes only another participant producer in the same room and resumes owned consumer', async () => {
  const { service, calls } = fixture();
  const alice = { id: 'alice' }, bob = { id: 'bob' };
  const send = await service.createTransport(alice, 'room-1', { direction: 'send' });
  const producer = await service.produce(alice, 'room-1', { transportId: send.transport.id, kind: 'audio', rtpParameters: {} });
  const receive = await service.createTransport(bob, 'room-1', { direction: 'recv' });
  const consumed = await service.consume(bob, 'room-1', {
    transportId: receive.transport.id, producerId: producer.producerId, rtpCapabilities: { codecs: ['opus'] }
  });
  assert.equal(consumed.ok, true);
  assert.equal(consumed.consumer.producerId, producer.producerId);
  assert.deepEqual(await service.consume(alice, 'room-1', {
    transportId: send.transport.id, producerId: producer.producerId, rtpCapabilities: { codecs: ['opus'] }
  }), { ok: false, error: 'recv_transport_not_found' });
  assert.deepEqual(await service.consume({ id: 'charlie' }, 'room-2', {
    transportId: 'unknown', producerId: producer.producerId, rtpCapabilities: { codecs: ['opus'] }
  }), { ok: false, error: 'recv_transport_not_found' });
  assert.equal(calls.some(([kind, , paused]) => kind === 'consume' && paused === true), true);
  const resumed = await service.resumeConsumer(bob, 'room-1', {
    transportId: receive.transport.id, consumerId: consumed.consumer.id
  });
  assert.deepEqual(resumed, { ok: true, resumed: true });
  assert.equal(calls.some(([kind]) => kind === 'resume'), true);
});

test('participant cleanup closes scoped producers, consumers and transports', async () => {
  const { service, calls } = fixture();
  const alice = { id: 'alice' }, bob = { id: 'bob' };
  const send = await service.createTransport(alice, 'room-1', { direction: 'send' });
  const producer = await service.produce(alice, 'room-1', { transportId: send.transport.id, kind: 'video', rtpParameters: {} });
  const receive = await service.createTransport(bob, 'room-1', { direction: 'recv' });
  const consumer = await service.consume(bob, 'room-1', {
    transportId: receive.transport.id, producerId: producer.producerId, rtpCapabilities: { codecs: ['VP8'] }
  });
  assert.deepEqual(await service.closeParticipant(bob, 'room-1'), { ok: true, closed: true });
  assert.equal(calls.some(([kind]) => kind === 'consumer.close'), true);
  assert.equal(calls.some(([kind]) => kind === 'transport.close'), true);
  assert.deepEqual(await service.closeParticipant(bob, 'room-1'), { ok: true, closed: false });
  assert.equal(consumer.consumer.id, 'consumer-' + receive.transport.id);
});


test('lists only remote producers from the authorized room', async () => {
  const { service } = fixture();
  const alice = { id: 'alice' }, bob = { id: 'bob' };
  const sendA = await service.createTransport(alice, 'room-1', { direction: 'send' });
  const own = await service.produce(alice, 'room-1', { transportId: sendA.transport.id, kind: 'audio', rtpParameters: {} });
  const sendB = await service.createTransport(bob, 'room-2', { direction: 'send' });
  await service.produce(bob, 'room-2', { transportId: sendB.transport.id, kind: 'video', rtpParameters: {} });
  const list = await service.listProducers(bob, 'room-1');
  assert.equal(list.ok, true);
  assert.deepEqual(list.producers, [{ producerId: own.producerId, kind: 'audio', userId: 'alice' }]);
  assert.deepEqual(await service.listProducers(null, 'room-1'), { ok: false, error: 'unauthenticated' });
});
