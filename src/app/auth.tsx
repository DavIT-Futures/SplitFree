import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { completeLogin } from '@/cloud/cloud';
import { Button, s } from '@/components/ui';
import { tr } from '@/i18n';
import { colors } from '@/theme';

/** Opened after Google sign-in or by the link from the e-mail (splitfree://auth?code=…). */
export default function AuthScreen() {
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const url = Linking.useURL();
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    const link =
      url && /[?#&](code|access_token|error_description)=/.test(url)
        ? url
        : params.code
          ? `splitfree://auth?code=${params.code}`
          : params.error_description
            ? `splitfree://auth?error_description=${encodeURIComponent(params.error_description)}`
            : null;
    if (!link) return;
    done.current = true;
    completeLogin(link)
      .then(() => router.replace('/account'))
      .catch((e: Error) => setError(e.message));
  }, [url, params.code, params.error_description]);

  return (
    <View style={[s.screen, { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }]}>
      {error ? (
        <>
          <Text style={s.title}>{tr('Nie udało się zalogować')}</Text>
          <Text style={[s.muted, { textAlign: 'center' }]}>{error}</Text>
          <Text style={[s.muted, { textAlign: 'center' }]}>{tr('Spróbuj jeszcze raz w Więcej → Konto. Link z maila działa raz i przez godzinę.')}</Text>
          <Button title={tr('Konto')} onPress={() => router.replace('/account')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={s.muted}>{tr('Loguję…')}</Text>
        </>
      )}
    </View>
  );
}
