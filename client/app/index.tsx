import { getSession } from '@/auth/session';
import { useLanguage } from '@/i18n/language';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function Index() {
  useLanguage();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    getSession().then(
      (session) => setAuthenticated(Boolean(session)),
      () => setAuthenticated(false)
    );
  }, []);

  if (authenticated === null) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
  }
  return <Redirect href={authenticated ? '/(tabs)/capture' : '/login'} />;
}
