import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { startAutoSync } from '@/cloud/cloud';
import { AppTabBar } from '@/components/AppTabBar';
import { LiveUpdateBanner } from '@/components/LiveUpdateBanner';
import { getDb } from '@/db/database';
import { tr } from '@/i18n';
import { colors, scheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 300, fade: true });

const NO_MENU = new Set(['(tabs)', 'claim']);

export default function RootLayout() {
  // Every stack screen has the bottom menu (AppTabBar) under it, which also keeps it above the Android
  // navigation bar (3 buttons or gesture pill). The tab group has its own tab bar. "Who are you?" after joining
  // is a required choice, so it gets no menu, only the navigation bar inset.
  const insets = useSafeAreaInsets();
  useEffect(() => {
    getDb()
      .catch((e: Error) => console.warn(`Database: ${e.message}`))
      .finally(() => {
        SplashScreen.hideAsync().catch(() => {});
        startAutoSync();
      });
  }, []);

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
        screenLayout={({ route, children }) =>
          NO_MENU.has(route.name) ? (
            children
          ) : (
            <View style={{ flex: 1 }}>
              <View style={{ flex: 1 }}>{children}</View>
              <AppTabBar route={route.name} />
            </View>
          )
        }
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="group-new" options={{ title: tr('Nowa grupa'), presentation: 'modal' }} />
        <Stack.Screen name="groups" options={{ title: tr('Twoje grupy') }} />
        <Stack.Screen name="group-edit" options={{ title: tr('Nazwa grupy'), presentation: 'modal' }} />
        <Stack.Screen name="group/[id]" options={{ title: '' }} />
        <Stack.Screen name="expense-new" options={{ title: tr('Nowy wydatek'), presentation: 'modal' }} />
        <Stack.Screen name="account" options={{ title: tr('Konto i synchronizacja') }} />
        <Stack.Screen name="auth" options={{ title: tr('Logowanie') }} />
        <Stack.Screen name="join" options={{ title: tr('Dołącz do grupy') }} />
        <Stack.Screen name="claim" options={{ title: tr('Kim jesteś?'), headerBackVisible: false, contentStyle: { backgroundColor: colors.background, paddingBottom: insets.bottom } }} />
      </Stack>
      <LiveUpdateBanner />
    </>
  );
}
