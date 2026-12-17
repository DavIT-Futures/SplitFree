import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { myUserId, supabaseRemote, useSession } from '@/cloud/cloud';
import { inviteLink, shareGroup } from '@/cloud/sync';
import { Amount, Button, Card, s } from '@/components/ui';
import { canRenameGroup, listGroups, listMembers, type Group, type GroupSummary } from '@/db/database';
import { useDataVersion } from '@/db/store';
import { plural, tr } from '@/i18n';
import { colors } from '@/theme';

import { openGroup, useCurrentGroupId, useGroup } from './current';

const AVATAR_COLORS = ['#3DDC97', '#4EA8DE', '#F4A259', '#E5989B', '#B392F0', '#F7D154', '#5FD3C6'];

/** A coloured tile with the group's initials; the colour is fixed per group. */
export function GroupAvatar({ group, size = 46 }: { group: Group | null; size?: number }) {
  const name = group?.name.trim() ?? '';
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => [...w][0]!.toUpperCase())
      .join('') || '?';
  let h = 0;
  for (const ch of group?.id ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const bg = group ? AVATAR_COLORS[h % AVATAR_COLORS.length] : colors.surfaceAlt;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      {group ? (
        <Text style={{ color: '#0F1B17', fontSize: size * 0.4, fontWeight: '800' }}>{initials}</Text>
      ) : (
        <Ionicons name="albums-outline" size={size * 0.5} color={colors.muted} />
      )}
    </View>
  );
}

/**
 * Header of the group tabs: the group's tile, its name in big letters and a
 * line about it. Tap the name to switch groups; the pencil (founder only)
 * renames the group; the cloud/person button shares it or invites friends.
 */
export function GroupHeader() {
  const insets = useSafeAreaInsets();
  const id = useCurrentGroupId();
  const group = useGroup(id);
  const version = useDataVersion();
  const { session } = useSession();
  const [people, setPeople] = useState(0);
  useEffect(() => {
    if (!id) return;
    let live = true;
    listMembers(id).then((m) => live && setPeople(m.length));
    return () => {
      live = false;
    };
  }, [id, version]);

  const details = group
    ? [`${people} ${plural(people, 'osoba', 'osoby', 'osób')}`, group.currency, group.cloud ? tr('wspólna') : tr('tylko w telefonie')].join(' · ')
    : tr('Dotknij, żeby wybrać albo założyć grupę');
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <Pressable
        onPress={() => router.push('/groups')}
        style={({ pressed }) => [styles.headerMain, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={tr('Zmień grupę')}
        accessibilityHint={group?.name}
      >
        <GroupAvatar group={group} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={styles.headerName} numberOfLines={2}>
              {id ? (group?.name ?? ' ') : tr('Wybierz grupę')}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.accent} />
          </View>
          <Text style={s.muted} numberOfLines={1}>
            {details}
          </Text>
        </View>
      </Pressable>
      {group && canRenameGroup(group, session?.user.id ?? null) && (
        <Pressable onPress={() => router.push('/group-edit')} hitSlop={10} style={styles.headerButton} accessibilityLabel={tr('Zmień nazwę grupy')}>
          <Ionicons name="pencil" size={20} color={colors.accent} />
        </Pressable>
      )}
      {group && <ShareGroupButton group={group} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerName: { color: colors.text, fontSize: 20, fontWeight: '800', flexShrink: 1, lineHeight: 24 },
  headerButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
});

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
    <Pressable onPress={share} disabled={sharing} hitSlop={10} style={[styles.headerButton, { marginLeft: 6 }]} accessibilityLabel={group.cloud ? tr('Zaproś znajomych') : tr('Udostępnij grupę')}>
      <Ionicons name={group.cloud ? 'person-add-outline' : 'cloud-upload-outline'} size={20} color={colors.accent} />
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
            <View style={[s.row, { gap: 12 }]}>
              <GroupAvatar group={item} size={40} />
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

