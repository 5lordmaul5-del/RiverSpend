import { createRiverLiveBrowserClient } from './browser-client.mjs';

/**
 * Load mediasoup-client only in the browser path. Keeping the package import
 * behind this factory prevents server-side rendering from touching browser
 * media APIs and makes the SDK boundary testable.
 */
export async function createRiverLiveClient(config, importModule = () => import('mediasoup-client')) {
  if (typeof window === 'undefined') {
    throw new Error('riverlive_browser_environment_required');
  }
  const sdk = await importModule();
  const Device = sdk.Device || sdk.default?.Device || sdk.default;
  if (typeof Device !== 'function') {
    throw new Error('riverlive_mediasoup_device_unavailable');
  }
  return createRiverLiveBrowserClient({ ...config, Device });
}
