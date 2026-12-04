import { deleteSetting, getSetting, setSetting } from '../db/settings.repository';

export { invitedNeedsServerStep, onboardingGate, type GateTarget } from './onboarding-gate';

/** Device-level flag: the settings table survives account switches. */
export const ONBOARDING_KEY = 'onboarding.completed';

export async function isOnboardingDone(): Promise<boolean> {
  return (await getSetting(ONBOARDING_KEY)) !== null;
}

export async function markOnboardingDone(): Promise<void> {
  await setSetting(ONBOARDING_KEY, new Date().toISOString());
}

export async function resetOnboarding(): Promise<void> {
  await deleteSetting(ONBOARDING_KEY);
}
