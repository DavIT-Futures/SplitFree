import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable } from 'react-native';

import { TABS } from '@/components/AppTabBar';
import { tr } from '@/i18n';
import { colors } from '@/theme';

/** Header titles where the tab label alone is too short. */
const HEADER: Partial<Record<(typeof TABS)[number]['name'], () => string>> = {
  account: () => tr('Konto i synchronizacja'),
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title(),
            headerTitle: HEADER[t.name]?.() ?? t.title(),
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} color={color as string} size={size} />,
            headerRight:
              t.name === 'index'
                ? () => (
                    <Pressable onPress={() => router.push('/join')} hitSlop={12} style={{ marginRight: 16 }} accessibilityLabel={tr('Dołącz do grupy kodem')}>
                      <Ionicons name="enter-outline" size={24} color={colors.accent} />
                    </Pressable>
                  )
                : undefined,
          }}
        />
      ))}
    </Tabs>
  );
}
