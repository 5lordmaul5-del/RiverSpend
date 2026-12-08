/**
 * Keep the RiverDB migration explicitly opt-in until its deployment runtime is verified.
 * Only the exact public build-time value "true" enables the RiverDB path.
 */
export function isRiverDbSignalsEnabled(value) {
  return value === 'true';
}
