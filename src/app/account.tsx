import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { cloud, sendLoginLink, signOut, syncNow, useSession } from '@/cloud/cloud';
import { Button, Card, Field, s, SectionTitle } from '@/components/ui';
import { getMeta, pendingChanges } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { lang, tr } from '@/i18n';
import { colors } from '@/theme';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB') : tr('jeszcze nigdy'));

/** Account and cloud sync: sign in with a link from e-mail, sync status, sign out. */
export default function AccountScreen() {
  const { session, ready } = useSession();
  const version = useDataVersion();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    getMeta('lastSync').then(setLastSync);
    pendingChanges().then(setPending);
  }, [version, busy]);

  async function send() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(tr('Podaj poprawny adres e-mail.'));
    setBusy(true);
    setError(null);
    try {
      await sendLoginLink(email);
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function syncNowPressed() {
    setBusy(true);
    setError(null);
    try {
      await syncNow();
    } catch (e) {
      setError(tr('Nie udało się zsynchronizować: {error}', { error: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  }

  if (!cloud()) {
    return (
      <View style={[s.screen, s.content]}>
        <Text style={s.text}>{tr('Chmura nie jest skonfigurowana w tej wersji aplikacji.')}</Text>
      </View>
    );
  }
  if (!ready) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.accent} />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {session ? (
        <>
          <Card>
            <Text style={s.muted}>{tr('Zalogowano jako')}</Text>
            <Text style={s.title}>{session.user.email}</Text>
          </Card>
          <SectionTitle>{tr('Synchronizacja')}</SectionTitle>
          <Card>
            <Text style={s.text}>{tr('Ostatnio: {when}', { when: when(lastSync) })}</Text>
            <Text style={s.muted}>
              {pending ? tr('Zmiany czekające na wysłanie: {n}', { n: pending }) : tr('Wszystkie zmiany są w chmurze.')}
            </Text>
            <Text style={[s.muted, { marginTop: 8 }]}>
              {tr('Synchronizują się tylko grupy udostępnione w chmurze. Grupę udostępnisz ikoną chmurki na jej ekranie.')}
            </Text>
          </Card>
          <Button title={busy ? tr('Synchronizuję…') : tr('Synchronizuj teraz')} onPress={syncNowPressed} disabled={busy} />
          <Button title={tr('Dołącz do grupy kodem')} kind="secondary" onPress={() => router.push('/join')} />
          <Button title={tr('Wyloguj')} kind="secondary" onPress={() => signOut()} />
        </>
      ) : sent ? (
        <Card>
          <Text style={s.title}>{tr('Sprawdź pocztę')}</Text>
          <Text style={[s.text, { marginTop: 8 }]}>{tr('Wysłaliśmy link na {email}. Otwórz go na tym telefonie, a aplikacja sama cię zaloguje.', { email: email.trim() })}</Text>
          <Text style={[s.muted, { marginTop: 8 }]}>{tr('Link działa raz i przez godzinę. Nie ma maila? Zajrzyj do spamu.')}</Text>
          <Button title={tr('Wyślij jeszcze raz')} kind="secondary" onPress={() => setSent(false)} />
        </Card>
      ) : (
        <>
          <Text style={[s.text, { marginBottom: 16 }]}>
            {tr('Zaloguj się, żeby dzielić grupy ze znajomymi: każdy dopisuje wydatki u siebie, a salda zgadzają się na wszystkich telefonach. Bez hasła: dostaniesz link na e-mail.')}
          </Text>
          <Field label={tr('E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="ty@example.com" />
          <Button title={busy ? tr('Wysyłam…') : tr('Wyślij link logowania')} onPress={send} disabled={busy} />
        </>
      )}
      {error && <Text style={[s.muted, { color: colors.error, marginTop: 12 }]}>{error}</Text>}
    </ScrollView>
  );
}
