import { useSyncExternalStore } from 'react';

/** Screens re-read their data when this counter changes (after any write). */
let version = 0;
const listeners = new Set<() => void>();

export function notifyDataChanged(): void {
  version++;
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
