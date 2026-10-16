import { Tabs } from 'expo-router';
import { colors } from '@/theme/colors';

export default function TabsLayout() {
  return (
    <Tabs
      initialRouteName="capture"
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border }
      }}
    >
      <Tabs.Screen name="capture" options={{ title: 'Chụp', tabBarLabel: 'Chụp' }} />
      <Tabs.Screen name="library" options={{ title: 'Thư viện', tabBarLabel: 'Thư viện' }} />
      <Tabs.Screen name="review" options={{ title: 'Ôn tập', tabBarLabel: 'Ôn tập' }} />
      <Tabs.Screen name="progress" options={{ title: 'Tiến độ', tabBarLabel: 'Tiến độ' }} />
      <Tabs.Screen
        name="groups"
        options={{
          title: 'Nhóm học',
          tabBarLabel: 'Nhóm',
          href: process.env.EXPO_PUBLIC_ENABLE_SOCIAL === 'true' ? undefined : null
        }}
      />
    </Tabs>
  );
}
