import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable } from 'react-native';

import { tr } from '@/i18n';
import { colors } from '@/theme';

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
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tr('Grupy'),
          tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={color as string} size={size} />,
          headerRight: () => (
            <Pressable onPress={() => router.push('/join')} hitSlop={12} style={{ marginRight: 16 }} accessibilityLabel={tr('Dołącz do grupy kodem')}>
              <Ionicons name="enter-outline" size={24} color={colors.accent} />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: tr('Więcej'), tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal" color={color as string} size={size} /> }}
      />
    </Tabs>
  );
}
