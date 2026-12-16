import { useSyncExternalStore } from 'react';

/** Screens re-read their data when this counter changes (after any write). */
let version = 0;
const listeners = new Set<() => void>();
const localListeners = new Set<() => void>();

/**
 * Tells screens that data changed. `local` is true for changes made on this
 * phone (they need to go to the cloud), false for changes pulled from it.
 */
export function notifyDataChanged(local = false): void {
  version++;
  for (const l of listeners) l();
  if (local) for (const l of localListeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function onLocalChange(l: () => void): () => void {
  localListeners.add(l);
  return () => localListeners.delete(l);
}

export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
