/** Helpers for the in-app update banner (kept free of native imports so they can be unit-tested). */

/** True when version a (e.g. "1.0.10") is newer than b (e.g. "1.0.9"). */
export function isNewer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  }
  return false;
}

/** Android build number from a release tag written by the "Release APK" workflow: "apk-1.0.0-build2" -> 2. */
export function apkBuildFromTag(tag: string | null | undefined): number | null {
  const m = /build(\d+)$/.exec(tag ?? '');
  return m ? Number(m[1]) : null;
}

/**
 * Only the APK from our website may offer a newer APK. Builds from Google Play
 * (channel "production") are updated by the store: Play forbids apps that
 * install themselves from elsewhere. Unknown channel = no offer.
 */
export function offersApk(channel: string | null | undefined): boolean {
  return channel === 'preview';
}
