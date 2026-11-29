import type { CardGeneration, CardSource, SubmitDeviceDrafts } from '../api/cards';
import {
  buildDevicePrompt,
  cleanDeviceCards,
  DEVICE_INSTRUCTIONS,
  deviceErrorCode,
  unavailableReasonMessage,
  type AppleRuntime,
  type DeviceAiAvailability,
  type DeviceCard
} from '../domain/device-cards';

export interface DeviceRunnerDeps {
  getCardSource(captureId: string): Promise<CardSource>;
  submitDeviceDrafts(captureId: string, body: SubmitDeviceDrafts): Promise<unknown>;
  availability(runtime: AppleRuntime): Promise<DeviceAiAvailability>;
  generate(runtime: AppleRuntime, instructions: string, prompt: string, maxCards: number): Promise<DeviceCard[]>;
}

export type DeviceRunOutcome = 'submitted' | 'failed' | 'stale' | 'error';

const errorCode = (cause: unknown): string | undefined =>
  typeof cause === 'object' && cause !== null && 'code' in cause && typeof cause.code === 'string' ? cause.code : undefined;

/** Jobs the server waits on this iPhone for: on-device and still queued or running. */
export function pendingDeviceGenerations(generations: CardGeneration[]): CardGeneration[] {
  return generations.filter((item) => item.runsOnDevice && (item.status === 'QUEUED' || item.status === 'RUNNING'));
}

/**
 * Runs one Apple Intelligence generation (on the device or on Private Cloud Compute, as the
 * server's card source says) and reports the result to the server. A failure of the model is
 * reported as a FAILED job (the inbox then offers "Thử lại"); a network failure leaves the job
 * open so the next poll tries again.
 */
export async function runDeviceGeneration(deps: DeviceRunnerDeps, generation: CardGeneration): Promise<DeviceRunOutcome> {
  try {
    // On-device jobs always come from a capture; slide jobs run on the server.
    if (!generation.captureId) return 'stale';
    const source = await deps.getCardSource(generation.captureId);
    if (source.jobId !== generation.jobId) return 'stale';
    // Servers from before Private Cloud Compute send no runtime: they only know the on-device model.
    const runtime = source.runtime ?? 'ON_DEVICE';
    const availability = await deps.availability(runtime);
    let body: SubmitDeviceDrafts;
    if (!availability.available) {
      body = { jobId: generation.jobId, runtime, errorCode: 'APPLE_AI_UNAVAILABLE', message: unavailableReasonMessage(availability.reason, runtime) };
    } else {
      try {
        const cards = await deps.generate(runtime, DEVICE_INSTRUCTIONS, buildDevicePrompt(source, runtime), source.maxCards);
        body = { jobId: generation.jobId, runtime, cards: cleanDeviceCards(cards, source.maxCards) };
      } catch (cause) {
        body = {
          jobId: generation.jobId,
          runtime,
          errorCode: deviceErrorCode(errorCode(cause)),
          message: (cause instanceof Error ? cause.message : String(cause)).slice(0, 500)
        };
      }
    }
    await deps.submitDeviceDrafts(generation.captureId, body);
    return 'cards' in body ? 'submitted' : 'failed';
  } catch (cause) {
    const code = errorCode(cause);
    if (code === 'CARD_GENERATION_STALE' || code === 'CAPTURE_NOT_FOUND') return 'stale';
    return 'error';
  }
}

/** One at a time: the model is slow and memory-heavy, and jobs are independent. */
export async function runDeviceGenerations(deps: DeviceRunnerDeps, generations: CardGeneration[]): Promise<DeviceRunOutcome[]> {
  const outcomes: DeviceRunOutcome[] = [];
  for (const generation of pendingDeviceGenerations(generations)) {
    outcomes.push(await runDeviceGeneration(deps, generation));
  }
  return outcomes;
}
