import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { startAutoSync } from '@/cloud/cloud';
import { LiveUpdateBanner } from '@/components/LiveUpdateBanner';
import { getDb } from '@/db/database';
import { tr } from '@/i18n';
import { colors, scheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 300, fade: true });

export default function RootLayout() {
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
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="group-new" options={{ title: tr('Nowa grupa'), presentation: 'modal' }} />
        <Stack.Screen name="group/[id]" options={{ title: '' }} />
        <Stack.Screen name="expense-new" options={{ title: tr('Nowy wydatek'), presentation: 'modal' }} />
        <Stack.Screen name="members" options={{ title: tr('Osoby w grupie') }} />
        <Stack.Screen name="account" options={{ title: tr('Konto i synchronizacja') }} />
        <Stack.Screen name="auth" options={{ title: tr('Logowanie') }} />
        <Stack.Screen name="join" options={{ title: tr('Dołącz do grupy') }} />
        <Stack.Screen name="claim" options={{ title: tr('Kim jesteś?'), headerBackVisible: false }} />
      </Stack>
      <LiveUpdateBanner />
    </>
  );
}
