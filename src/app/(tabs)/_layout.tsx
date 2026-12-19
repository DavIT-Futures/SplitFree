import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { TABS } from '@/components/AppTabBar';
import { GroupHeader } from '@/group/ui';
import { tr } from '@/i18n';
import { colors } from '@/theme';

/** Groups is the first tab, but the app still opens on the current group's expenses. */
export const unstable_settings = { initialRouteName: 'index' };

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
            title: t.name === 'groups' ? tr('Twoje grupy') : t.title(),
            tabBarLabel: t.title(),
            // Group tabs: the group's own header (tile, big name, details; tap to switch groups).
            header: t.group ? () => <GroupHeader /> : undefined,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} color={color as string} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
