import { getSession } from '@/auth/session';
import { listCachedCourses } from '@/db/course.repository';
import { useLanguage } from '@/i18n/language';
import { isOnboardingDone, markOnboardingDone, onboardingGate, type GateTarget } from '@/settings/onboarding';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

const HREF: Record<GateTarget, '/welcome' | '/login' | '/(tabs)/today'> = { welcome: '/welcome', login: '/login', app: '/(tabs)/today' };

export default function Index() {
  useLanguage();
  const [target, setTarget] = useState<GateTarget | null>(null);

  useEffect(() => {
    void (async () => {
      const [done, session, courses] = await Promise.all([
        isOnboardingDone().catch(() => true),
        getSession().catch(() => null),
        listCachedCourses().catch(() => [])
      ]);
      const gate = onboardingGate({ done, hasSession: Boolean(session), hasCachedCourses: courses.length > 0 });
      if (gate.markDone) await markOnboardingDone().catch(() => undefined);
      setTarget(gate.target);
    })();
  }, []);

  if (target === null) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
  }
  return <Redirect href={HREF[target]} />;
}
