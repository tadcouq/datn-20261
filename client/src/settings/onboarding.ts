import { deleteSetting, getSetting, setSetting } from '../db/settings.repository';

export { invitedNeedsServerStep, onboardingGate, type GateTarget } from './onboarding-gate';

/** Device-level flag: the settings table survives account switches. */
export const ONBOARDING_KEY = 'onboarding.completed';
export const ONBOARDING_PENDING_KEY = 'onboarding.pending';

export async function isOnboardingDone(): Promise<boolean> {
  return (await getSetting(ONBOARDING_KEY)) !== null;
}

export async function markOnboardingDone(): Promise<void> {
  await setSetting(ONBOARDING_KEY, new Date().toISOString());
  await deleteSetting(ONBOARDING_PENDING_KEY);
}

/** Steps 4-5 still to do; survives a router fallback or an app restart. */
export async function markOnboardingPending(): Promise<void> {
  await setSetting(ONBOARDING_PENDING_KEY, '1');
}

export async function isOnboardingPending(): Promise<boolean> {
  return (await getSetting(ONBOARDING_PENDING_KEY)) !== null;
}

export async function resetOnboarding(): Promise<void> {
  await deleteSetting(ONBOARDING_KEY);
  await markOnboardingPending();
}
