# SplitFree

Darmowa aplikacja na Androida (i iOS) do dzielenia wydatków ze znajomymi, alternatywa dla Splitwise: bez reklam, bez limitów wydatków dziennie i z większą liczbą funkcji. [Historia wersji](CHANGELOG.md)

## Stan (wersja 0.1.0)

- ✅ Grupy z osobami i walutą (PLN, EUR, USD, GBP, CHF, CZK, NOK, SEK)
- ✅ Wydatki dzielone po równo między wybrane osoby (grosze z zaokrąglenia rozdzielane uczciwie)
- ✅ Saldo grupy i podpowiedź „kto komu ile” (najmniej przelewów), zapisanie spłaty jednym dotknięciem
- ✅ Działa offline: dane w SQLite w telefonie, identyfikatory UUID i miękkie usuwanie gotowe pod synchronizację
- ✅ Polski i angielski, jasny, ciemny lub systemowy motyw
- ✅ Testy (Jest): kwoty, podział, salda, rozliczenie, migracje i zapytania SQLite
- ⏳ Podział kwotowy, procentowy i w udziałach (logika gotowa w `src/money/split.ts`, brak UI)
- ⏳ Edycja i usuwanie wydatków w UI, kategorie, notatki, zdjęcia paragonów
- ⏳ Konto i wspólne grupy w chmurze (Supabase), zaproszenia linkiem
- ⏳ Wiele walut w grupie z kursami, eksport CSV/PDF, statystyki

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

- Kwoty to liczby całkowite w groszach, żadnych floatów.
- Spłata między osobami jest zapisywana jak wydatek (płaci A, udział B), więc ta sama matematyka liczy salda.
- Foldery `android/` i `ios/` nie są w repo: Expo generuje je przy buildzie (Continuous Native Generation).

## Uruchomienie

```bash
git clone https://github.com/DavIT-Futures/splitfree.git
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
```

### Build w chmurze Expo (bez komputera)

1. Token z [expo.dev](https://expo.dev): *Account settings → Access tokens*.
2. W repo na GitHubie: *Settings → Secrets and variables → Actions → New repository secret*, nazwa `EXPO_TOKEN`.
3. *Actions → EAS build → Run workflow* albo commit z `[build]`. Pierwszy build zakłada projekt Expo i zapisuje jego id w `app.json`.
4. APK trafia do GitHub Releases: https://github.com/DavIT-Futures/splitfree/releases/latest/download/SplitFree.apk

### Aktualizacje bez reinstalacji (EAS Update)

- Zmiany tylko w TypeScript/UI → commit z `[update]` w opisie.
- Zmiany natywne (nowe paczki natywne, `app.json`, numer wersji) → nowy APK: commit z `[build]`.
- `runtimeVersion` z fingerprintu pilnuje, żeby aktualizacja nie trafiła do niezgodnego buildu.
