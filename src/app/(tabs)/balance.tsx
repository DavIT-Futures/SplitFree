import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Amount, Card, s, SectionTitle } from '@/components/ui';
import { addPayment } from '@/db/database';
import { today } from '@/dates';
import { useCurrentGroup } from '@/group/current';
import { NoGroup, useShareGroup } from '@/group/ui';
import { plural, tr } from '@/i18n';
import { pairwiseDebts } from '@/money/balance';
import { categoryIcon, categoryName } from '@/money/categories';
import { colors } from '@/theme';

/** Balances of the current group, how to settle up, and where the money went. */
export default function BalanceScreen() {
  const { id, data } = useCurrentGroup();
  const { share } = useShareGroup(data?.group);
  if (id === null) return <NoGroup />;
  if (!data?.group) return <View style={s.screen} />;
  const { group, members, expenses, converted, balances, transfers } = data;
  const inGroup = (i: number) => converted[i].amount;
  const name = (memberId: string) => members.find((m) => m.id === memberId)?.name ?? '?';
  const before = pairwiseDebts(converted).length;
  const spent = expenses.reduce((a, e, i) => a + (e.kind === 'expense' ? inGroup(i) : 0), 0);
  const sums = new Map<string, number>();
  expenses.forEach((e, i) => {
    if (e.kind === 'expense') sums.set(e.category ?? 'other', (sums.get(e.category ?? 'other') ?? 0) + inGroup(i));
  });
  const byCategory = [...sums].sort((a, b) => b[1] - a[1]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {group.cloud && group.inviteCode && (
        <Pressable onPress={share}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="cloud-done-outline" size={22} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={s.text}>{tr('Wspólna grupa · kod {code}', { code: group.inviteCode })}</Text>
              <Text style={s.muted}>{tr('Dotknij, żeby wysłać zaproszenie')}</Text>
            </View>
          </Card>
        </Pressable>
      )}
      <SectionTitle>{tr('Saldo')}</SectionTitle>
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
    </ScrollView>
  );
}
