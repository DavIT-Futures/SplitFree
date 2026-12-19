import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tr } from '@/i18n';
import { colors } from '@/theme';

export type TabName = 'index' | 'balance' | 'people' | 'groups' | 'more';

/** The main tabs, shared by the real tab bar and the copy under every other screen. The first three show the current group. */
export const TABS: { name: TabName; href: '/' | '/balance' | '/people' | '/groups' | '/more'; title: () => string; icon: keyof typeof Ionicons.glyphMap; group: boolean }[] = [
  { name: 'index', href: '/', title: () => tr('Wydatki'), icon: 'receipt-outline', group: true },
  { name: 'balance', href: '/balance', title: () => tr('Saldo'), icon: 'swap-horizontal-outline', group: true },
  { name: 'people', href: '/people', title: () => tr('Osoby'), icon: 'people-outline', group: true },
  { name: 'groups', href: '/groups', title: () => tr('Grupy'), icon: 'albums-outline', group: false },
  { name: 'more', href: '/more', title: () => tr('Więcej'), icon: 'ellipsis-horizontal', group: false },
];

/** Which tab a screen outside the tabs belongs to (lit in the bar under it). */
const OWNER: Record<string, TabName> = {
  'group/[id]': 'index',
  'group-new': 'groups',
  'group-edit': 'index',
  'expense-new': 'index',
  join: 'groups',
  claim: 'index',
  account: 'more',
  auth: 'more',
};

/** Hides the bar while the keyboard is open: the keyboard covers the bottom anyway. */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

/**
 * The bottom menu under every screen that is not one of the tabs, so the main
 * tabs are always one tap away. Tapping closes the screens on top and opens
 * that tab. Keeps clear of the Android navigation bar (3 buttons or gestures).
 */
export function AppTabBar({ route }: { route: string }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  if (keyboard) return null;
  const active = OWNER[route] ?? 'index';
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const color = t.name === active ? colors.accent : colors.muted;
        return (
          <Pressable key={t.name} style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]} onPress={() => router.dismissTo(t.href)} accessibilityRole="tab" accessibilityLabel={t.title()}>
            <Ionicons name={t.icon} size={24} color={color} />
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {t.title()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 4, minHeight: 52, gap: 2 },
  label: { fontSize: 11, fontWeight: '500' },
});
