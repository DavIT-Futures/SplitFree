import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';

import { myUserId, supabaseRemote, syncNow } from '@/cloud/cloud';
import { inviteLink, shareGroup } from '@/cloud/sync';

import { Amount, Card, s, SectionTitle } from '@/components/ui';
import { addPayment, deleteExpense, groupOverview } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { today } from '@/dates';
import { lang, plural, tr } from '@/i18n';
import { pairwiseDebts } from '@/money/balance';
import { categoryIcon, categoryName } from '@/money/categories';
import { formatAmount } from '@/money/money';
import { colors } from '@/theme';

type Overview = Awaited<ReturnType<typeof groupOverview>>;

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const version = useDataVersion();
  const [data, setData] = useState<Overview | null>(null);

  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    groupOverview(id).then(setData);
  }, [id, version]);

  // Fresh data from friends when the group is opened.
  useEffect(() => {
    syncNow().catch(() => {});
  }, [id]);

  if (!data?.group) return <View style={s.screen} />;
  const { group, members, expenses, converted, balances, transfers } = data;
  /** The expense in the group's currency (same index as in expenses). */
  const inGroup = (i: number) => converted[i].amount;

  const invite = (code: string) =>
    Share.share({ message: tr('Dołącz do grupy „{name}” w SplitFree: {link} (kod: {code})', { name: group.name, link: inviteLink(code), code }) }).catch(() => {});

  async function share() {
    if (group.cloud && group.inviteCode) return invite(group.inviteCode);
    if (!(await myUserId())) {
      Alert.alert(tr('Wspólna grupa'), tr('Zaloguj się, żeby udostępnić grupę znajomym.'), [
        { text: tr('Anuluj'), style: 'cancel' },
        { text: tr('Zaloguj się'), onPress: () => router.push('/account') },
      ]);
      return;
    }
    Alert.alert(tr('Udostępnić grupę?'), tr('Grupa trafi do chmury. Zobaczą ją tylko osoby, którym wyślesz kod lub link.'), [
      { text: tr('Anuluj'), style: 'cancel' },
      {
        text: tr('Udostępnij'),
        onPress: async () => {
          setSharing(true);
          try {
            const code = await shareGroup(supabaseRemote, group.id);
            if (code) invite(code);
          } catch (e) {
            Alert.alert(tr('Nie udało się udostępnić'), (e as Error).message);
          } finally {
            setSharing(false);
          }
        },
      },
    ]);
  }

  const askDelete = (expenseId: string, title: string) =>
    Alert.alert(tr('Usunąć?'), title, [
      { text: tr('Anuluj'), style: 'cancel' },
      { text: tr('Usuń'), style: 'destructive', onPress: () => deleteExpense(expenseId) },
    ]);
  const before = pairwiseDebts(converted).length;
  const spent = expenses.reduce((a, e, i) => a + (e.kind === 'expense' ? inGroup(i) : 0), 0);
  const sums = new Map<string, number>();
  expenses.forEach((e, i) => {
    if (e.kind === 'expense') sums.set(e.category ?? 'other', (sums.get(e.category ?? 'other') ?? 0) + inGroup(i));
  });
  const byCategory = [...sums].sort((a, b) => b[1] - a[1]);
  const name = (memberId: string) => members.find((m) => m.id === memberId)?.name ?? '?';

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () => (
            <Pressable onPress={share} disabled={sharing} hitSlop={12} accessibilityLabel={group.cloud ? tr('Zaproś znajomych') : tr('Udostępnij grupę')}>
              <Ionicons name={group.cloud ? 'person-add-outline' : 'cloud-upload-outline'} size={24} color={colors.accent} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={s.content}>
        {group.cloud && group.inviteCode && (
          <Pressable onPress={() => invite(group.inviteCode!)}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name="cloud-done-outline" size={22} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={s.text}>{tr('Wspólna grupa · kod {code}', { code: group.inviteCode })}</Text>
                <Text style={s.muted}>{tr('Dotknij, żeby wysłać zaproszenie')}</Text>
              </View>
            </Card>
          </Pressable>
        )}
        <View style={[s.row, { alignItems: 'flex-end' }]}>
          <SectionTitle>{tr('Saldo')}</SectionTitle>
          <Pressable onPress={() => router.push({ pathname: '/members', params: { groupId: group.id } })} hitSlop={10} style={{ marginBottom: 8 }}>
            <Text style={[s.muted, { color: colors.accent }]}>{tr('Osoby')} ›</Text>
          </Pressable>
        </View>
        <Card>
          {members.map((m) => (
            <View key={m.id} style={[s.row, { paddingVertical: 4 }]}>
              <Text style={s.text}>
                {m.name}
                {m.isMe ? <Text style={s.muted}> ({tr('ty')})</Text> : null}
              </Text>
              <Amount value={balances.get(m.id) ?? 0} currency={group.currency} signed />
            </View>
          ))}
        </Card>

        {transfers.length > 0 && (
          <>
            <SectionTitle>{tr('Jak się rozliczyć')}</SectionTitle>
            <Card>
              {transfers.map((t) => (
                <View key={`${t.from}-${t.to}`} style={[s.row, { paddingVertical: 6 }]}>
                  <Text style={[s.text, { flex: 1 }]}>
                    {name(t.from)} → {name(t.to)}
                  </Text>
                  <Amount value={t.amount} currency={group.currency} />
                  <Pressable onPress={() => addPayment(group.id, t, today())} hitSlop={10} style={{ marginLeft: 12 }} accessibilityLabel={tr('Zapisz spłatę')}>
                    <Ionicons name="checkmark-circle-outline" size={26} color={colors.accent} />
                  </Pressable>
                </View>
              ))}
            </Card>
            <Text style={[s.muted, { marginTop: -4 }]}>
              {tr('Bez upraszczania: {before}. Po uproszczeniu: {after}.', {
                before: `${before} ${plural(before, 'przelew', 'przelewy', 'przelewów')}`,
                after: `${transfers.length} ${plural(transfers.length, 'przelew', 'przelewy', 'przelewów')}`,
              })}
            </Text>
          </>
        )}

        {byCategory.length > 1 && (
          <>
            <SectionTitle>{tr('Na co poszło')}</SectionTitle>
            <Card>
              {byCategory.map(([key, sum]) => (
                <View key={key} style={{ paddingVertical: 4 }}>
                  <View style={s.row}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name={categoryIcon(key) as keyof typeof Ionicons.glyphMap} size={18} color={colors.muted} />
                      <Text style={s.text}>{categoryName(key)}</Text>
                    </View>
                    <Amount value={sum} currency={group.currency} style={{ fontWeight: '400' }} />
                  </View>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.surfaceAlt, marginTop: 4 }}>
                    <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.accent, width: `${Math.max(2, Math.round((sum / spent) * 100))}%` }} />
                  </View>
                </View>
              ))}
              <View style={[s.row, { paddingTop: 8 }]}>
                <Text style={s.muted}>{tr('Razem wydatki')}</Text>
                <Amount value={spent} currency={group.currency} />
              </View>
            </Card>
          </>
        )}

        <SectionTitle>{tr('Wydatki')}</SectionTitle>
        {expenses.length === 0 && <Text style={s.muted}>{tr('Brak wydatków. Dodaj pierwszy przyciskiem na dole.')}</Text>}
        {expenses.length > 0 && <Text style={[s.muted, { marginBottom: 8 }]}>{tr('Dotknij wydatku, żeby go zmienić, albo przytrzymaj, żeby usunąć.')}</Text>}
        {expenses.map((e, i) => (
          <Pressable
            key={e.id}
            onPress={() => e.kind === 'expense' && router.push({ pathname: '/expense-new', params: { groupId: group.id, expenseId: e.id } })}
            onLongPress={() => askDelete(e.id, e.kind === 'payment' ? tr('Spłata') : e.title)}
            delayLongPress={400}
          >
          <Card>
            <View style={[s.row, { gap: 12 }]}>
              <Ionicons
                name={(e.kind === 'payment' ? 'swap-horizontal-outline' : categoryIcon(e.category)) as keyof typeof Ionicons.glyphMap}
                size={22}
                color={e.kind === 'payment' ? colors.positive : colors.muted}
              />
              <View style={{ flex: 1 }}>
                <Text style={s.text}>{e.kind === 'payment' ? tr('Spłata: {from} → {to}', { from: name(e.paidBy), to: name(e.shares[0]?.memberId ?? '') }) : e.title}</Text>
                <Text style={s.muted}>
                  {e.date}
                  {e.kind === 'expense' ? ` · ${tr('płacił(a) {name}', { name: name(e.paidBy) })}` : ''}
                </Text>
                {e.note ? <Text style={[s.muted, { fontStyle: 'italic' }]}>{e.note}</Text> : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Amount value={e.amount} currency={e.currency} />
                {e.currency !== group.currency && (
                  <Text style={s.muted}>
                    ≈ {formatAmount(inGroup(i), group.currency, lang)}
                  </Text>
                )}
              </View>
            </View>
          </Card>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable style={s.fab} onPress={() => router.push({ pathname: '/expense-new', params: { groupId: group.id } })} accessibilityRole="button">
        <Ionicons name="add" size={22} color={colors.onAccent} />
        <Text style={s.fabText}>{tr('Wydatek')}</Text>
      </Pressable>
    </View>
  );
}
