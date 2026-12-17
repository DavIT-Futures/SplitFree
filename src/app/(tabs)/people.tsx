import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Card, Field, s, SectionTitle } from '@/components/ui';
import { addMember, listMembers, renameMember, type Member } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { useCurrentGroupId, useGroup } from '@/group/current';
import { NoGroup, useShareGroup } from '@/group/ui';
import { tr } from '@/i18n';
import { colors } from '@/theme';

/** People in the current group: rename anyone, add someone new, invite friends. */
export default function PeopleScreen() {
  const groupId = useCurrentGroupId();
  const group = useGroup(groupId);
  const { share, sharing } = useShareGroup(group);
  const version = useDataVersion();
  const [members, setMembers] = useState<Member[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');

  useEffect(() => {
    if (!groupId) return;
    listMembers(groupId).then((m) => {
      setMembers(m);
      setNames(Object.fromEntries(m.map((x) => [x.id, x.name])));
    });
  }, [groupId, version]);

  async function add() {
    if (!newName.trim() || !groupId) return;
    await addMember(groupId, newName);
    setNewName('');
  }

  if (groupId === null) return <NoGroup />;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={[s.muted, { marginBottom: 8 }]}>{tr('Dotknij imienia, żeby je zmienić. Zmiana zapisuje się po wyjściu z pola.')}</Text>
      <Card>
        {members.map((m) => (
          <View key={m.id} style={[s.row, { paddingVertical: 4, gap: 8 }]}>
            <TextInput
              value={names[m.id] ?? ''}
              onChangeText={(v) => setNames({ ...names, [m.id]: v })}
              onEndEditing={() => names[m.id]?.trim() && names[m.id].trim() !== m.name && renameMember(m.id, names[m.id])}
              style={[s.text, { flex: 1, paddingVertical: 6 }]}
              placeholderTextColor={colors.muted}
            />
            <Text style={s.muted}>{m.isMe ? tr('ty') : m.userId ? tr('ma konto') : ''}</Text>
          </View>
        ))}
      </Card>
      <SectionTitle>{tr('Dodaj osobę')}</SectionTitle>
      <Field label={tr('Imię')} value={newName} onChangeText={setNewName} onSubmitEditing={add} returnKeyType="done" />
      <Button title={tr('Dodaj')} onPress={add} disabled={!newName.trim()} />
      {group && (
        <>
          <SectionTitle>{group.cloud ? tr('Zaproś znajomych') : tr('Wspólna grupa')}</SectionTitle>
          <Text style={[s.muted, { marginBottom: 8 }]}>
            {group.cloud
              ? tr('Wyślij link albo kod {code}. Każdy dopisuje wydatki u siebie, a salda zgadzają się na wszystkich telefonach.', { code: group.inviteCode ?? '' })
              : tr('Udostępnij grupę w chmurze, a znajomi dołączą linkiem lub kodem i będą dopisywać wydatki u siebie.')}
          </Text>
          <Button title={group.cloud ? tr('Wyślij zaproszenie') : tr('Udostępnij grupę')} kind="secondary" onPress={share} disabled={sharing} />
        </>
      )}
    </ScrollView>
  );
}
