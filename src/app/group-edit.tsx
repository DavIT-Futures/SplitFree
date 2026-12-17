import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { useSession } from '@/cloud/cloud';
import { Button, Field, s } from '@/components/ui';
import { canRenameGroup, renameGroup, type Group } from '@/db/database';
import { useCurrentGroupId, useGroup } from '@/group/current';
import { GroupAvatar } from '@/group/ui';
import { tr } from '@/i18n';

/** Rename the current group (its founder only). */
export default function GroupEditScreen() {
  const group = useGroup(useCurrentGroupId());
  if (!group) return <ScrollView style={s.screen} />;
  return <Editor key={group.id} group={group} />;
}

function Editor({ group }: { group: Group }) {
  const { session } = useSession();
  const [name, setName] = useState(group.name);
  const allowed = canRenameGroup(group, session?.user.id ?? null);

  async function save() {
    await renameGroup(group.id, name);
    router.back();
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <GroupAvatar group={{ ...group, name: name || group.name }} size={64} />
      <Text style={[s.muted, { marginVertical: 12 }]}>
        {allowed
          ? group.cloud
            ? tr('Nowa nazwa pojawi się u wszystkich w grupie.')
            : tr('Grupa jest tylko w tym telefonie.')
          : tr('Nazwę grupy może zmienić tylko osoba, która ją założyła.')}
      </Text>
      <Field label={tr('Nazwa grupy')} value={name} onChangeText={setName} editable={allowed} maxLength={200} autoFocus={allowed} onSubmitEditing={save} returnKeyType="done" />
      {allowed && <Button title={tr('Zapisz')} onPress={save} disabled={!name.trim() || name.trim() === group.name} />}
    </ScrollView>
  );
}
