import { apkBuildFromTag, isNewer, offersApk } from '@/updates';

describe('isNewer', () => {
  it('compares numerically, not as text', () => {
    expect(isNewer('1.0.10', '1.0.9')).toBe(true);
    expect(isNewer('1.0.9', '1.0.10')).toBe(false);
    expect(isNewer('1.1.0', '1.0.99')).toBe(true);
  });
  it('is false for the same version', () => {
    expect(isNewer('1.0.3', '1.0.3')).toBe(false);
    expect(isNewer('1.0', '1.0.0')).toBe(false);
  });
});

describe('apkBuildFromTag', () => {
  it('reads the build number from the release tag', () => {
    expect(apkBuildFromTag('apk-1.0.0-build2')).toBe(2);
    expect(apkBuildFromTag('apk-1.1.0-build12')).toBe(12);
  });
  it('ignores other tags', () => {
    expect(apkBuildFromTag('v1.0.0')).toBeNull();
    expect(apkBuildFromTag(undefined)).toBeNull();
  });
});

describe('offersApk', () => {
  it('offers an APK only in the APK build, never in the Google Play one', () => {
    expect(offersApk('preview')).toBe(true);
    expect(offersApk('production')).toBe(false);
    expect(offersApk(null)).toBe(false);
  });
});
