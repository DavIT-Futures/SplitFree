# SplitFree

🇵🇱 [Polski](README.md)

**Project website:** https://davit-futures.github.io/SplitFree/en/

A free Android (and iOS) app for splitting expenses with friends, an alternative to Splitwise: no ads, no daily expense limits and more features. [Version history](CHANGELOG.en.md)

## Status (version 1.2.3)

- ✅ Groups with people and a currency (PLN, EUR, USD, GBP, CHF, CZK, NOK, SEK)
- ✅ Expenses split equally between chosen people (rounding cents shared out fairly)
- ✅ Group balance and "who pays whom" (fewest transfers), record a payment with one tap
- ✅ Works offline: data in SQLite on the phone, UUIDs and soft deletes ready for sync
- ✅ Polish and English, light, dark or system theme
- ✅ Project website on GitHub Pages (PL/EN, version history with commits, APK link, invite page `/join/?c=CODE`)
- ✅ Tests (Jest): amounts, splitting, balances, settling up, SQLite migrations and queries
- ✅ Split equally, by percent or by exact amounts, with a proven minimum number of transfers (1.0.1)
- ✅ Edit and delete expenses, split by shares, categories guessed from the title, date and note, "Where the money went", rename and add people (1.0.3)
- ✅ Updates while the app is open: "New version ready" bar and a link to a new APK (1.0.4)
- ✅ Smaller APK: R8, compressed code and libraries (1.1.0)
- ✅ Delete your account in the app and on the [website](https://davit-futures.github.io/SplitFree/en/delete-account/), [privacy policy](https://davit-futures.github.io/SplitFree/en/privacy/) (1.2.3)
- ⏳ Receipt photos
- ✅ Cloud schema in Supabase (groups, people, expenses, RLS, invite codes) and a workflow that creates the project
- ✅ Sign-in with an email link, shared cloud groups synced in the background, invites by link or code (1.0.2)
- ✅ Expenses in other currencies than the group's: the current market rate (Coinbase) for today's expenses, the central-bank rate of that day for older ones (Frankfurter), the last saved one offline, or your own; balances and settling up in the group currency to the cent (1.1.1, current rates 1.1.2)
- ✅ A fixed bottom menu on every screen (1.1.4); the app works on one picked group: its name in the header, tabs Expenses, Balance, People, More (1.1.5); the founder renames the group, a header with the group tile (1.1.6), a contrasting band in the group colour (1.2.2); a Groups tab in the bottom menu (1.1.7, first since 1.2.1)
- ✅ Constant sync: sent right after every change, other people's changes live (Supabase Realtime), every 10 s and when you return to the app (1.1.7)
- ✅ New icon: a dollar coin as the sun and a palm tree, adaptive and themed icon (1.2.0)
- ⏳ CSV/PDF export, statistics

## Architecture

Like SafetyStop: Expo (SDK 58) + React Native + TypeScript, Expo Router navigation.

```
src/app/            screens (Expo Router): (tabs)/ Groups and More, group/[id], group-new, expense-new
src/money/          pure logic: amounts in minor units, splitting, balances, settling up
src/db/             SQLite: migrations (PRAGMA user_version), queries, notifying screens of changes
src/i18n/           tr(): Polish texts in the code, en.json with translations
src/components/     shared UI pieces
src/data/           changelog.json (version history)
__tests__/          Jest tests (SQLite from Node: node:sqlite)
```

- Everything a user sees is in Polish and English: the app (`tr()` + `en.json`), the website, README, version history and APK release notes.
- Amounts are integers in minor units (grosze/cents), no floats.
- A payment between people is stored like an expense (A pays, B's share), so the same maths computes balances.
- The `android/` and `ios/` folders are not in the repo: Expo generates them at build time (Continuous Native Generation).

## Running it

```bash
git clone https://github.com/DavIT-Futures/SplitFree.git
cd splitfree
npm install
npx expo start          # Expo Go is enough, no native modules outside Expo
```

Tests (the "Tests" workflow runs the same on every push):

```bash
npx jest
npx tsc --noEmit
npx expo lint
node scripts/i18n_check.mjs
node scripts/changelog_md.mjs --check   # CHANGELOG.md + CHANGELOG.en.md from src/data/changelog.json
```

### Building in the Expo cloud (no computer needed)

1. A token from [expo.dev](https://expo.dev): *Account settings → Access tokens*.
2. In the GitHub repo: *Settings → Secrets and variables → Actions → New repository secret*, named `EXPO_TOKEN`.
3. *Actions → EAS build → Run workflow*, or a commit with `[build]`. The first build creates the Expo project and saves its id in `app.json`.
4. The APK goes to GitHub Releases: https://github.com/DavIT-Futures/SplitFree/releases/latest/download/SplitFree.apk

### Project website

`node scripts/build_site.mjs site` builds the site from `src/data/changelog.json` and the git history. The "Website" workflow publishes it to the `gh-pages` branch on every push to `main`.

### Cloud (Supabase)

- `scripts/supabase/schema.sql`: groups, people, expenses and shares with RLS. A group is visible only to accounts that joined it with an invite code (`join_group`). Deletes are soft (`deleted_at`) and the server sets `updated_at`, for "everything since X" sync.
- *Actions → Supabase → Run workflow*, or a commit with `[supabase]`: creates the "SplitFree" project (other projects on the account are left alone), loads the schema, turns on email-link sign-in (`splitfree://auth`) and saves the URL and public key in `src/cloud/config.json`. A ping every 3 days keeps the free project awake.
- Needs the `SUPABASE_ACCESS_TOKEN` secret (supabase.com → Account → Access tokens).
- Google sign-in: in [Google Auth Platform](https://console.cloud.google.com/auth/clients) a client of type "Web application" with the redirect URI `https://nczyhprossgcesoajlfk.supabase.co/auth/v1/callback`, and the secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the repo. Then run the "Supabase" workflow. The app shows the button only once the server has Google turned on. Sign-in goes through the browser, so it does not depend on the certificate that signs the APK or AAB.
- Sync (`src/cloud/sync.ts`): changes on the phone (`dirty = 1`) go to the cloud, and everything changed since last time comes back (with a one-minute overlap). `__tests__/sync.test.ts` runs the same code on two "phones" against real PostgreSQL with the schema and RLS (locally: `PGTEST_URL=postgresql://… npx jest`).
- Note: the root `.gitignore` is part of the `runtimeVersion` fingerprint. Changing it without a new APK means an `[update]` won't reach the installed app.

### Updates without reinstalling (EAS Update)

- TypeScript/UI-only changes → a commit with `[update]` in the message.
- Native changes (new native packages, `app.json`, version number) → a new APK: a commit with `[build]`.
- The fingerprint-based `runtimeVersion` keeps an update away from an incompatible build. Before publishing, the "EAS update" workflow checks that a finished APK with the same fingerprint exists and stops with an error if not (unless the same commit has `[build]`).
- The app checks for updates at start-up (expo-updates, `ON_LOAD`), then every 30 minutes and when you come back to it (`src/components/LiveUpdateBanner.tsx`). A downloaded update shows a "Restart" bar, a new APK on GitHub Releases a "Download" bar.
- Little data: updates arrive as a Hermes bytecode diff against the previous one (EAS Update bundle diffing, default since SDK 56; since SDK 58 the build also uploads the APK's bundle, so even the first update after install is a diff). Files (icons, fonts) already in the APK aren't downloaded again. APK (since 1.1.0): arm64 only, R8 (minify + shrinkResources), compressed JS bundle (`enableBundleCompression`) and compressed `.so` libraries (`useLegacyPackaging`), which shrinks the download at the cost of a slightly slower first start and more space after install. Icons are imported one set at a time (`@expo/vector-icons/Ionicons`), because importing from `@expo/vector-icons` pulls in every set (3.9 MB of fonts).

### Google Play

- AAB file for the store: *Actions → EAS build → Run workflow*, platform `android`, profile `production`. Raise `versionCode` in `app.json` before every further build.
- Sending to the store: the "Google Play" workflow puts the newest AAB on the internal testing track, by itself after every `production` build or by hand. It needs the `GOOGLE_PLAY_SERVICE_ACCOUNT_KEY` secret (the whole JSON file of a [Google service account](https://expo.fyi/creating-google-service-account)). Until the app is first published, releases have the status `draft`. Moving them to production is done by hand in Play Console.
- EAS Update channels: `preview` = APK from the website, `production` = Google Play. The "EAS update" workflow publishes to both. Only the website APK offers a newer APK (`offersApk` in `src/updates.ts`), because Google Play forbids apps to install themselves from outside the store.
- Account for Google's reviewers: `play.review@davit.com.pl`, the only one with a password. The password is in the `PLAY_REVIEW_PASSWORD` secret; the "Supabase" workflow creates the account and checks every 3 days that it exists.
- Store graphics are in `store/google-play/` (`scripts/store_graphics.cjs`).
- Deleting an account: `delete_my_account()` in `schema.sql`. The "Supabase" workflow checks it on a throwaway account every time the schema is applied.
