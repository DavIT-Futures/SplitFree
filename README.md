# SplitFree

🇬🇧 [English](README.en.md)

**Strona projektu:** https://davit-futures.github.io/SplitFree/

Darmowa aplikacja na Androida (i iOS) do dzielenia wydatków ze znajomymi, alternatywa dla Splitwise: bez reklam, bez limitów wydatków dziennie i z większą liczbą funkcji. [Historia wersji](CHANGELOG.md)

## Stan (wersja 1.2.3)

- ✅ Grupy z osobami i walutą (PLN, EUR, USD, GBP, CHF, CZK, NOK, SEK)
- ✅ Wydatki dzielone po równo między wybrane osoby (grosze z zaokrąglenia rozdzielane uczciwie)
- ✅ Saldo grupy i podpowiedź „kto komu ile” (najmniej przelewów), zapisanie spłaty jednym dotknięciem
- ✅ Działa offline: dane w SQLite w telefonie, identyfikatory UUID i miękkie usuwanie gotowe pod synchronizację
- ✅ Polski i angielski, jasny, ciemny lub systemowy motyw
- ✅ Strona projektu na GitHub Pages (PL/EN, historia wersji z commitami, link do APK, strona zaproszeń `/join/?c=KOD`)
- ✅ Testy (Jest): kwoty, podział, salda, rozliczenie, migracje i zapytania SQLite
- ✅ Podział po równo, procentowo i dowolnymi kwotami z udowodnionym minimum przelewów (1.0.1)
- ✅ Edycja i usuwanie wydatków, podział w udziałach, kategorie podpowiadane z nazwy, data i notatka, „Na co poszło”, zmiana imion i dodawanie osób (1.0.3)
- ✅ Aktualizacje w trakcie używania: pasek „Nowa wersja gotowa” i link do nowego APK (1.0.4)
- ✅ Mniejszy APK: R8, skompresowany kod i biblioteki (1.1.0)
- ⏳ Zdjęcia paragonów
- ✅ Schemat chmury w Supabase (grupy, osoby, wydatki, RLS, zaproszenia kodem) i workflow zakładający projekt
- ✅ Logowanie linkiem z e-maila, wspólne grupy w chmurze z synchronizacją w tle, zaproszenia linkiem lub kodem (1.0.2)
- ✅ Wydatki w innych walutach niż waluta grupy: kurs bieżący (Coinbase) dla dzisiejszych wydatków, kurs banków centralnych z dnia wydatku dla starszych (Frankfurter), offline ostatni zapisany, albo własny kurs; salda i rozliczenie w walucie grupy co do grosza (1.1.1, kurs bieżący 1.1.2)
- ✅ Stałe dolne menu na każdym ekranie (1.1.4); aplikacja w kontekście wybranej grupy: nazwa grupy w nagłówku, zakładki Wydatki, Saldo, Osoby, Więcej (1.1.5); zmiana nazwy grupy przez założyciela, nagłówek z kafelkiem grupy (1.1.6), kontrastowy pasek w kolorze grupy (1.2.2); zakładka Grupy w dolnym menu (1.1.7, pierwsza od 1.2.1)
- ✅ Synchronizacja ciągła: wysyłka zaraz po każdej zmianie, zmiany innych na żywo (Supabase Realtime), co 10 s i po powrocie do aplikacji (1.1.7)
- ✅ Nowa ikona: moneta z dolarem jako słońce i palma, ikona adaptacyjna i tematyczna (1.2.0)
- ✅ Usuwanie konta w aplikacji i na [stronie](https://davit-futures.github.io/SplitFree/usun-konto/), [polityka prywatności](https://davit-futures.github.io/SplitFree/prywatnosc/) (1.2.3)
- ⏳ Eksport CSV/PDF, statystyki

## Architektura

Tak jak SafetyStop: Expo (SDK 58) + React Native + TypeScript, nawigacja Expo Router.

```
src/app/            ekrany (Expo Router): (tabs)/ Grupy i Więcej, group/[id], group-new, expense-new
src/money/          czysta logika: kwoty w groszach, podział, salda, rozliczenie
src/db/             SQLite: migracje (PRAGMA user_version), zapytania, powiadamianie ekranów o zmianach
src/i18n/           tr(): teksty po polsku w kodzie, en.json z tłumaczeniami
src/components/     wspólne elementy UI
src/data/           changelog.json (historia wersji)
__tests__/          testy Jest (SQLite z Node: node:sqlite)
```

- Wszystko, co widzi użytkownik, jest po polsku i po angielsku: aplikacja (`tr()` + `en.json`), strona, README, historia wersji i notatki do APK.
- Kwoty to liczby całkowite w groszach, żadnych floatów.
- Spłata między osobami jest zapisywana jak wydatek (płaci A, udział B), więc ta sama matematyka liczy salda.
- Foldery `android/` i `ios/` nie są w repo: Expo generuje je przy buildzie (Continuous Native Generation).

## Uruchomienie

```bash
git clone https://github.com/DavIT-Futures/SplitFree.git
cd splitfree
npm install
npx expo start          # Expo Go wystarczy, nie ma modułów natywnych spoza Expo
```

Testy (workflow „Tests” robi to samo przy każdym pushu):

```bash
npx jest
npx tsc --noEmit
npx expo lint
node scripts/i18n_check.mjs
node scripts/changelog_md.mjs --check   # CHANGELOG.md + CHANGELOG.en.md z src/data/changelog.json
```

### Build w chmurze Expo (bez komputera)

1. Token z [expo.dev](https://expo.dev): *Account settings → Access tokens*.
2. W repo na GitHubie: *Settings → Secrets and variables → Actions → New repository secret*, nazwa `EXPO_TOKEN`.
3. *Actions → EAS build → Run workflow* albo commit z `[build]`. Pierwszy build zakłada projekt Expo i zapisuje jego id w `app.json`.
4. APK trafia do GitHub Releases: https://github.com/DavIT-Futures/SplitFree/releases/latest/download/SplitFree.apk

### Strona projektu

`node scripts/build_site.mjs site` buduje stronę z `src/data/changelog.json` i historii gita. Workflow „Website” publikuje ją przy każdym pushu na `main` na gałąź `gh-pages`.

### Chmura (Supabase)

- `scripts/supabase/schema.sql`: grupy, osoby, wydatki i udziały z RLS. Grupę widzą tylko konta, które do niej dołączyły kodem zaproszenia (`join_group`). Usuwanie jest miękkie (`deleted_at`), a `updated_at` ustawia serwer, pod synchronizację „wszystko od X”.
- *Actions → Supabase → Run workflow* albo commit z `[supabase]`: zakłada projekt „SplitFree” (innych projektów na koncie nie rusza), wgrywa schemat, włącza logowanie linkiem z e-maila (`splitfree://auth`) i zapisuje URL oraz klucz publiczny w `src/cloud/config.json`. Co 3 dni ping, żeby darmowy projekt nie zasnął.
- Potrzebny sekret `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access tokens).
- Logowanie przez Google: w [Google Auth Platform](https://console.cloud.google.com/auth/clients) klient typu „Web application” z adresem przekierowania `https://nczyhprossgcesoajlfk.supabase.co/auth/v1/callback`, a w repo sekrety `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET`. Potem uruchom workflow „Supabase”. Aplikacja pokazuje przycisk dopiero, gdy serwer ma włączone Google. Logowanie idzie przez przeglądarkę, więc nie zależy od certyfikatu, którym podpisany jest APK lub AAB.
- Synchronizacja (`src/cloud/sync.ts`): zmiany z telefonu (`dirty = 1`) idą do chmury, a z chmury przychodzi wszystko zmienione od ostatniego razu (z minutą zakładki). Testy `__tests__/sync.test.ts` uruchamiają ten sam kod na dwóch „telefonach” przeciw prawdziwemu PostgreSQL ze schematem i RLS (lokalnie: `PGTEST_URL=postgresql://… npx jest`).
- Uwaga: główny `.gitignore` wchodzi do fingerprintu `runtimeVersion`. Jego zmiana bez nowego APK sprawia, że `[update]` nie trafi do zainstalowanej aplikacji.

### Aktualizacje bez reinstalacji (EAS Update)

- Zmiany tylko w TypeScript/UI → commit z `[update]` w opisie.
- Zmiany natywne (nowe paczki natywne, `app.json`, numer wersji) → nowy APK: commit z `[build]`.
- `runtimeVersion` z fingerprintu pilnuje, żeby aktualizacja nie trafiła do niezgodnego buildu. Workflow „EAS update” sprawdza przed publikacją, czy jest gotowy APK z tym samym fingerprintem, i zatrzymuje się z błędem, gdy go nie ma (chyba że ten sam commit ma `[build]`).
- Aplikacja sprawdza aktualizacje przy starcie (expo-updates, `ON_LOAD`), a potem co 30 minut i po powrocie do aplikacji (`src/components/LiveUpdateBanner.tsx`). Pobrana aktualizacja pokazuje pasek „Uruchom ponownie”, nowy APK na GitHub Releases pasek „Pobierz”.
- Mało danych: aktualizacje przychodzą jako różnica bajtkodu Hermes względem poprzedniej (bundle diffing EAS Update, domyślnie od SDK 56, a od SDK 58 build wysyła też bundel z APK, więc i pierwsza aktualizacja po instalacji jest różnicą). Pliki (ikony, fonty), które już są w APK, nie są pobierane ponownie. APK (od 1.1.0): tylko arm64, R8 (minify + shrinkResources), skompresowany bundel JS (`enableBundleCompression`) i skompresowane biblioteki `.so` (`useLegacyPackaging`), co zmniejsza plik do pobrania kosztem nieco wolniejszego pierwszego startu i większego miejsca po instalacji. Ikony importujemy pojedynczo (`@expo/vector-icons/Ionicons`), bo import z `@expo/vector-icons` dokłada wszystkie zestawy (3,9 MB fontów).

### Google Play

- Plik AAB do sklepu: *Actions → EAS build → Run workflow*, platforma `android`, profil `production`. Przed każdym kolejnym buildem podnieś `versionCode` w `app.json`.
- Wysyłka do sklepu: workflow „Google Play” wrzuca najnowszy AAB do testów wewnętrznych, sam po każdym buildzie `production` albo ręcznie. Potrzebny sekret `GOOGLE_PLAY_SERVICE_ACCOUNT_KEY` (cały plik JSON [konta usługi Google](https://expo.fyi/creating-google-service-account)). Do pierwszej publikacji aplikacji wydania mają status `draft`. Do produkcji przenosisz je ręcznie w Play Console.
- Kanały EAS Update: `preview` = APK ze strony, `production` = Google Play. Workflow „EAS update” publikuje na obu. Tylko APK ze strony proponuje pobranie nowego APK (`offersApk` w `src/updates.ts`), bo Google Play zabrania aplikacjom instalować się spoza sklepu.
- Konto dla recenzentów Google: `play.review@davit.com.pl`, jedyne z hasłem. Hasło jest w sekrecie `PLAY_REVIEW_PASSWORD`, a workflow „Supabase” zakłada konto i co 3 dni sprawdza, że istnieje.
- Grafiki do sklepu są w `store/google-play/` (`scripts/store_graphics.cjs`).
- Usuwanie konta: funkcja `delete_my_account()` w `schema.sql`. Workflow „Supabase” sprawdza ją na koncie próbnym po każdym wgraniu schematu.
