export type GateTarget = 'welcome' | 'login' | 'setup' | 'app';

/** Where app start goes. Users who already used the app skip the first-run setup. */
export function onboardingGate(s: { done: boolean; pending?: boolean; hasSession: boolean; hasCachedCourses: boolean }): { target: GateTarget; markDone: boolean } {
  if (s.done) return { target: s.hasSession ? 'app' : 'login', markDone: false };
  // Set at sign-in during setup, so a router fallback to index resumes setup rather than skipping it.
  if (s.pending && s.hasSession) return { target: 'setup', markDone: false };
  if (s.hasSession) return { target: 'app', markDone: true };
  if (s.hasCachedCourses) return { target: 'login', markDone: true };
  return { target: 'welcome', markDone: false };
}

/** An invited learner can skip the server step only when the build ships a server address. */
export function invitedNeedsServerStep(hasBuildApiUrl: boolean): boolean {
  return !hasBuildApiUrl;
}
