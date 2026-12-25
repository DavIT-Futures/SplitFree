import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lang, tr } from '@/i18n';
import { colors, space } from '@/theme';
import { APK_URL, APP_VERSION } from '@/version';
import { apkBuildFromTag, isNewer, offersApk } from '@/updates';

const REPO = 'DavIT-Futures/SplitFree';
const CHANGELOG_URL = `https://raw.githubusercontent.com/${REPO}/main/src/data/changelog.json`;
const RELEASE_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
/**
 * While the app is open: look for a new version this often, and when it comes
 * back to the foreground (at most once per MIN_GAP_MS). A check with nothing
 * new costs about one small HTTP request; only real updates are downloaded.
 */
const CHECK_EVERY_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;

type ApkInfo = { build: number; name: string | null };
type Notes = { version: string; title: string | null };

async function fetchLatestApk(): Promise<ApkInfo | null> {
  try {
    const res = await fetch(RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const r = (await res.json()) as { tag_name?: string; name?: string };
    const build = apkBuildFromTag(r.tag_name);
    return build ? { build, name: r.name ?? null } : null;
  } catch {
    return null; // offline
  }
}

/** Version number and title of the newest release, only fetched once an update is on its way. */
async function fetchNotes(): Promise<Notes | null> {
  try {
    const res = await fetch(CHANGELOG_URL, { headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) return null;
    const c = (await res.json()) as { current: string; releases: { version: string; title: string; title_en?: string }[] };
    const r = c.releases.find((x) => x.version === c.current);
    return { version: c.current, title: r ? (lang === 'en' ? (r.title_en ?? r.title) : r.title) : null };
  } catch {
    return null;
  }
}

/**
 * Watches for new versions while the app is open (every 30 minutes and on
 * return to the foreground) and shows a banner at the top of every screen:
 * an over-the-air update is downloaded in the background and applied with a
 * restart; a new APK (native changes) links to the download, but never in the
 * Google Play build, which the store updates.
 * The check at start-up is done by expo-updates itself (checkAutomatically ON_LOAD).
 */
export function LiveUpdateBanner() {
  const insets = useSafeAreaInsets();
  const { isUpdatePending, isDownloading, downloadedUpdate, availableUpdate, downloadError, checkError } = Updates.useUpdates();
  const [apk, setApk] = useState<ApkInfo | null>(null);
  const [notes, setNotes] = useState<Notes | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const lastCheck = useRef(0);
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (downloadError) console.warn(`Update download failed: ${downloadError.message}`);
    if (checkError) console.warn(`Update check failed: ${checkError.message}`);
  }, [downloadError, checkError]);

  useEffect(() => {
    const check = async () => {
      if (Date.now() - lastCheck.current < MIN_GAP_MS) return;
      lastCheck.current = Date.now();
      if (offersApk(Updates.channel)) setApk(await fetchLatestApk());
      if (!Updates.isEnabled) return;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (result.isAvailable) await Updates.fetchUpdateAsync();
      } catch (e) {
        console.warn(`Update check failed: ${(e as Error).message}`);
      }
    };
    const first = setTimeout(check, 8000); // after the start-up check
    const timer = setInterval(check, CHECK_EVERY_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  const updateComing = isUpdatePending || isDownloading;
  useEffect(() => {
    if (updateComing && !notes) fetchNotes().then(setNotes);
  }, [updateComing, notes]);

  const installedBuild = Number(Application.nativeBuildVersion ?? 0);
  const newVersion = notes && isNewer(notes.version, APP_VERSION) ? notes : null;

  let banner: {
    key: string;
    icon: 'sparkles' | 'download-outline';
    title: string;
    text: string | null;
    action?: { label: string; run: () => void };
    busy?: boolean;
  } | null = null;
  if (apk && installedBuild && apk.build > installedBuild) {
    banner = {
      key: `apk-${apk.build}`,
      icon: 'download-outline',
      title: tr('Nowy APK: {v}', { v: apk.name ?? `build ${apk.build}` }),
      text: tr('Ta wersja wymaga instalacji nowego pliku.'),
      action: { label: tr('Pobierz'), run: () => Linking.openURL(APK_URL) },
    };
  } else if (isUpdatePending) {
    banner = {
      key: `ota-${downloadedUpdate?.updateId ?? 'pending'}`,
      icon: 'sparkles',
      title: newVersion ? tr('Nowa wersja {v} gotowa', { v: newVersion.version }) : tr('Nowa wersja gotowa'),
      text: newVersion?.title ?? null,
      action: { label: tr('Uruchom ponownie'), run: () => Updates.reloadAsync().catch(() => {}) },
    };
  } else if (isDownloading) {
    banner = {
      key: `dl-${availableUpdate?.updateId ?? ''}`,
      icon: 'sparkles',
      title: newVersion ? tr('Pobieram wersję {v}…', { v: newVersion.version }) : tr('Pobieram nową wersję…'),
      text: null,
      busy: true,
    };
  }
  const visible = banner !== null && banner.key !== dismissed;

  useEffect(() => {
    Animated.spring(slide, { toValue: visible ? 1 : 0, useNativeDriver: true, bounciness: 4 }).start();
  }, [visible, slide]);

  if (!banner || !visible) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 6 }]}>
      <Animated.View
        style={[
          styles.banner,
          { opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }] },
        ]}
      >
        {banner.busy ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <Ionicons name={banner.icon} size={20} color={colors.accent} />
        )}
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1}>
            {banner.title}
          </Text>
          {banner.text ? (
            <Text style={styles.text} numberOfLines={2}>
              {banner.text}
            </Text>
          ) : null}
        </View>
        {banner.action ? (
          <Pressable onPress={banner.action.run} style={styles.action} hitSlop={6} accessibilityRole="button">
            <Text style={styles.actionText}>{banner.action.label}</Text>
          </Pressable>
        ) : null}
        {!banner.busy ? (
          <Pressable onPress={() => setDismissed(banner.key)} hitSlop={10} accessibilityLabel={tr('Zamknij')}>
            <Ionicons name="close" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.m, right: space.m, zIndex: 1000, elevation: 1000 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: space.m,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  body: { flex: 1 },
  title: { color: colors.text, fontSize: 14, fontWeight: '700' },
  text: { color: colors.muted, fontSize: 12, marginTop: 1 },
  action: { backgroundColor: colors.accent, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  actionText: { color: colors.onAccent, fontSize: 13, fontWeight: '700' },
});
