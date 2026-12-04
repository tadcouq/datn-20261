export type GateTarget = 'welcome' | 'login' | 'app';

/** Where app start goes. Users who already used the app skip the first-run setup. */
export function onboardingGate(s: { done: boolean; hasSession: boolean; hasCachedCourses: boolean }): { target: GateTarget; markDone: boolean } {
  if (s.done) return { target: s.hasSession ? 'app' : 'login', markDone: false };
  if (s.hasSession) return { target: 'app', markDone: true };
  if (s.hasCachedCourses) return { target: 'login', markDone: true };
  return { target: 'welcome', markDone: false };
}

/** An invited learner can skip the server step only when the build ships a server address. */
export function invitedNeedsServerStep(hasBuildApiUrl: boolean): boolean {
  return !hasBuildApiUrl;
}
