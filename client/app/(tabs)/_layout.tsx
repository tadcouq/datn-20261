import { t } from '@/i18n/core';
import { useLanguage } from '@/i18n/language';
import { Pressable, type ColorValue } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useAppTheme } from '@/theme/theme';
import { Icon, type IconName } from '@/components/ui';

const tabIcon = (outline: IconName, filled: IconName) =>
  ({ color, focused }: { color: ColorValue; focused: boolean }) => <Icon name={focused ? filled : outline} size={24} color={color} />;

export default function TabsLayout() {
  useLanguage();
  const { colors } = useAppTheme();
  const router = useRouter();
  return (
    <Tabs
      initialRouteName="capture"
      screenOptions={{
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={t("Mở Cài đặt")} hitSlop={8} onPress={() => router.push('/settings')} style={{ paddingHorizontal: 16, minHeight: 48, justifyContent: 'center' }}>
            <Icon name="gearshape" size={22} color={colors.primary} />
          </Pressable>
        ),
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border }
      }}
    >
      <Tabs.Screen name="capture" options={{ title: t("Chụp"), tabBarLabel: t("Chụp"), tabBarIcon: tabIcon('camera', 'camera.fill') }} />
      <Tabs.Screen name="courses" options={{ title: t("Môn học"), tabBarLabel: t("Môn học"), tabBarIcon: tabIcon('books.vertical', 'books.vertical.fill') }} />
      <Tabs.Screen name="cards" options={{ title: t("Card"), tabBarLabel: t("Card"), tabBarIcon: tabIcon('rectangle.stack', 'rectangle.stack.fill') }} />
      <Tabs.Screen name="review" options={{ title: t("Ôn tập"), tabBarLabel: t("Ôn tập"), tabBarIcon: tabIcon('arrow.clockwise.circle', 'arrow.clockwise.circle.fill') }} />
      <Tabs.Screen name="progress" options={{ title: t("Tiến độ"), tabBarLabel: t("Tiến độ"), tabBarIcon: tabIcon('chart.bar', 'chart.bar.fill') }} />
      <Tabs.Screen
        name="groups"
        options={{
          title: t("Nhóm học"),
          tabBarLabel: t("Nhóm"),
          tabBarIcon: tabIcon('person.2', 'person.2.fill'),
          href: process.env.EXPO_PUBLIC_ENABLE_SOCIAL === 'true' ? undefined : null
        }}
      />
    </Tabs>
  );
}
