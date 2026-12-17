import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Amount, Card, s, SectionTitle } from '@/components/ui';
import { deleteExpense } from '@/db/database';
import { useCurrentGroup } from '@/group/current';
import { GroupPicker } from '@/group/ui';
import { lang, tr } from '@/i18n';
import { categoryIcon } from '@/money/categories';
import { formatAmount } from '@/money/money';
import { colors } from '@/theme';

/** Expenses of the current group; with no group picked yet, the list of groups to pick from. */
export default function ExpensesScreen() {
  const { id, data } = useCurrentGroup();
  if (id === null) return <GroupPicker />;
  if (!data?.group) return <View style={s.screen} />;
  const { group, members, expenses, converted, balances } = data;
  const inGroup = (i: number) => converted[i].amount;
  const name = (memberId: string) => members.find((m) => m.id === memberId)?.name ?? '?';
  const me = members.find((m) => m.isMe);
  const mine = me ? (balances.get(me.id) ?? 0) : 0;
  const spent = expenses.reduce((a, e, i) => a + (e.kind === 'expense' ? inGroup(i) : 0), 0);

  const askDelete = (expenseId: string, title: string) =>
    Alert.alert(tr('Usunąć?'), title, [
      { text: tr('Anuluj'), style: 'cancel' },
      { text: tr('Usuń'), style: 'destructive', onPress: () => deleteExpense(expenseId) },
    ]);

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.content}>
        <Pressable onPress={() => router.navigate('/balance')} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={s.muted}>{mine > 0 ? tr('należy ci się') : mine < 0 ? tr('jesteś winien') : tr('rozliczone')}</Text>
              <Amount value={Math.abs(mine)} currency={group.currency} style={{ fontSize: 22 }} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.muted}>{tr('Razem wydatki')}</Text>
              <Amount value={spent} currency={group.currency} style={{ fontWeight: '400' }} />
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>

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
                  {e.currency !== group.currency && <Text style={s.muted}>≈ {formatAmount(inGroup(i), group.currency, lang)}</Text>}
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
