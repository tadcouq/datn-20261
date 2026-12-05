import { getCardSource, listCardGenerations, submitDeviceDrafts, type CardGeneration } from '../api/cards';
import { getSession } from '../auth/session';
import { appleAiAvailability, generateDeviceCards } from '../platform/apple-llm';
import { withServerOperation } from '../settings/server-runtime';
import { pendingDeviceGenerations, runDeviceGenerations, type DeviceRunOutcome } from './device-card-runner';
import { singleFlight } from './single-flight';

const deps = {
  getCardSource,
  submitDeviceDrafts,
  availability: appleAiAvailability,
  generate: generateDeviceCards
};

let known: CardGeneration[] | null = null;

const flight = singleFlight(() => withServerOperation(async (): Promise<DeviceRunOutcome[]> => {
  if (!(await getSession())) return [];
  const generations = known ?? await listCardGenerations();
  known = null;
  return runDeviceGenerations(deps, generations);
}));

/**
 * Generates drafts for on-device (Apple Intelligence) jobs the server is waiting on. Pass the
 * generations the caller already fetched to skip a request; overlapping calls share one run.
 */
export function processDeviceCardGenerations(generations?: CardGeneration[]): Promise<DeviceRunOutcome[]> {
  if (generations) {
    if (!pendingDeviceGenerations(generations).length) return Promise.resolve([]);
    known = generations;
  }
  return flight.run();
}
