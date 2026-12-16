import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Amount, Card, s, SectionTitle } from '@/components/ui';
import { addPayment, groupOverview } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { today } from '@/dates';
import { plural, tr } from '@/i18n';
import { pairwiseDebts } from '@/money/balance';
import { colors } from '@/theme';

type Overview = Awaited<ReturnType<typeof groupOverview>>;

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const version = useDataVersion();
  const [data, setData] = useState<Overview | null>(null);

  useEffect(() => {
    groupOverview(id).then(setData);
  }, [id, version]);

  if (!data?.group) return <View style={s.screen} />;
  const { group, members, expenses, balances, transfers } = data;
  const before = pairwiseDebts(expenses).length;
  const name = (memberId: string) => members.find((m) => m.id === memberId)?.name ?? '?';

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: group.name }} />
      <ScrollView contentContainerStyle={s.content}>
        <SectionTitle>{tr('Saldo')}</SectionTitle>
        <Card>
          {members.map((m) => (
            <View key={m.id} style={[s.row, { paddingVertical: 4 }]}>
              <Text style={s.text}>{m.name}</Text>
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

        <SectionTitle>{tr('Wydatki')}</SectionTitle>
        {expenses.length === 0 && <Text style={s.muted}>{tr('Brak wydatków. Dodaj pierwszy przyciskiem na dole.')}</Text>}
        {expenses.map((e) => (
          <Card key={e.id}>
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.text}>{e.kind === 'payment' ? tr('Spłata: {from} → {to}', { from: name(e.paidBy), to: name(e.shares[0]?.memberId ?? '') }) : e.title}</Text>
                <Text style={s.muted}>
                  {e.date}
                  {e.kind === 'expense' ? ` · ${tr('płacił(a) {name}', { name: name(e.paidBy) })}` : ''}
                </Text>
              </View>
              <Amount value={e.amount} currency={e.currency} />
            </View>
          </Card>
        ))}
      </ScrollView>
      <Pressable style={s.fab} onPress={() => router.push({ pathname: '/expense-new', params: { groupId: group.id } })} accessibilityRole="button">
        <Ionicons name="add" size={22} color={colors.onAccent} />
        <Text style={s.fabText}>{tr('Wydatek')}</Text>
      </Pressable>
    </View>
  );
}
