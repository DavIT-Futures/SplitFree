import changelog from '@/data/changelog.json';
import { lang } from '@/i18n';

export type Release = {
  version: string;
  date: string;
  kind: 'build' | 'update';
  build?: number;
  title: string;
  features: string[];
  title_en?: string;
  features_en?: string[];
  commits: string[];
};

/** App version including over-the-air updates: 1.2.x = native build 1.2.0 + update x. */
export const APP_VERSION: string = changelog.current;
export const RELEASES = changelog.releases as Release[];

/** Newest Android build, published by the "Release APK" workflow. */
export const APK_URL = 'https://github.com/DavIT-Futures/SplitFree/releases/latest/download/SplitFree.apk';

const SITE = 'https://davit-futures.github.io/SplitFree/';
export const PRIVACY_URL = SITE + (lang === 'en' ? 'en/privacy/' : 'prywatnosc/');
