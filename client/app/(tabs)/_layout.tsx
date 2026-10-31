import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Pressable, Text } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useAppTheme } from '@/theme/theme';

export default function TabsLayout() {
  useLanguage();
  const { colors } = useAppTheme();
  const router = useRouter();
  return (
    <Tabs
      initialRouteName="capture"
      screenOptions={{
        headerRight: () => <Pressable accessibilityRole="button" accessibilityLabel={t("Mở Cài đặt")} onPress={() => router.push('/settings')} style={{ paddingHorizontal: 16, minHeight: 48, justifyContent: 'center' }}><Text style={{ color: colors.primary, fontWeight: '700' }}>{t("Cài đặt")}</Text></Pressable>,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border }
      }}
    >
      <Tabs.Screen name="capture" options={{ title: t("Chụp"), tabBarLabel: t("Chụp") }} />
      <Tabs.Screen name="courses" options={{ title: t("Môn học"), tabBarLabel: t("Môn học") }} />
      <Tabs.Screen name="library" options={{ title: t("Thư viện"), tabBarLabel: t("Thư viện") }} />
      <Tabs.Screen name="review" options={{ title: t("Ôn tập"), tabBarLabel: t("Ôn tập") }} />
      <Tabs.Screen name="progress" options={{ title: t("Tiến độ"), tabBarLabel: t("Tiến độ") }} />
      <Tabs.Screen
        name="groups"
        options={{
          title: t("Nhóm học"),
          tabBarLabel: t("Nhóm"),
          href: process.env.EXPO_PUBLIC_ENABLE_SOCIAL === 'true' ? undefined : null
        }}
      />
    </Tabs>
  );
}
