import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button, Chip, Field, s, SectionTitle } from '@/components/ui';
import { createGroup } from '@/db/database';
import { COMMON_CURRENCIES } from '@/money/money';
import { lang, tr } from '@/i18n';
import { colors } from '@/theme';

export default function NewGroupScreen() {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(lang === 'pl' ? 'PLN' : 'EUR');
  const [me, setMe] = useState(tr('Ja'));
  const [others, setOthers] = useState('');
  const [error, setError] = useState<string | null>(null);

  const people = others
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter(Boolean);

  async function save() {
    if (!name.trim()) return setError(tr('Podaj nazwę grupy.'));
    if (!people.length) return setError(tr('Dodaj co najmniej jedną osobę oprócz siebie.'));
    const id = await createGroup({ name, currency, me: me.trim() || tr('Ja'), others: people });
    router.replace({ pathname: '/group/[id]', params: { id } });
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label={tr('Nazwa')} value={name} onChangeText={setName} placeholder={tr('np. Chorwacja 2027')} autoFocus />
      <Field label={tr('Ty (jak cię widzą inni)')} value={me} onChangeText={setMe} />
      <Field label={tr('Inne osoby (oddzielone przecinkami)')} value={others} onChangeText={setOthers} placeholder={tr('Ania, Bartek, Kasia')} multiline />
      <SectionTitle>{tr('Waluta')}</SectionTitle>
      <View style={s.chips}>
        {COMMON_CURRENCIES.map((c) => (
          <Chip key={c} label={c} selected={c === currency} onPress={() => setCurrency(c)} />
        ))}
      </View>
      {error && <Text style={[s.muted, { color: colors.error, marginTop: 8 }]}>{error}</Text>}
      <Button title={tr('Utwórz grupę')} onPress={save} />
    </ScrollView>
  );
}
