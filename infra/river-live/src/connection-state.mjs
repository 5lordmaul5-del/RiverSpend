/**
 * Shared RiverLive transport readiness predicates.
 * Keep these independent from browser APIs so retry decisions are testable.
 */
export function areMediaTransportsConnected(states) {
  return states?.send === 'connected' && states?.recv === 'connected';
}

export function hasFailedMediaTransport(states) {
  return Boolean(states && ['send', 'recv'].some((direction) =>
    states[direction] === 'failed' || states[direction] === 'disconnected'
  ));
}
