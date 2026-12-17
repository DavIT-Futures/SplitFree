import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Amount, Button, Chip, Field, s, SectionTitle } from '@/components/ui';
import { addExpense, deleteExpense, getExpense, getGroup, listMembers, updateExpense, usedCurrencies, type Group, type Member } from '@/db/database';
import { today } from '@/dates';
import { CATEGORIES, categoryName, guessCategory, type CategoryKey } from '@/money/categories';
import { convert, formatRate, parseRate } from '@/money/currency';
import { COMMON_CURRENCIES, formatAmount, formatNumber, parseAmount } from '@/money/money';
import { findRate, type FoundRate } from '@/rates';
import { checkExact, checkPercent, equalPercents, inferSplit, parsePercent, splitEqual, splitPercent, splitWeighted, type Share } from '@/money/split';
import { lang, tr } from '@/i18n';
import { colors } from '@/theme';

type Mode = 'equal' | 'percent' | 'exact' | 'shares';

const yesterday = () => today(new Date(Date.now() - 86_400_000));
const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
/** Amount for an input field, without thousands separators: 123456 → "1234,56". */
const editText = (minor: number) => ((s) => (lang === 'pl' ? s.replace('.', ',') : s))((minor / 100).toFixed(2));
/** "2", "1,5" → 2, 1.5; empty → 0; null when malformed. */
const parseWeight = (v: string) => (v.trim() === '' ? 0 : /^\d{1,3}([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : null);

/** ISO time → local "14:05". */
const clock = (iso?: string) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '');

/** 3333 → "33,33" (hundredths of a percent, shown like money). */
const percentText = (p: number) => formatNumber(p, lang).replace(/[,.]00$/, '');

/** New expense, or editing one (expenseId). */
export default function NewExpenseScreen() {
  const { groupId, expenseId } = useLocalSearchParams<{ groupId: string; expenseId?: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('equal');
  const [between, setBetween] = useState<Set<string>>(new Set());
  const [percentInput, setPercentInput] = useState<Record<string, string>>({});
  const [exactInput, setExactInput] = useState<Record<string, string>>({});
  const [weightInput, setWeightInput] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today());
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const categoryTouched = useRef(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Currency of this expense and its rate to the group's currency.
  const [currency, setCurrency] = useState<string | null>(null);
  const [used, setUsed] = useState<string[]>([]);
  const [otherCode, setOtherCode] = useState('');
  const [rateText, setRateText] = useState('');
  /** The user typed their own rate: no automatic lookups until they ask. */
  const [rateManual, setRateManual] = useState(false);
  const [rateTick, setRateTick] = useState(0);
  /** Last lookup: for which currency, date and refresh, and what it found. */
  const [lookup, setLookup] = useState<{ key: string; found: FoundRate | null } | null>(null);

  useEffect(() => {
    Promise.all([getGroup(groupId), listMembers(groupId), expenseId ? getExpense(expenseId) : null, usedCurrencies(groupId)]).then(([g, m, e, u]) => {
      setGroup(g);
      setUsed(u);
      setCurrency(e?.currency ?? g?.currency ?? null);
      if (e && g && e.currency !== g.currency) {
        setRateText(formatRate(e.rate, lang));
        setRateManual(true);
      }
      setMembers(m);
      setPaidBy((m.find((x) => x.isMe) ?? m[0])?.id ?? null);
      setBetween(new Set(m.map((x) => x.id)));
      setPercentInput(Object.fromEntries(equalPercents(m.map((x) => x.id)).map((p) => [p.memberId, percentText(p.percent)])));
      setWeightInput(Object.fromEntries(m.map((x) => [x.id, '1'])));
      if (e) {
        setTitle(e.title);
        setAmountText(editText(e.amount));
        setPaidBy(e.paidBy);
        setDate(e.date);
        setCategory((e.category as CategoryKey) ?? null);
        categoryTouched.current = true;
        setNote(e.note ?? '');
        const how = inferSplit(e.amount, e.shares, m.map((x) => x.id));
        if (how.mode === 'equal') setBetween(new Set(how.between));
        else {
          setMode('exact');
          setExactInput(Object.fromEntries(e.shares.map((x) => [x.memberId, editText(x.amount)])));
        }
      }
    });
  }, [groupId, expenseId]);

  const foreign = !!group && !!currency && currency !== group.currency;

  // A new currency or date: look up the rate, unless the user typed their own.
  useEffect(() => {
    if (!group || !currency || currency === group.currency || rateManual || !validDate(date)) return;
    let live = true;
    const key = `${currency}|${date}|${rateTick}`;
    findRate(currency, group.currency, date).then((found) => {
      if (!live) return;
      setLookup({ key, found });
      if (found) setRateText(formatRate(found.rate, lang));
    });
    return () => {
      live = false;
    };
  }, [group, currency, date, rateManual, rateTick]);

  function pickCurrency(c: string) {
    if (c === currency) return;
    setCurrency(c);
    setRateManual(false);
    setRateText('');
  }

  function refreshRate() {
    setRateManual(false);
    setRateText('');
    setRateTick((t) => t + 1);
  }

  function onTitle(v: string) {
    setTitle(v);
    if (!categoryTouched.current) setCategory(guessCategory(v));
  }

  const amount = parseAmount(amountText);
  const rate = foreign ? parseRate(rateText) : 1_000_000;
  const rateInfo: FoundRate | 'loading' | 'none' | null =
    !foreign || rateManual || !validDate(date) ? null : lookup?.key !== `${currency}|${date}|${rateTick}` ? 'loading' : (lookup.found ?? 'none');

  // Percents and exact amounts: an empty field means 0, a malformed one is an error.
  const percents = members.map((m) => ({ memberId: m.id, percent: (percentInput[m.id] ?? '').trim() ? parsePercent(percentInput[m.id]) : 0 }));
  const exact = members.map((m) => ({ memberId: m.id, amount: (exactInput[m.id] ?? '').trim() ? parseAmount(exactInput[m.id]) : 0 }));
  const percentBad = percents.some((p) => p.percent === null);
  const exactBad = exact.some((x) => x.amount === null);
  const percentCheck = checkPercent(percents.map((p) => ({ memberId: p.memberId, percent: p.percent ?? 0 })));
  const exactShares: Share[] = exact.map((x) => ({ memberId: x.memberId, amount: x.amount ?? 0 }));
  const exactCheck = checkExact(amount ?? 0, exactShares);
  const weights = members.map((m) => ({ memberId: m.id, weight: parseWeight(weightInput[m.id] ?? '') }));
  const weightBad = weights.some((w) => w.weight === null);
  const weightSum = weights.reduce((a, w) => a + (w.weight ?? 0), 0);

  let shares: Share[] = [];
  if (amount) {
    if (mode === 'equal') shares = splitEqual(amount, members.filter((m) => between.has(m.id)).map((m) => m.id));
    else if (mode === 'percent' && !percentBad && percentCheck.ok) shares = splitPercent(amount, percents.map((p) => ({ memberId: p.memberId, percent: p.percent ?? 0 })));
    else if (mode === 'exact' && !exactBad && exactCheck.ok) shares = exactShares.filter((x) => x.amount !== 0);
    else if (mode === 'shares' && !weightBad && weightSum > 0) shares = splitWeighted(amount, weights.map((w) => ({ memberId: w.memberId, weight: w.weight ?? 0 })));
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
    if (mode === 'shares' && (weightBad || weightSum <= 0)) return setError(tr('Podaj udziały, np. 2 i 1.'));
    if (!shares.length) return setError(tr('Wybierz, między kogo podzielić.'));
    if (!validDate(date)) return setError(tr('Podaj datę jak 2026-12-31.'));
    if (!currency || !rate) return setError(tr('Podaj kurs, np. 4,2537.'));
    const fields = { title, amount, currency, rate, paidBy, date, category, note: note.trim() || null, shares };
    if (expenseId) await updateExpense(expenseId, fields);
    else await addExpense({ groupId, kind: 'expense', ...fields });
    router.back();
  }

  function remove() {
    if (!expenseId) return;
    Alert.alert(tr('Usunąć?'), title, [
      { text: tr('Anuluj'), style: 'cancel' },
      {
        text: tr('Usuń'),
        style: 'destructive',
        onPress: async () => {
          await deleteExpense(expenseId);
          router.back();
        },
      },
    ]);
  }

  if (!group || !currency) return <View style={s.screen} />;
  const cur = currency;
  const currencyChoices = [...new Set([group.currency, ...used, ...COMMON_CURRENCIES, ...(COMMON_CURRENCIES.includes(cur) || used.includes(cur) ? [] : [cur])])];
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?';
  const shareOf = (id: string) => shares.find((x) => x.memberId === id)?.amount;

  const inputRow = (m: Member, value: string, onChange: (v: string) => void, suffix: string, testID: string) => (
    <View key={m.id} style={[s.row, { paddingVertical: 4 }]}>
      <Text style={[s.text, { flex: 1 }]}>{m.name}</Text>
      {shareOf(m.id) !== undefined && mode === 'percent' && (
        <Amount value={shareOf(m.id)!} currency={cur} style={{ fontWeight: '400', marginRight: 12, color: colors.muted }} />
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
      <Stack.Screen
        options={{
          title: expenseId ? tr('Edytuj wydatek') : tr('Nowy wydatek'),
          headerRight: expenseId
            ? () => (
                <Pressable onPress={remove} hitSlop={12} accessibilityLabel={tr('Usuń')}>
                  <Ionicons name="trash-outline" size={22} color={colors.error} />
                </Pressable>
              )
            : undefined,
        }}
      />
      <Field label={tr('Za co')} value={title} onChangeText={onTitle} placeholder={tr('np. Zakupy, paliwo, nocleg')} autoFocus={!expenseId} testID="title" />
      <Field label={tr('Kwota ({currency})', { currency: cur })} value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0,00" testID="amount" />

      <Text style={[s.muted, { marginBottom: 8 }]}>{tr('Waluta')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, alignItems: 'center', paddingBottom: 8 }}>
        {currencyChoices.map((c) => (
          <Chip key={c} label={c} selected={c === cur} onPress={() => pickCurrency(c)} />
        ))}
        <TextInput
          value={otherCode}
          onChangeText={(v) => {
            const code = v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
            setOtherCode(code);
            if (code.length === 3) pickCurrency(code);
          }}
          placeholder={tr('Inna')}
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
          maxLength={3}
          testID="currency-other"
          style={[s.input, { width: 70, paddingVertical: 6, textAlign: 'center' }]}
        />
      </ScrollView>

      {foreign && (
        <View style={{ marginBottom: 8 }}>
          <View style={[s.row, { justifyContent: 'flex-start', gap: 8 }]}>
            <Text style={s.text}>{tr('Kurs: 1 {from} =', { from: cur })}</Text>
            <TextInput
              value={rateText}
              onChangeText={(v) => {
                setRateManual(true);
                setRateText(v);
              }}
              keyboardType="decimal-pad"
              placeholder="4,2537"
              placeholderTextColor={colors.muted}
              testID="rate"
              style={[s.input, { width: 110, textAlign: 'right', paddingVertical: 6, borderColor: rate ? colors.border : colors.error }]}
            />
            <Text style={s.text}>{group.currency}</Text>
            <Pressable onPress={refreshRate} hitSlop={10} accessibilityLabel={tr('Pobierz kurs')}>
              <Ionicons name="refresh-outline" size={22} color={colors.accent} />
            </Pressable>
          </View>
          <Text style={[s.muted, { marginTop: 4 }]}>
            {rateInfo === 'loading'
              ? tr('Pobieram kurs…')
              : rateInfo === 'none'
                ? tr('Brak internetu i zapisanego kursu. Wpisz kurs, np. z wyciągu z banku.')
                : rateInfo
                  ? rateInfo.source === 'live'
                    ? tr('Kurs bieżący z {time} (Coinbase, rynek). Możesz go zmienić, np. na kurs z wyciągu.', { time: clock(rateInfo.time) })
                    : rateInfo.source === 'online'
                      ? tr('Kurs z dnia {date} (Frankfurter, banki centralne). Możesz go zmienić, np. na kurs z wyciągu.', { date: rateInfo.date })
                    : tr('Bez internetu: ostatni zapisany kurs z dnia {date}.', { date: rateInfo.date })
                  : tr('Twój kurs. Strzałka obok pobiera kurs z dnia wydatku.')}
          </Text>
          {amount && rate ? (
            <Text style={[s.text, { marginTop: 4 }]} testID="converted">
              {tr('= {amount} w walucie grupy', { amount: formatAmount(convert(amount, rate), group.currency, lang) })}
            </Text>
          ) : null}
        </View>
      )}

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
        <Chip label={tr('W udziałach')} selected={mode === 'shares'} onPress={() => setMode('shares')} />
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
              <Amount value={sh.amount} currency={cur} style={{ fontWeight: '400' }} />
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
          {members.map((m, i) => inputRow(m, exactInput[m.id] ?? '', (v) => setExactInput({ ...exactInput, [m.id]: v }), cur, `exact-${i}`))}
          <Text style={[s.muted, { marginTop: 6, color: exactCheck.ok && !exactBad && amount ? colors.positive : colors.error }]}>
            {exactBad
              ? tr('Popraw kwoty, np. 12,50.')
              : !amount
                ? tr('Najpierw podaj kwotę wydatku.')
                : exactCheck.ok
                  ? tr('Razem {total} ✓', { total: formatAmount(amount, cur, lang) })
                  : exactCheck.difference > 0
                    ? tr('Zostało do rozdzielenia: {rest}', { rest: formatAmount(exactCheck.difference, cur, lang) })
                    : tr('O {rest} za dużo', { rest: formatAmount(-exactCheck.difference, cur, lang) })}
          </Text>
        </>
      )}

      {mode === 'shares' && (
        <>
          <Text style={[s.muted, { marginBottom: 8 }]}>{tr('Np. 2 noce i 1 noc: kto ma 2, płaci dwa razy więcej. 0 = nie płaci.')}</Text>
          {members.map((m, i) => (
            <View key={m.id} style={[s.row, { paddingVertical: 4 }]}>
              <Text style={[s.text, { flex: 1 }]}>{m.name}</Text>
              {shareOf(m.id) !== undefined && <Amount value={shareOf(m.id)!} currency={cur} style={{ fontWeight: '400', marginRight: 12, color: colors.muted }} />}
              <TextInput
                value={weightInput[m.id] ?? ''}
                onChangeText={(v) => setWeightInput({ ...weightInput, [m.id]: v })}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                testID={`weight-${i}`}
                style={[s.input, { width: 80, textAlign: 'right', paddingVertical: 6 }]}
              />
              <Text style={[s.muted, { width: 40, marginLeft: 6 }]}>×</Text>
            </View>
          ))}
          {weightBad && <Text style={[s.muted, { color: colors.error }]}>{tr('Udział to liczba, np. 1, 2 albo 1,5.')}</Text>}
        </>
      )}

      <SectionTitle>{tr('Kategoria')}</SectionTitle>
      <View style={s.chips}>
        {CATEGORIES.map((c) => (
          <Pressable
            key={c.key}
            onPress={() => {
              categoryTouched.current = true;
              setCategory(category === c.key ? null : c.key);
            }}
            style={[s.chip, { flexDirection: 'row', alignItems: 'center', gap: 6 }, category === c.key && s.chipSelected]}
            accessibilityState={{ selected: category === c.key }}
          >
            <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={16} color={category === c.key ? colors.onAccent : colors.muted} />
            <Text style={[s.chipText, category === c.key && { color: colors.onAccent }]}>{categoryName(c.key)}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>{tr('Data')}</SectionTitle>
      <View style={[s.chips, { alignItems: 'center' }]}>
        <Chip label={tr('Dziś')} selected={date === today()} onPress={() => setDate(today())} />
        <Chip label={tr('Wczoraj')} selected={date === yesterday()} onPress={() => setDate(yesterday())} />
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="2026-12-31"
          placeholderTextColor={colors.muted}
          maxLength={10}
          style={[s.input, { width: 130, paddingVertical: 6, marginBottom: 8, borderColor: validDate(date) ? colors.border : colors.error }]}
        />
      </View>

      <Field label={tr('Notatka (opcjonalnie)')} value={note} onChangeText={setNote} multiline placeholder={tr('np. numer paragonu, kto jeszcze nie oddał')} />

      {error && <Text style={[s.muted, { color: colors.error, marginTop: 8 }]}>{error}</Text>}
      <Button title={tr('Zapisz')} onPress={save} />
    </ScrollView>
  );
}
