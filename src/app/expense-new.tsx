import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { Amount, Button, Chip, Field, s, SectionTitle } from '@/components/ui';
import { addExpense, getGroup, listMembers, type Group, type Member } from '@/db/database';
import { today } from '@/dates';
import { formatAmount, formatNumber, parseAmount } from '@/money/money';
import { checkExact, checkPercent, equalPercents, parsePercent, splitEqual, splitPercent, type Share } from '@/money/split';
import { lang, tr } from '@/i18n';
import { colors } from '@/theme';

type Mode = 'equal' | 'percent' | 'exact';

/** 3333 → "33,33" (hundredths of a percent, shown like money). */
const percentText = (p: number) => formatNumber(p, lang).replace(/[,.]00$/, '');

export default function NewExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('equal');
  const [between, setBetween] = useState<Set<string>>(new Set());
  const [percentInput, setPercentInput] = useState<Record<string, string>>({});
  const [exactInput, setExactInput] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getGroup(groupId), listMembers(groupId)]).then(([g, m]) => {
      setGroup(g);
      setMembers(m);
      setPaidBy((m.find((x) => x.isMe) ?? m[0])?.id ?? null);
      setBetween(new Set(m.map((x) => x.id)));
      setPercentInput(Object.fromEntries(equalPercents(m.map((x) => x.id)).map((p) => [p.memberId, percentText(p.percent)])));
    });
  }, [groupId]);

  const amount = parseAmount(amountText);

  // Percents and exact amounts: an empty field means 0, a malformed one is an error.
  const percents = members.map((m) => ({ memberId: m.id, percent: (percentInput[m.id] ?? '').trim() ? parsePercent(percentInput[m.id]) : 0 }));
  const exact = members.map((m) => ({ memberId: m.id, amount: (exactInput[m.id] ?? '').trim() ? parseAmount(exactInput[m.id]) : 0 }));
  const percentBad = percents.some((p) => p.percent === null);
  const exactBad = exact.some((x) => x.amount === null);
  const percentCheck = checkPercent(percents.map((p) => ({ memberId: p.memberId, percent: p.percent ?? 0 })));
  const exactShares: Share[] = exact.map((x) => ({ memberId: x.memberId, amount: x.amount ?? 0 }));
  const exactCheck = checkExact(amount ?? 0, exactShares);

  let shares: Share[] = [];
  if (amount) {
    if (mode === 'equal') shares = splitEqual(amount, members.filter((m) => between.has(m.id)).map((m) => m.id));
    else if (mode === 'percent' && !percentBad && percentCheck.ok) shares = splitPercent(amount, percents.map((p) => ({ memberId: p.memberId, percent: p.percent ?? 0 })));
    else if (mode === 'exact' && !exactBad && exactCheck.ok) shares = exactShares.filter((x) => x.amount !== 0);
  }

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
    if (mode === 'percent' && (percentBad || !percentCheck.ok)) return setError(tr('Procenty muszą dawać razem 100%.'));
    if (mode === 'exact' && (exactBad || !exactCheck.ok)) return setError(tr('Kwoty muszą dawać razem całą sumę wydatku.'));
    if (!shares.length) return setError(tr('Wybierz, między kogo podzielić.'));
    await addExpense({ groupId, kind: 'expense', title, amount, paidBy, date: today(), category: null, note: null, shares });
    router.back();
  }

  if (!group) return <View style={s.screen} />;
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?';
  const shareOf = (id: string) => shares.find((x) => x.memberId === id)?.amount;

  const inputRow = (m: Member, value: string, onChange: (v: string) => void, suffix: string, testID: string) => (
    <View key={m.id} style={[s.row, { paddingVertical: 4 }]}>
      <Text style={[s.text, { flex: 1 }]}>{m.name}</Text>
      {shareOf(m.id) !== undefined && mode === 'percent' && (
        <Amount value={shareOf(m.id)!} currency={group.currency} style={{ fontWeight: '400', marginRight: 12, color: colors.muted }} />
      )}
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        testID={testID}
        style={[s.input, { width: 110, textAlign: 'right', paddingVertical: 6 }]}
      />
      <Text style={[s.muted, { width: 40, marginLeft: 6 }]}>{suffix}</Text>
    </View>
  );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label={tr('Za co')} value={title} onChangeText={setTitle} placeholder={tr('np. Zakupy, paliwo, nocleg')} autoFocus testID="title" />
      <Field label={tr('Kwota ({currency})', { currency: group.currency })} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0,00" testID="amount" />

      <SectionTitle>{tr('Kto płacił')}</SectionTitle>
      <View style={s.chips}>
        {members.map((m) => (
          <Chip key={m.id} label={m.name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
        ))}
      </View>

      <SectionTitle>{tr('Jak podzielić')}</SectionTitle>
      <View style={s.chips}>
        <Chip label={tr('Po równo')} selected={mode === 'equal'} onPress={() => setMode('equal')} />
        <Chip label={tr('Procentowo')} selected={mode === 'percent'} onPress={() => setMode('percent')} />
        <Chip label={tr('Dowolne kwoty')} selected={mode === 'exact'} onPress={() => setMode('exact')} />
      </View>

      {mode === 'equal' && (
        <>
          <Text style={[s.muted, { marginBottom: 8 }]}>{tr('Między kogo')}</Text>
          <View style={s.chips}>
            {members.map((m) => (
              <Chip key={m.id} label={m.name} selected={between.has(m.id)} onPress={() => toggle(m.id)} />
            ))}
          </View>
          {shares.map((sh) => (
            <View key={sh.memberId} style={[s.row, { paddingVertical: 2 }]}>
              <Text style={s.muted}>{name(sh.memberId)}</Text>
              <Amount value={sh.amount} currency={group.currency} style={{ fontWeight: '400' }} />
            </View>
          ))}
        </>
      )}

      {mode === 'percent' && (
        <>
          {members.map((m, i) => inputRow(m, percentInput[m.id] ?? '', (v) => setPercentInput({ ...percentInput, [m.id]: v }), '%', `percent-${i}`))}
          <Text style={[s.muted, { marginTop: 6, color: percentCheck.ok && !percentBad ? colors.positive : colors.error }]}>
            {percentBad
              ? tr('Popraw procenty, np. 33,33.')
              : percentCheck.ok
                ? tr('Razem 100% ✓')
                : percentCheck.difference > 0
                  ? tr('Brakuje {p}%', { p: percentText(percentCheck.difference) })
                  : tr('O {p}% za dużo', { p: percentText(-percentCheck.difference) })}
          </Text>
        </>
      )}

      {mode === 'exact' && (
        <>
          {members.map((m, i) => inputRow(m, exactInput[m.id] ?? '', (v) => setExactInput({ ...exactInput, [m.id]: v }), group.currency, `exact-${i}`))}
          <Text style={[s.muted, { marginTop: 6, color: exactCheck.ok && !exactBad && amount ? colors.positive : colors.error }]}>
            {exactBad
              ? tr('Popraw kwoty, np. 12,50.')
              : !amount
                ? tr('Najpierw podaj kwotę wydatku.')
                : exactCheck.ok
                  ? tr('Razem {total} ✓', { total: formatAmount(amount, group.currency, lang) })
                  : exactCheck.difference > 0
                    ? tr('Zostało do rozdzielenia: {rest}', { rest: formatAmount(exactCheck.difference, group.currency, lang) })
                    : tr('O {rest} za dużo', { rest: formatAmount(-exactCheck.difference, group.currency, lang) })}
          </Text>
        </>
      )}

      {error && <Text style={[s.muted, { color: colors.error, marginTop: 8 }]}>{error}</Text>}
      <Button title={tr('Zapisz')} onPress={save} />
    </ScrollView>
  );
}
