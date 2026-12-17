import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { Amount, Card, s } from '@/components/ui';
import { listGroups, type GroupSummary } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { plural, tr } from '@/i18n';
import { colors } from '@/theme';

export default function GroupsScreen() {
  const version = useDataVersion();
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);

  useEffect(() => {
    listGroups()
      .then(setGroups)
      .catch(() => setGroups([]));
  }, [version]);

  return (
    <View style={s.screen}>
      <FlatList
        data={groups ?? []}
        keyExtractor={(g) => g.id}
        contentContainerStyle={s.content}
        ListEmptyComponent={groups ? <Text style={s.empty}>{tr('Nie masz jeszcze grup.\nZałóż pierwszą, np. na wyjazd albo wspólne mieszkanie.')}</Text> : undefined}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push({ pathname: '/group/[id]', params: { id: item.id } })}>
            <Card>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{item.name}</Text>
                  <Text style={s.muted}>
                    {item.members} {plural(item.members, 'osoba', 'osoby', 'osób')} · {item.expenses} {plural(item.expenses, 'wydatek', 'wydatki', 'wydatków')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.muted}>{item.myBalance > 0 ? tr('należy ci się') : item.myBalance < 0 ? tr('jesteś winien') : tr('rozliczone')}</Text>
                  {item.myBalance !== 0 && <Amount value={Math.abs(item.myBalance)} currency={item.currency} />}
                </View>
              </View>
            </Card>
          </Pressable>
        )}
      />
      <Pressable style={s.fab} onPress={() => router.push('/group-new')} accessibilityRole="button">
        <Ionicons name="add" size={22} color={colors.onAccent} />
        <Text style={s.fabText}>{tr('Nowa grupa')}</Text>
      </Pressable>
    </View>
  );
}
