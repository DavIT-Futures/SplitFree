import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text } from 'react-native';

import { myUserId, supabaseRemote, useSession } from '@/cloud/cloud';
import { joinGroup } from '@/cloud/sync';
import { Button, Field, s } from '@/components/ui';
import { listMembers } from '@/db/database';
import { tr } from '@/i18n';
import { colors } from '@/theme';

/** Joins a shared group by its code; also opened by invite links (splitfree://join?code=…). */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code?: string; c?: string }>();
  const { session, ready } = useSession();
  const [code, setCode] = useState((params.code ?? params.c ?? '').trim().toUpperCase());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const join = useCallback(async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      const id = await joinGroup(supabaseRemote, value);
      if (!id) return setError(tr('Nie ma grupy z takim kodem. Sprawdź kod u osoby, która zaprasza.'));
      const uid = await myUserId();
      const members = await listMembers(id);
      if (members.some((m) => m.userId === uid)) router.replace({ pathname: '/group/[id]', params: { id } });
      else router.replace({ pathname: '/claim', params: { groupId: id } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  // From an invite link: join right away once signed in.
  useEffect(() => {
    if (started.current || !session || !code || !(params.code ?? params.c)) return;
    started.current = true;
    join(code);
  }, [session, code, params.code, params.c, join]);

  if (!ready) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.accent} />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={[s.text, { marginBottom: 16 }]}>{tr('Wpisz kod grupy od osoby, która cię zaprasza. Kod ma 8 znaków, np. 3FA9C01B.')}</Text>
      <Field label={tr('Kod grupy')} value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={12} placeholder="3FA9C01B" />
      {session ? (
        <Button title={busy ? tr('Dołączam…') : tr('Dołącz')} onPress={() => join(code)} disabled={busy || code.trim().length < 4} />
      ) : (
        <>
          <Text style={s.muted}>{tr('Żeby dołączyć do wspólnej grupy, najpierw się zaloguj.')}</Text>
          <Button title={tr('Zaloguj się')} onPress={() => router.push('/account')} />
        </>
      )}
      {busy && <ActivityIndicator style={{ marginTop: 16 }} color={colors.accent} />}
      {error && <Text style={[s.muted, { color: colors.error, marginTop: 12 }]}>{error}</Text>}
    </ScrollView>
  );
}
