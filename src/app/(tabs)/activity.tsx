import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { Amount, Card, s } from '@/components/ui';
import { recentActivity, type ActivityItem } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { tr } from '@/i18n';
import { categoryIcon } from '@/money/categories';
import { colors } from '@/theme';

/** Newest expenses and payments from all groups; tap one to open it. */
export default function ActivityScreen() {
  const version = useDataVersion();
  const [items, setItems] = useState<ActivityItem[] | null>(null);

  useEffect(() => {
    recentActivity()
      .then(setItems)
      .catch(() => setItems([]));
  }, [version]);

  function open(e: ActivityItem) {
    if (e.kind === 'expense') router.push({ pathname: '/expense-new', params: { groupId: e.groupId, expenseId: e.id } });
    else router.push({ pathname: '/group/[id]', params: { id: e.groupId } });
  }

  return (
    <FlatList
      style={s.screen}
      data={items ?? []}
      keyExtractor={(e) => e.id}
      contentContainerStyle={s.content}
      ListEmptyComponent={items ? <Text style={s.empty}>{tr('Nic się jeszcze nie wydarzyło.\nTu zobaczysz najnowsze wydatki i spłaty ze wszystkich grup.')}</Text> : undefined}
      renderItem={({ item: e }) => (
        <Pressable onPress={() => open(e)}>
          <Card>
            <View style={[s.row, { gap: 12 }]}>
              <Ionicons
                name={(e.kind === 'payment' ? 'swap-horizontal-outline' : categoryIcon(e.category)) as keyof typeof Ionicons.glyphMap}
                size={22}
                color={e.kind === 'payment' ? colors.positive : colors.muted}
              />
              <View style={{ flex: 1 }}>
                <Text style={s.text}>{e.kind === 'payment' ? tr('Spłata: {from} → {to}', { from: e.payerName, to: e.payeeName ?? '?' }) : e.title}</Text>
                <Text style={s.muted} numberOfLines={2}>
                  {e.groupName} · {e.date}
                  {e.kind === 'expense' ? ` · ${tr('płacił(a) {name}', { name: e.payerName })}` : ''}
                </Text>
              </View>
              <Amount value={e.amount} currency={e.currency} />
            </View>
          </Card>
        </Pressable>
      )}
    />
  );
}
