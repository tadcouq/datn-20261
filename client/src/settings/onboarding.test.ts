import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { invitedNeedsServerStep, onboardingGate } from './onboarding-gate';

describe('onboardingGate', () => {
  it('sends a fresh install to the welcome step', () => {
    assert.deepEqual(onboardingGate({ done: false, hasSession: false, hasCachedCourses: false }), { target: 'welcome', markDone: false });
  });

  it('lets an existing signed-in user straight in and records the flag', () => {
    assert.deepEqual(onboardingGate({ done: false, hasSession: true, hasCachedCourses: false }), { target: 'app', markDone: true });
  });

  it('sends a signed-out user with cached courses to sign in without the wizard', () => {
    assert.deepEqual(onboardingGate({ done: false, hasSession: false, hasCachedCourses: true }), { target: 'login', markDone: true });
  });

  it('resumes setup after sign-in instead of treating the new user as an existing one', () => {
    assert.deepEqual(onboardingGate({ done: false, pending: true, hasSession: true, hasCachedCourses: false }), { target: 'setup', markDone: false });
  });

  it('keeps the usual routing once setup is done', () => {
    assert.deepEqual(onboardingGate({ done: true, hasSession: false, hasCachedCourses: false }), { target: 'login', markDone: false });
    assert.deepEqual(onboardingGate({ done: true, hasSession: true, hasCachedCourses: true }), { target: 'app', markDone: false });
  });
});

describe('invitedNeedsServerStep', () => {
  it('asks for an address when the build has none', () => {
    assert.equal(invitedNeedsServerStep(false), true);
    assert.equal(invitedNeedsServerStep(true), false);
  });
});
