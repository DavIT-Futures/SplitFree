import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useSession } from '@/cloud/cloud';

import { Card, Chip, s, SectionTitle } from '@/components/ui';
import { lang, saveLang, tr, type Lang } from '@/i18n';
import { colors, saveThemeMode, themeMode, type ThemeMode } from '@/theme';
import { APP_VERSION, RELEASES } from '@/version';

function reload() {
  Updates.reloadAsync().catch(() => {});
}

export default function MoreScreen() {
  const latest = RELEASES[0];
  const { session } = useSession();
  const themes: { mode: ThemeMode; label: string }[] = [
    { mode: 'system', label: tr('Jak w telefonie') },
    { mode: 'light', label: tr('Jasny') },
    { mode: 'dark', label: tr('Ciemny') },
  ];
  const langs: { value: Lang; label: string }[] = [
    { value: 'pl', label: 'Polski' },
    { value: 'en', label: 'English' },
  ];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <SectionTitle>{tr('Konto')}</SectionTitle>
      <Pressable onPress={() => router.push('/account')} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name={session ? 'cloud-done-outline' : 'cloud-outline'} size={24} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={s.text}>{tr('Konto i synchronizacja')}</Text>
            <Text style={s.muted}>{session ? session.user.email : tr('Zaloguj się, żeby dzielić grupy ze znajomymi')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Card>
      </Pressable>

      <SectionTitle>{tr('Grupy')}</SectionTitle>
      <Pressable onPress={() => router.push('/groups')} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="albums-outline" size={24} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={s.text}>{tr('Twoje grupy')}</Text>
            <Text style={s.muted}>{tr('Zmień grupę, załóż nową albo dołącz kodem')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Card>
      </Pressable>

      <SectionTitle>{tr('Język')}</SectionTitle>
      <View style={s.chips}>
        {langs.map((l) => (
          <Chip key={l.value} label={l.label} selected={lang === l.value} onPress={() => (saveLang(l.value), reload())} />
        ))}
      </View>

      <SectionTitle>{tr('Motyw')}</SectionTitle>
      <View style={s.chips}>
        {themes.map((t) => (
          <Chip key={t.mode} label={t.label} selected={themeMode === t.mode} onPress={() => (saveThemeMode(t.mode), reload())} />
        ))}
      </View>

      <SectionTitle>{tr('O aplikacji')}</SectionTitle>
      <Card>
        <Text style={s.title}>SplitFree {APP_VERSION}</Text>
        <Text style={s.muted}>{tr('Darmowy podział wydatków ze znajomymi. Bez reklam i bez limitów.')}</Text>
        {latest && (
          <Text style={[s.muted, { marginTop: 8 }]}>
            {tr('Co nowego')}: {lang === 'en' ? (latest.title_en ?? latest.title) : latest.title}
          </Text>
        )}
        <Text style={[s.muted, { marginTop: 8 }]}>{Updates.updateId ? `${tr('Aktualizacja')} ${Updates.updateId.slice(0, 8)}` : tr('Wersja z APK')}</Text>
      </Card>
    </ScrollView>
  );
}
