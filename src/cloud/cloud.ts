/**
 * SplitFree cloud (Supabase): account and shared groups.
 * Sign-in is a magic link from e-mail that opens the app (splitfree://auth).
 * Nothing leaves the phone until the user signs in and shares a group.
 */
import 'react-native-url-polyfill/auto';

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { onLocalChange } from '@/db/store';
import { tr } from '@/i18n';

import config from './config.json';
import { sync, type Filter, type Remote, type SyncResult } from './sync';

export const REDIRECT = 'splitfree://auth';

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

/** Finishes sign-in from the link in the e-mail (code, or tokens in the fragment). */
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

export async function signOut(): Promise<void> {
  await cloud()?.auth.signOut();
  currentUid = null;
}

/** Syncs now if signed in (no-op otherwise). */
export async function syncNow(): Promise<SyncResult> {
  if (!cloud() || !(await myUserId())) return { pushed: 0, pulled: 0 };
  return sync(supabaseRemote);
}

let started = false;
/**
 * Background sync: right after a change on this phone (debounced), when the app
 * comes to the front, and every 30 seconds while it is open. Errors (no network)
 * are retried at the next occasion; changes wait safely in SQLite.
 */
export function startAutoSync(): void {
  if (started || !cloud()) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const soon = (ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncNow().catch(() => {});
    }, ms);
  };
  onLocalChange(() => soon(1500));
  AppState.addEventListener('change', (s) => s === 'active' && soon(200));
  setInterval(() => AppState.currentState === 'active' && syncNow().catch(() => {}), 30_000);
  soon(500);
}
