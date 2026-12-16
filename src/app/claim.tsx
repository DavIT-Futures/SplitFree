import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

import { myUserId } from '@/cloud/cloud';
import { Button, Card, Field, s, SectionTitle } from '@/components/ui';
import { addMember, claimMember, getGroup, listMembers, type Group, type Member } from '@/db/database';
import { tr } from '@/i18n';

/** After joining a group: "which of these people are you?" (or add me as a new person). */
export default function ClaimScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [free, setFree] = useState<Member[]>([]);
  const [name, setName] = useState('');

  useEffect(() => {
    getGroup(groupId).then(setGroup);
    listMembers(groupId).then((m) => setFree(m.filter((x) => !x.userId)));
  }, [groupId]);

  const open = () => router.replace({ pathname: '/group/[id]', params: { id: groupId } });

  async function pick(memberId: string) {
    const uid = await myUserId();
    if (uid) await claimMember(memberId, uid);
    open();
  }

  async function addMe() {
    const uid = await myUserId();
    if (!name.trim() || !uid) return;
    await addMember(groupId, name, uid);
    open();
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{tr('Witaj w grupie {name}!', { name: group?.name ?? '' })}</Text>
      <Text style={[s.text, { marginTop: 8 }]}>{tr('Kim jesteś w tej grupie? Dzięki temu salda „należy ci się” i „jesteś winien” będą twoje.')}</Text>
      {free.length > 0 && <SectionTitle>{tr('To ja')}</SectionTitle>}
      {free.map((m) => (
        <Pressable key={m.id} onPress={() => pick(m.id)} accessibilityRole="button">
          <Card>
            <Text style={s.title}>{m.name}</Text>
          </Card>
        </Pressable>
      ))}
      <SectionTitle>{tr('Nie ma mnie na liście')}</SectionTitle>
      <Field label={tr('Twoje imię')} value={name} onChangeText={setName} />
      <Button title={tr('Dodaj mnie do grupy')} onPress={addMe} disabled={!name.trim()} />
      <Button title={tr('Pomiń')} kind="secondary" onPress={open} />
    </ScrollView>
  );
}
