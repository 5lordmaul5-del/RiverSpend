/**
 * Deterministic retry scheduler for RiverLive media recovery.
 * Attempts are counted when they start; delays are 1s, 2s, then 4s.
 * A successful transport-state notification resets the budget. Manual retry
 * explicitly starts a fresh three-attempt budget.
 */
export function createRiverLiveRetryController({
  runAttempt,
  isActive = () => true,
  setTimer = (callback, delay) => setTimeout(callback, delay),
  clearTimer = (timer) => clearTimeout(timer),
  onAttemptStart = () => {},
  onExhausted = () => {},
  onScheduled = () => {}
}) {
  let attempts = 0;
  let timer = null;
  let running = false;
  let generation = 0;
  let exhaustionNotified = false;

  const schedule = () => {
    if (!isActive() || timer !== null || running) return false;
    if (attempts >= 3) {
      if (!exhaustionNotified) { exhaustionNotified = true; onExhausted(); }
      return false;
    }
    const delay = Math.min(1000 * (2 ** attempts), 4000);
    const scheduledGeneration = generation;
    onScheduled({ delay, nextAttempt: attempts + 1 });
    timer = setTimer(async () => {
      timer = null;
      if (scheduledGeneration !== generation || !isActive() || running) return;
      attempts += 1;
      running = true;
      onAttemptStart(attempts);
      let shouldRetry = false;
      try {
        shouldRetry = (await runAttempt(attempts)) === false;
      } catch {
        // The component reports the specific error. Rejections count as a
        // failed attempt and consume the same bounded retry budget.
        shouldRetry = true;
      } finally {
        running = false;
        if (shouldRetry && scheduledGeneration === generation && isActive()) schedule();
      }
    }, delay);
    return true;
  };

  return {
    schedule,
    reset() {
      generation += 1;
      if (timer !== null) clearTimer(timer);
      timer = null;
      attempts = 0;
      exhaustionNotified = false;
      running = false;
    },
    cancel() {
      generation += 1;
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
    getState() {
      return { attempts, scheduled: timer !== null, running, exhausted: attempts >= 3 && timer === null && !running };
    }
  };
}
