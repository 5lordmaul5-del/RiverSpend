import {
  authenticateSignalsRequest,
  getSignalsRiverDbStore,
  mapRiverDbError,
  resolveVerifiedSignalsContact,
  getSignalsStorageAdmin
} from '../../../../lib/riverdb/signals-runtime.mjs';
import { createSignalsHandler } from '../../../../infra/riverdb/src/space-signals-handler.mjs';

export default createSignalsHandler({
  authenticate: authenticateSignalsRequest,
  getStore: getSignalsRiverDbStore,
  mapError: mapRiverDbError,
  resolveContact: resolveVerifiedSignalsContact,
  getStorageAdmin: getSignalsStorageAdmin
});
