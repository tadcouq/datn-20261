/**
 * Wraps an async task so overlapping callers share the in-flight run instead
 * of starting a second one (startup, the 2.5 s poll and the picker all trigger
 * the deck upload queue).
 */
export function singleFlight<T>(task: () => Promise<T>): { run(): Promise<T>; idle(): Promise<void> } {
  let inFlight: Promise<T> | null = null;
  return {
    run() {
      inFlight ??= task().finally(() => { inFlight = null; });
      return inFlight;
    },
    async idle() {
      await inFlight?.catch(() => undefined);
    }
  };
}
