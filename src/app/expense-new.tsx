import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Amount, Button, Chip, Field, s, SectionTitle } from '@/components/ui';
import { addExpense, getGroup, listMembers, type Group, type Member } from '@/db/database';
import { today } from '@/dates';
import { parseAmount } from '@/money/money';
import { splitEqual } from '@/money/split';
import { tr } from '@/i18n';
import { colors } from '@/theme';

export default function NewExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [between, setBetween] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getGroup(groupId), listMembers(groupId)]).then(([g, m]) => {
      setGroup(g);
      setMembers(m);
      setPaidBy((m.find((x) => x.isMe) ?? m[0])?.id ?? null);
      setBetween(new Set(m.map((x) => x.id)));
    });
  }, [groupId]);

  const amount = parseAmount(amountText);
  const shares = amount ? splitEqual(amount, members.filter((m) => between.has(m.id)).map((m) => m.id)) : [];

  function toggle(id: string) {
    const next = new Set(between);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setBetween(next);
  }

  async function save() {
    if (!title.trim()) return setError(tr('Podaj, za co był wydatek.'));
    if (!amount) return setError(tr('Podaj kwotę, np. 120,50.'));
    if (!paidBy) return setError(tr('Wybierz, kto płacił.'));
    if (!shares.length) return setError(tr('Wybierz, między kogo podzielić.'));
    await addExpense({ groupId, kind: 'expense', title, amount, paidBy, date: today(), category: null, note: null, shares });
    router.back();
  }

  if (!group) return <View style={s.screen} />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label={tr('Za co')} value={title} onChangeText={setTitle} placeholder={tr('np. Zakupy, paliwo, nocleg')} autoFocus />
      <Field label={tr('Kwota ({currency})', { currency: group.currency })} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0,00" />

      <SectionTitle>{tr('Kto płacił')}</SectionTitle>
      <View style={s.chips}>
        {members.map((m) => (
          <Chip key={m.id} label={m.name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
        ))}
      </View>

      <SectionTitle>{tr('Podziel po równo między')}</SectionTitle>
      <View style={s.chips}>
        {members.map((m) => (
          <Chip key={m.id} label={m.name} selected={between.has(m.id)} onPress={() => toggle(m.id)} />
        ))}
      </View>
      {shares.map((sh) => (
        <View key={sh.memberId} style={[s.row, { paddingVertical: 2 }]}>
          <Text style={s.muted}>{members.find((m) => m.id === sh.memberId)?.name}</Text>
          <Amount value={sh.amount} currency={group.currency} style={{ fontWeight: '400' }} />
        </View>
      ))}

      {error && <Text style={[s.muted, { color: colors.error, marginTop: 8 }]}>{error}</Text>}
      <Button title={tr('Zapisz')} onPress={save} />
    </ScrollView>
  );
}
