import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { syncNow } from '@/cloud/cloud';
import { getGroup, getMeta, groupOverview, listGroups, setMeta, type Group } from '@/db/database';
import { useDataVersion } from '@/db/store';

/**
 * The whole app works on one group at a time: you pick it first, and the tabs
 * (Expenses, Balance, People) show that group. The choice is remembered, so the
 * next start opens straight into it.
 *
 * undefined = not read from the database yet, null = no group picked.
 */
let current: string | null | undefined;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const KEY = 'currentGroup';

function emit() {
  for (const l of listeners) l();
}

/** Reads the remembered group; falls back to the only group when there is just one. */
export function loadCurrentGroup(): Promise<void> {
  loading ??= (async () => {
    let id = await getMeta(KEY);
    if (id && !(await getGroup(id))) id = null;
    if (!id) {
      const groups = await listGroups();
      if (groups.length === 1) id = groups[0].id;
    }
    if (current === undefined) current = id || null;
    emit();
  })().catch(() => {
    if (current === undefined) current = null;
    emit();
  });
  return loading;
}

export function setCurrentGroup(id: string | null): void {
  current = id;
  emit();
  setMeta(KEY, id ?? '').catch(() => {});
}

/** Makes the group current and shows its expenses (closing any screens on top). */
export function openGroup(id: string): void {
  setCurrentGroup(id);
  router.dismissTo('/');
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useCurrentGroupId(): string | null | undefined {
  const id = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    loadCurrentGroup();
  }, []);
  return id;
}

export type Overview = Awaited<ReturnType<typeof groupOverview>>;

/** Everything about the current group, re-read after every change; null while loading or when none is picked. */
export function useCurrentGroup(): { id: string | null | undefined; data: Overview | null } {
  const id = useCurrentGroupId();
  const version = useDataVersion();
  const [data, setData] = useState<Overview | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    groupOverview(id).then((o) => {
      if (!live) return;
      // The group was removed (e.g. on another phone): go back to picking one.
      if (!o.group) setCurrentGroup(null);
      else setData(o);
    });
    return () => {
      live = false;
    };
  }, [id, version]);
  // Fresh data from friends when a group is opened.
  useEffect(() => {
    if (id) syncNow().catch(() => {});
  }, [id]);
  return { id, data: data && data.group?.id === id ? data : null };
}

/** A group by id, re-read after every change; null while loading. */
export function useGroup(id: string | null | undefined): Group | null {
  const version = useDataVersion();
  const [group, setGroup] = useState<Group | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    getGroup(id).then((g) => live && setGroup(g));
    return () => {
      live = false;
    };
  }, [id, version]);
  return id && group?.id === id ? group : null;
}
