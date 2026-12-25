# Historia wersji

🇬🇧 [English](CHANGELOG.en.md)

Źródło danych: [`src/data/changelog.json`](src/data/changelog.json) (pliki generuje `node scripts/changelog_md.mjs`).

Pełna historia z commitami: https://splitfree.davit.com.pl/#wersje

Numeracja: `1.2.x` = build APK 1.2.0 + aktualizacje w tle (x), wcześniej `1.1.x` na buildzie 1.1.0 i `1.0.x` na 1.0.0. Pierwszy testowy APK miał numer 0.1.0.

## 1.2.4 — Nowy adres strony

_2026-12-25 · aktualizacja w tle_

- Strona SplitFree ma własny adres: splitfree.davit.com.pl. Nowe zaproszenia do grup prowadzą pod ten adres, a wysłane wcześniej działają dalej

## 1.2.3 — Usuwanie konta i polityka prywatności

_2026-12-25 · aktualizacja w tle_

- Usunięcie konta w aplikacji (Więcej → Konto i synchronizacja) i na stronie: znika konto i grupy, do których nikt inny nie dołączył, a we wspólnych grupach zostają wydatki bez twojego imienia
- Polityka prywatności po polsku i angielsku, link w Więcej i na ekranie konta
- Przygotowanie do Google Play: wersja ze sklepu nie proponuje pobrania APK

## 1.2.2 — Wyraźniejszy nagłówek grupy

_2026-12-19 · aktualizacja w tle_

- Nagłówek bieżącej grupy to teraz pełny pasek w kolorze grupy z ciemnym, pogrubionym tekstem, tak samo kontrastowy w jasnym i ciemnym motywie
- Nad nazwą napis „Grupa”, inicjały na ciemnym kafelku, większa nazwa

## 1.2.1 — Grupy na początku menu

_2026-12-19 · aktualizacja w tle_

- Przycisk Grupy jest teraz pierwszy w dolnym menu, po lewej

## 1.2.0 — Nowa ikona aplikacji

_2026-12-19 · nowy APK (build 4)_

- Nowa ikona: złota moneta z dolarem jako słońce nad morzem i palma, czyli wspólne wydatki na wakacjach
- Ikona dopasowuje się do kształtu ikon w telefonie, a w Androidzie 13+ także do motywu (ikony tematyczne)
- Zawiera wszystko z wersji 1.1.1–1.1.7

## 1.1.7 — Zakładka Grupy i synchronizacja na żywo

_2026-12-19 · aktualizacja w tle_

- Nowy przycisk Grupy w dolnym menu: lista grup, zmiana grupy, nowa grupa i dołączanie kodem zawsze jednym dotknięciem
- Synchronizacja ciągła: każda zmiana idzie do chmury od razu po zapisie, a zmiany znajomych we wspólnej grupie pojawiają się na żywo, bez odświeżania
- Dodatkowo synchronizacja co 10 sekund, po powrocie do aplikacji i ponawianie po utracie sieci

## 1.1.6 — Zmiana nazwy grupy i nowy nagłówek

_2026-12-17 · aktualizacja w tle_

- Założyciel grupy może zmienić jej nazwę (ołówek w nagłówku); we wspólnej grupie nowa nazwa pojawia się u wszystkich, a chmura pilnuje, żeby nikt inny jej nie zmienił
- Nowy nagłówek grupy: kolorowy kafelek z inicjałami, duża nazwa i pod nią liczba osób, waluta i czy grupa jest wspólna
- Kafelki grup także na liście grup

## 1.1.5 — Aplikacja w kontekście grupy

_2026-12-17 · aktualizacja w tle_

- Najpierw wybierasz grupę, a cała aplikacja pokazuje potem tylko ją; wybór jest zapamiętany, więc przy następnym uruchomieniu od razu widzisz swoją grupę
- Nazwa grupy dużą czcionką w nagłówku; stuknięcie w nią przełącza grupę, zakłada nową albo dołącza kodem
- Dolne menu dla grupy: Wydatki, Saldo (kto komu ile, na co poszło), Osoby (imiona, zaproszenia) i Więcej (konto, język, motyw)

## 1.1.4 — Stałe menu na dole i Aktywność

_2026-12-17 · aktualizacja w tle_

- Dolne menu z 4 przyciskami (Grupy, Aktywność, Konto, Więcej) jest widoczne na każdym ekranie, także w grupie i przy dodawaniu wydatku; chowa się, gdy piszesz na klawiaturze
- Nowa zakładka Aktywność: najnowsze wydatki i spłaty ze wszystkich grup, dotknięcie otwiera wydatek
- Konto i synchronizacja ma własną zakładkę zamiast pozycji w „Więcej”

## 1.1.3 — Przyciski nad paskiem nawigacji Androida

_2026-12-17 · aktualizacja w tle_

- Dolne przyciski (np. „Zapisz” przy wydatku, „+ Wydatek” w grupie) i końce list nie chowają się już pod 3 przyciskami nawigacji Androida ani pod paskiem gestów

## 1.1.2 — Bieżące kursy walut

_2026-12-17 · aktualizacja w tle_

- Wydatek z dzisiejszą datą dostaje kurs bieżący z rynku (Coinbase, darmowe API bez klucza), aktualny w chwili dodawania, z godziną pobrania
- Starsze wydatki dalej dostają kurs banków centralnych z dnia wydatku (Frankfurter), a gdy kurs bieżący jest niedostępny, aplikacja bierze ostatni kurs banku centralnego
- Dalej działa offline (ostatni zapisany kurs) i zawsze możesz wpisać własny

## 1.1.1 — Wiele walut

_2026-12-17 · aktualizacja w tle_

- Wydatek w innej walucie niż waluta grupy: wybierz EUR, USD, HUF albo wpisz dowolny kod
- Kurs z dnia wydatku pobiera się sam (Frankfurter, kursy banków centralnych); bez internetu podpowiada ostatni zapisany, a zawsze możesz wpisać własny, np. z wyciągu
- Wydatek zostaje w swojej walucie, a salda, „Na co poszło” i rozliczenie liczą się w walucie grupy, co do grosza i tak samo na każdym telefonie
- Nowy dowód na stronie „Testy i dowody”: przykład z trzema walutami i 20 000 losowych przeliczeń

## 1.1.0 — Mniejszy APK

_2026-12-17 · nowy APK (build 3)_

- Mniejszy plik do pobrania przy pierwszej instalacji: tylko potrzebne ikony, skompresowany kod i biblioteki, usunięte nieużywane klasy i zasoby
- Zawiera wszystko z wersji 1.0.1–1.0.4

## 1.0.4 — Aktualizacje w trakcie używania

_2026-12-17 · aktualizacja w tle_

- Nowa wersja pobiera się w tle także wtedy, gdy aplikacja jest otwarta (co 30 minut i po powrocie do aplikacji), a pasek u góry pozwala ją od razu uruchomić
- Gdy wyjdzie nowy APK, pasek u góry podaje link do pobrania
- Mniej danych: aplikacja ładuje tylko jeden zestaw ikon zamiast kilkunastu, więc kod jest mniejszy o 1 MB, a sprawdzanie aktualizacji, gdy nic nowego nie ma, to jedno małe zapytanie

## 1.0.3 — Edycja wydatków, kategorie i udziały

_2026-12-16 · aktualizacja w tle_

- Dotknij wydatku, żeby zmienić kwotę, płacącego, podział, datę, kategorię albo notatkę; kosz w rogu usuwa
- Podział w udziałach, np. 2 noce i 1 noc
- Kategorie z ikonami, podpowiadane z nazwy wydatku („Paliwo Orlen” → Paliwo), i podsumowanie „Na co poszło” na ekranie grupy
- Data wydatku (Dziś, Wczoraj albo dowolna) i notatka
- Osoby w grupie: zmiana imienia i dodawanie nowych, także we wspólnych grupach

## 1.0.2 — Wspólne grupy w chmurze

_2026-12-16 · aktualizacja w tle_

- Logowanie linkiem z e-maila, bez hasła (Więcej → Konto i synchronizacja)
- Udostępnianie grupy ikoną chmurki i zaproszenia linkiem albo 8-znakowym kodem; po dołączeniu wybierasz, kim jesteś w grupie
- Synchronizacja w tle: wydatki, spłaty i usunięcia trafiają do wszystkich w grupie, a zmiany zrobione bez internetu czekają w telefonie do powrotu sieci
- Usuwanie wydatku przytrzymaniem na liście
- Grupę w chmurze widzą tylko osoby, które do niej dołączyły (sprawdzone testami na prawdziwej bazie z dwoma telefonami i obcą osobą)

## 1.0.1 — Podział procentowy i dowolny, minimum przelewów

_2026-12-16 · aktualizacja w tle_

- Wydatek dzielisz po równo, procentowo albo dowolnymi kwotami; aplikacja pilnuje, żeby suma się zgadzała
- Rozliczenie z udowodnioną najmniejszą liczbą przelewów i podpowiedź, ile przelewów było przed uproszczeniem
- Strona „Testy i dowody” z matematyką, przykładami przed i po oraz zrzutami ekranu

## 1.0.0 — Pierwsza wersja

_2026-12-16 · nowy APK (build 2)_

- Grupy z osobami i walutą
- Wydatki dzielone po równo między wybrane osoby
- Saldo grupy i podpowiedź, kto komu ile ma oddać, zapisanie spłaty jednym dotknięciem
- Działa offline, dane w telefonie (SQLite)
- Polski i angielski, jasny i ciemny motyw
- Strona projektu z historią wersji i linkiem do APK
