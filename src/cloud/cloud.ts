/**
 * SplitFree cloud (Supabase): account and shared groups.
 * Sign-in is with Google (in the browser) or a magic link from e-mail; both come
 * back to the app through splitfree://auth.
 * Nothing leaves the phone until the user signs in and shares a group.
 */
import 'react-native-url-polyfill/auto';

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { onLocalChange } from '@/db/store';
import { tr } from '@/i18n';

import config from './config.json';
import { deleteAccountData, sync, type Filter, type Remote, type SyncResult } from './sync';

export const REDIRECT = 'splitfree://auth';

/**
 * Google Play's reviewers cannot open our e-mails, so this one account signs in
 * with a password (made by scripts/supabase_provision.mjs, see README, Google Play).
 */
export const REVIEW_EMAIL = 'play.review@davit.com.pl';

let client: SupabaseClient | null = null;
let currentUid: string | null = null;

/** The Supabase client, or null when the cloud is not configured in this build. */
export function cloud(): SupabaseClient | null {
  if (client) return client;
  if (!config.url || !config.publishableKey) return null;
  client = createClient(config.url, config.publishableKey, {
    auth: {
      storage: {
        getItem: (k: string) => Storage.getItemAsync(k),
        setItem: (k: string, v: string) => Storage.setItemAsync(k, v),
        removeItem: (k: string) => Storage.removeItemAsync(k).then(() => undefined),
      },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
  client.auth.getSession().then(({ data }) => (currentUid = data.session?.user.id ?? null));
  client.auth.onAuthStateChange((_e, session) => {
    const was = currentUid;
    currentUid = session?.user.id ?? null;
    if (currentUid && currentUid !== was) syncNow().catch(() => {});
  });
  return client;
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** The app's server, as the sync code sees it (Supabase REST with the user's session). */
export const supabaseRemote: Remote = {
  uid: () => currentUid,
  async upsert(table, rows) {
    if (rows.length) check(await cloud()!.from(table).upsert(rows));
  },
  async select<T>(table: string, filter: Filter = {}) {
    let q = cloud()!.from(table).select('*');
    for (const [k, v] of Object.entries(filter.eq ?? {})) q = q.eq(k, v);
    if (filter.gt) q = q.gt(filter.gt[0], filter.gt[1]);
    if (filter.in) q = q.in(filter.in[0], filter.in[1]);
    return check(await q) as T[];
  },
  async remove(table, column, values) {
    if (values.length) check(await cloud()!.from(table).delete().in(column, values));
  },
  async rpc<T>(name: string, args: Record<string, unknown>) {
    return check(await cloud()!.rpc(name, args)) as T;
  },
};

export function useSession(): { session: Session | null; ready: boolean } {
  const [state, setState] = useState<{ session: Session | null; ready: boolean }>({ session: null, ready: !cloud() });
  useEffect(() => {
    const c = cloud();
    if (!c) return;
    c.auth.getSession().then(({ data }) => setState({ session: data.session, ready: true }));
    const { data } = c.auth.onAuthStateChange((_e, session) => setState({ session, ready: true }));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

/** The signed-in account id, waiting for the stored session to load. */
export async function myUserId(): Promise<string | null> {
  const c = cloud();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  currentUid = data.session?.user.id ?? null;
  return currentUid;
}

export async function sendLoginLink(email: string): Promise<void> {
  const c = cloud();
  if (!c) throw new Error(tr('Chmura nie jest skonfigurowana.'));
  const { error } = await c.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: REDIRECT, shouldCreateUser: true } });
  if (error) throw error;
}

let googleOn = false;
/** Whether the server has Google sign-in set up (GOOGLE_CLIENT_* secrets, see README); false when offline. */
export function useGoogleLogin(): boolean {
  const [on, setOn] = useState(googleOn);
  useEffect(() => {
    if (googleOn || !cloud()) return;
    let mounted = true;
    fetch(`${config.url}/auth/v1/settings`, { headers: { apikey: config.publishableKey } })
      .then((r) => r.json())
      .then((settings: { external?: { google?: boolean } }) => {
        googleOn = settings.external?.google === true;
        if (mounted) setOn(googleOn);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  return on;
}

/**
 * Opens Google's sign-in page in the browser, which returns to splitfree://auth?code=….
 * An account made earlier with an e-mail link and the same address stays the same account.
 * In the browser rather than the native Google dialog: no native code (works as an
 * over-the-air update) and no dependence on the certificate the APK is signed with.
 */
export async function openGoogleLogin(): Promise<void> {
  const c = cloud();
  if (!c) throw new Error(tr('Chmura nie jest skonfigurowana.'));
  const { data, error } = await c.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
  await Linking.openURL(data.url);
}

/** Finishes sign-in from Google or the link in the e-mail (code, or tokens in the fragment). */
export async function completeLogin(url: string): Promise<void> {
  const c = cloud();
  if (!c) throw new Error(tr('Chmura nie jest skonfigurowana.'));
  const params = new Map<string, string>();
  for (const part of url.split(/[?#&]/).slice(1)) {
    const [k, v = ''] = part.split('=');
    if (k) params.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' ')));
  }
  const err = params.get('error_description');
  if (err) throw new Error(err);
  const code = params.get('code');
  if (code) {
    const { error } = await c.auth.exchangeCodeForSession(code);
    if (error) throw error;
  } else {
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    if (!access_token || !refresh_token) throw new Error(tr('Link logowania jest niepełny. Wyślij nowy.'));
    const { error } = await c.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
  }
  await myUserId();
}

/** Sign-in with a password, only for the Google Play review account. */
export async function signInForReview(password: string): Promise<void> {
  const c = cloud();
  if (!c) throw new Error(tr('Chmura nie jest skonfigurowana.'));
  const { error } = await c.auth.signInWithPassword({ email: REVIEW_EMAIL, password });
  if (error) throw error;
  await myUserId();
}

/** Deletes the account for good: in the cloud, then its shared groups on this phone. */
export async function deleteAccount(): Promise<void> {
  if (!(await myUserId())) throw new Error(tr('Najpierw się zaloguj.'));
  await deleteAccountData(supabaseRemote);
  await cloud()?.auth.signOut({ scope: 'local' });
  currentUid = null;
}

export async function signOut(): Promise<void> {
  await cloud()?.auth.signOut();
  currentUid = null;
}

/** Syncs now if signed in (no-op otherwise). */
export async function syncNow(): Promise<SyncResult> {
  if (!cloud() || !(await myUserId())) return { pushed: 0, pulled: 0 };
  return sync(supabaseRemote);
}

/** Tables whose changes on the server should reach this phone at once. */
const LIVE_TABLES = ['groups', 'members', 'expenses', 'expense_shares'] as const;

let started = false;
/**
 * Constant sync, after every action:
 * - a change on this phone is sent right away (a short pause groups a burst of writes),
 * - a change by someone else arrives live (Supabase Realtime pokes the app, which then pulls),
 * - plus when the app comes to the front, every 10 seconds while it is open,
 *   and a retry a few seconds after a failure (no network). Changes wait safely in SQLite.
 */
export function startAutoSync(): void {
  const c = cloud();
  if (started || !c) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  const soon = (ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncNow()
        .then(() => (failures = 0))
        .catch(() => {
          failures++;
          // 3 s, 6 s, 12 s … up to a minute while there is no network.
          if (AppState.currentState === 'active') soon(Math.min(60_000, 3000 * 2 ** (failures - 1)));
        });
    }, ms);
  };
  onLocalChange(() => soon(250));
  AppState.addEventListener('change', (s) => s === 'active' && soon(100));
  setInterval(() => AppState.currentState === 'active' && !timer && soon(0), 10_000);

  // Live changes from other people in shared groups (row-level security decides what this account hears).
  let channel: ReturnType<SupabaseClient['channel']> | null = null;
  let listeningAs: string | null = null;
  const listen = (uid: string | null) => {
    if (uid === listeningAs) return;
    listeningAs = uid;
    if (channel) c.removeChannel(channel).catch(() => {});
    channel = null;
    if (!uid) return;
    channel = c.channel(`splitfree-sync-${uid}-${Date.now()}`);
    for (const table of LIVE_TABLES) channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => soon(300));
    channel.subscribe((status) => status === 'SUBSCRIBED' && soon(0));
  };
  c.auth.onAuthStateChange((_e, session) => listen(session?.user.id ?? null));
  soon(300);
}
