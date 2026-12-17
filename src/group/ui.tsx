import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, Share, Text, View } from 'react-native';

import { myUserId, supabaseRemote } from '@/cloud/cloud';
import { inviteLink, shareGroup } from '@/cloud/sync';
import { Amount, Button, Card, s } from '@/components/ui';
import { listGroups, type Group, type GroupSummary } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { plural, tr } from '@/i18n';
import { colors } from '@/theme';

import { openGroup, useCurrentGroupId, useGroup } from './current';

/** The current group's name, big, in the header of every group tab; tap to switch groups. */
export function GroupHeaderTitle() {
  const id = useCurrentGroupId();
  const group = useGroup(id);
  const title = id ? (group?.name ?? '') : tr('Wybierz grupę');
  return (
    <Pressable
      onPress={() => router.push('/groups')}
      hitSlop={8}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 260 }, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={tr('Zmień grupę')}
      accessibilityHint={title}
    >
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }} numberOfLines={1}>
        {title}
      </Text>
      <Ionicons name="chevron-down" size={20} color={colors.accent} />
    </Pressable>
  );
}

/** Share the group in the cloud (first time) or send the invite again. */
export function useShareGroup(group: Group | null | undefined) {
  const [sharing, setSharing] = useState(false);
  const invite = (g: Group, code: string) =>
    Share.share({ message: tr('Dołącz do grupy „{name}” w SplitFree: {link} (kod: {code})', { name: g.name, link: inviteLink(code), code }) }).catch(() => {});

  async function share() {
    if (!group) return;
    if (group.cloud && group.inviteCode) return invite(group, group.inviteCode);
    if (!(await myUserId())) {
      Alert.alert(tr('Wspólna grupa'), tr('Zaloguj się, żeby udostępnić grupę znajomym.'), [
        { text: tr('Anuluj'), style: 'cancel' },
        { text: tr('Zaloguj się'), onPress: () => router.push('/account') },
      ]);
      return;
    }
    Alert.alert(tr('Udostępnić grupę?'), tr('Grupa trafi do chmury. Zobaczą ją tylko osoby, którym wyślesz kod lub link.'), [
      { text: tr('Anuluj'), style: 'cancel' },
      {
        text: tr('Udostępnij'),
        onPress: async () => {
          setSharing(true);
          try {
            const code = await shareGroup(supabaseRemote, group.id);
            if (code) invite(group, code);
          } catch (e) {
            Alert.alert(tr('Nie udało się udostępnić'), (e as Error).message);
          } finally {
            setSharing(false);
          }
        },
      },
    ]);
  }
  return { share, sharing };
}

/** Header button: share the group or invite friends to it. */
export function ShareGroupButton({ group }: { group: Group }) {
  const { share, sharing } = useShareGroup(group);
  return (
    <Pressable onPress={share} disabled={sharing} hitSlop={12} style={{ marginRight: 16 }} accessibilityLabel={group.cloud ? tr('Zaproś znajomych') : tr('Udostępnij grupę')}>
      <Ionicons name={group.cloud ? 'person-add-outline' : 'cloud-upload-outline'} size={24} color={colors.accent} />
    </Pressable>
  );
}

/** All groups to pick from, plus new group and join by code. */
export function GroupPicker() {
  const current = useCurrentGroupId();
  const version = useDataVersion();
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  useEffect(() => {
    listGroups()
      .then(setGroups)
      .catch(() => setGroups([]));
  }, [version]);

  return (
    <FlatList
      style={s.screen}
      data={groups ?? []}
      keyExtractor={(g) => g.id}
      contentContainerStyle={s.content}
      ListHeaderComponent={groups && groups.length > 0 ? <Text style={[s.muted, { marginBottom: 8 }]}>{tr('Wybierz grupę. Cała aplikacja pokazuje potem jej wydatki, saldo i osoby.')}</Text> : undefined}
      ListEmptyComponent={groups ? <Text style={s.empty}>{tr('Nie masz jeszcze grup.\nZałóż pierwszą, np. na wyjazd albo wspólne mieszkanie.')}</Text> : undefined}
      ListFooterComponent={
        <View style={{ marginTop: 8 }}>
          <Button title={tr('Nowa grupa')} onPress={() => router.push('/group-new')} />
          <Button title={tr('Dołącz do grupy kodem')} kind="secondary" onPress={() => router.push('/join')} />
        </View>
      }
      renderItem={({ item }) => (
        <Pressable onPress={() => openGroup(item.id)} accessibilityRole="button">
          <Card style={item.id === current ? { borderColor: colors.accent } : undefined}>
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={s.title}>{item.name}</Text>
                  {item.cloud && <Ionicons name="cloud-done-outline" size={16} color={colors.accent} />}
                </View>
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
  );
}

/** Shown in a group tab when no group is picked yet. */
export function NoGroup() {
  return (
    <View style={[s.screen, s.content]}>
      <Text style={s.empty}>{tr('Najpierw wybierz grupę.')}</Text>
      <Button title={tr('Wybierz grupę')} onPress={() => router.push('/groups')} />
    </View>
  );
}

/** ShareGroupButton for the current group (header of the group tabs). */
export function CurrentGroupShareButton() {
  const id = useCurrentGroupId();
  const group = useGroup(id);
  return group ? <ShareGroupButton group={group} /> : null;
}
