import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverLiveRetryController } from '../src/reconnect-retry-controller.mjs';

function fakeClock() {
  let now = 0, id = 0;
  const timers = new Map();
  return {
    setTimer(callback, delay) { const key = ++id; timers.set(key, { at: now + delay, callback }); return key; },
    clearTimer(key) { timers.delete(key); },
    async advance(ms) {
      const end = now + ms;
      while (true) {
        const next = [...timers.entries()].sort((a,b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        now = next[1].at; timers.delete(next[0]); await next[1].callback();
        await Promise.resolve();
      }
      now = end;
    },
    pending() { return [...timers.values()].map(x => x.at - now).sort((a,b) => a-b); }
  };
}

test('runs exactly three retries with progressive 1s, 2s and 4s backoff', async () => {
  const clock = fakeClock(), started = [], exhausted = [];
  const controller = createRiverLiveRetryController({
    runAttempt: async (n) => { started.push(n); throw new Error('offline'); },
    setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    onAttemptStart: (n) => started.push('start:' + n),
    onExhausted: () => exhausted.push(true)
  });
  assert.equal(controller.schedule(), true);
  assert.deepEqual(clock.pending(), [1000]);
  await clock.advance(1000);
  assert.deepEqual(clock.pending(), [2000]);
  await clock.advance(2000);
  assert.deepEqual(clock.pending(), [4000]);
  await clock.advance(4000);
  assert.deepEqual(controller.getState(), { attempts: 3, scheduled: false, running: false, exhausted: true });
  assert.equal(controller.schedule(), false);
  assert.deepEqual(exhausted, [true]);
  assert.deepEqual(started, ['start:1', 1, 'start:2', 2, 'start:3', 3]);
  assert.deepEqual(clock.pending(), []);
});

test('deduplicates scheduled retries and resets the budget after connection recovery', async () => {
  const clock = fakeClock(), started = [];
  const controller = createRiverLiveRetryController({
    runAttempt: async (n) => started.push(n),
    setTimer: clock.setTimer, clearTimer: clock.clearTimer
  });
  assert.equal(controller.schedule(), true);
  assert.equal(controller.schedule(), false);
  await clock.advance(1000);
  assert.deepEqual(started, [1]);
  controller.reset();
  assert.deepEqual(controller.getState(), { attempts: 0, scheduled: false, running: false, exhausted: false });
  assert.equal(controller.schedule(), true);
  assert.deepEqual(clock.pending(), [1000]);
});

test('manual retry resets an exhausted budget and starts again at one second', async () => {
  const clock = fakeClock(), started = [];
  const controller = createRiverLiveRetryController({
    runAttempt: async (n) => { started.push(n); throw new Error('offline'); },
    setTimer: clock.setTimer, clearTimer: clock.clearTimer
  });
  controller.schedule();
  await clock.advance(7000);
  assert.equal(controller.getState().attempts, 3);
  controller.reset();
  controller.schedule();
  assert.deepEqual(clock.pending(), [1000]);
  await clock.advance(1000);
  assert.deepEqual(started, [1, 2, 3, 1]);
});

test('cancel during a pending retry prevents stale callbacks from starting', async () => {
  const clock = fakeClock(); let calls = 0;
  const controller = createRiverLiveRetryController({
    runAttempt: async () => { calls += 1; },
    setTimer: clock.setTimer, clearTimer: clock.clearTimer
  });
  controller.schedule();
  controller.cancel();
  await clock.advance(5000);
  assert.equal(calls, 0);
  assert.equal(controller.getState().scheduled, false);
});

test('a late completion after cancellation cannot schedule another retry', async () => {
  const clock = fakeClock(); let release; let calls = 0;
  const controller = createRiverLiveRetryController({
    runAttempt: async () => { calls += 1; await new Promise(resolve => { release = resolve; }); throw new Error('late failure'); },
    setTimer: clock.setTimer, clearTimer: clock.clearTimer
  });
  controller.schedule();
  const advancing = clock.advance(1000);
  await new Promise(resolve => setImmediate(resolve));
  controller.cancel();
  release();
  await advancing;
  assert.equal(calls, 1);
  assert.deepEqual(clock.pending(), []);
});
