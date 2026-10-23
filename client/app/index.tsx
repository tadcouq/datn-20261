import { useLanguage } from '@/i18n/language';
import { Redirect } from 'expo-router';

export default function Index() {
  useLanguage();
  return <Redirect href="/(tabs)/capture" />;
}
