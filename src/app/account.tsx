import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { cloud, deleteAccount, openGoogleLogin, REVIEW_EMAIL, sendLoginLink, signInForReview, signOut, syncNow, useGoogleLogin, useSession } from '@/cloud/cloud';
import { Button, Card, Field, s, SectionTitle } from '@/components/ui';
import { getMeta, pendingChanges } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { lang, tr } from '@/i18n';
import { colors, radius, space } from '@/theme';
import { PRIVACY_URL } from '@/version';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB') : tr('jeszcze nigdy'));

/** Account and cloud sync: sign in with Google or a link from e-mail, sync status, sign out, delete the account. */
export default function AccountScreen() {
  const { session, ready } = useSession();
  const google = useGoogleLogin();
  const version = useDataVersion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    getMeta('lastSync').then(setLastSync);
    pendingChanges().then(setPending);
  }, [version, busy]);

  const review = email.trim().toLowerCase() === REVIEW_EMAIL;

  async function send() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(tr('Podaj poprawny adres e-mail.'));
    setBusy(true);
    setError(null);
    try {
      setDeleted(false);
      if (review) await signInForReview(password);
      else {
        await sendLoginLink(email);
        setSent(true);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function googlePressed() {
    setBusy(true);
    setError(null);
    setDeleted(false);
    try {
      await openGoogleLogin();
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

  async function deletePressed() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      setDeleting(false);
      setSent(false);
      setEmail('');
      setPassword('');
      setDeleted(true);
    } catch (e) {
      setError(tr('Nie udało się usunąć konta: {error}', { error: (e as Error).message }));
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
          <SectionTitle>{tr('Usunięcie konta')}</SectionTitle>
          {deleting ? (
            <Card style={{ borderColor: colors.error, borderWidth: 1 }}>
              <Text style={s.title}>{tr('Usunąć konto na zawsze?')}</Text>
              <Text style={[s.text, { marginTop: 8 }]}>{tr('Znikną: konto z adresem e-mail, grupy w chmurze, do których nikt inny nie dołączył, i wszystkie wspólne grupy na tym telefonie.')}</Text>
              <Text style={[s.text, { marginTop: 8 }]}>{tr('W grupach, w których są inni, wydatki zostaną, żeby zgadzały się ich salda, ale bez twojego imienia.')}</Text>
              <Text style={[s.muted, { marginTop: 8 }]}>{tr('Grupy, których nie udostępniasz w chmurze, zostają na telefonie. Tego nie da się cofnąć.')}</Text>
              <Button title={busy ? tr('Usuwam…') : tr('Usuń konto na zawsze')} danger onPress={deletePressed} disabled={busy} />
              <Button title={tr('Anuluj')} kind="secondary" onPress={() => setDeleting(false)} disabled={busy} />
            </Card>
          ) : (
            <Button title={tr('Usuń konto')} kind="secondary" danger onPress={() => setDeleting(true)} disabled={busy} />
          )}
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
          {deleted && (
            <Card>
              <Text style={s.title}>{tr('Konto usunięte')}</Text>
              <Text style={[s.muted, { marginTop: 4 }]}>{tr('Konto i jego dane zniknęły z chmury.')}</Text>
            </Card>
          )}
          <Text style={[s.text, { marginBottom: 16 }]}>
            {tr('Zaloguj się, żeby dzielić grupy ze znajomymi: każdy dopisuje wydatki u siebie, a salda zgadzają się na wszystkich telefonach.')}
          </Text>
          {google && (
            <>
              <Pressable onPress={googlePressed} disabled={busy} style={({ pressed }) => [g.button, (pressed || busy) && { opacity: 0.6 }]} accessibilityRole="button">
                <Image source={require('../../assets/images/google-g.png')} style={g.logo} />
                <Text style={g.text}>{tr('Zaloguj się przez Google')}</Text>
              </Pressable>
              <View style={g.or}>
                <View style={g.line} />
                <Text style={s.muted}>{tr('albo bez konta Google')}</Text>
                <View style={g.line} />
              </View>
            </>
          )}
          <Field label={tr('E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="ty@example.com" />
          {review && <Field label={tr('Hasło')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />}
          {!review && <Text style={s.muted}>{tr('Bez hasła: dostaniesz link na e-mail.')}</Text>}
          <Button title={review ? tr('Zaloguj się') : busy ? tr('Wysyłam…') : tr('Wyślij link logowania')} kind={google ? 'secondary' : 'primary'} onPress={send} disabled={busy} />
        </>
      )}
      {error && <Text style={[s.muted, { color: colors.error, marginTop: 12 }]}>{error}</Text>}
      <Text style={[s.muted, { marginTop: 24, textAlign: 'center', textDecorationLine: 'underline' }]} onPress={() => Linking.openURL(PRIVACY_URL)} accessibilityRole="link">
        {tr('Polityka prywatności')}
      </Text>
    </ScrollView>
  );
}

/** Colours from Google's branding guidelines for the sign-in button (light theme, on any background). */
const g = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#747775', borderRadius: radius.m, paddingVertical: 13 },
  logo: { width: 20, height: 20, marginRight: 10 },
  text: { color: '#1F1F1F', fontSize: 16, fontWeight: '600' },
  or: { flexDirection: 'row', alignItems: 'center', gap: space.m, marginVertical: space.l },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
