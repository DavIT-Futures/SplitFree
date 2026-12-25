/**
 * Privacy policy and "delete your account" pages of the website, in Polish and
 * English. Google Play links to both, so their addresses must not change:
 *   /prywatnosc/, /en/privacy/          policy (also linked in the app)
 *   /usun-konto/, /en/delete-account/   deletion without the app
 *
 * When the app starts to collect or send something new, update the policy, its
 * date and the "Data safety" form in Play Console together.
 */
const UPDATED = { pl: '25 grudnia 2026', en: '25 December 2026' };
const MAIL = 'davit.futures@gmail.com';
const mailto = `<a href="mailto:${MAIL}">${MAIL}</a>`;

export const LEGAL = {
  privacy: { pl: 'prywatnosc/', en: 'en/privacy/' },
  del: { pl: 'usun-konto/', en: 'en/delete-account/' },
};

const CSS = `
  :root { --bg:#0F1B17; --panel:#16261F; --text:#EEF7F2; --soft:rgba(232,245,238,.82); --muted:rgba(214,236,224,.62); --line:rgba(255,255,255,.14); --mint:#3DDC97; --ink:#06261A; --coral:#FF7A6B; --display:'Bricolage Grotesque', Georgia, serif; }
  * { box-sizing: border-box; } html { background: var(--bg); }
  body { margin: 0; color: var(--text); font: 17px/1.65 'Instrument Sans', system-ui, sans-serif; }
  a { color: var(--mint); text-underline-offset: 3px; } .wrap { max-width: 760px; margin: 0 auto; padding: 0 22px; }
  nav { border-bottom: 1px solid var(--line); } nav .wrap { display: flex; align-items: center; height: 64px; }
  .brand { display: flex; align-items: center; gap: 10px; font: 800 19px var(--display); color: var(--text); text-decoration: none; } .brand svg { width: 30px; height: 30px; }
  nav .lang { margin-left: auto; padding: 8px 0 8px 16px; }
  h1 { font: 800 clamp(34px, 6vw, 52px)/1.05 var(--display); letter-spacing: -.03em; margin: 48px 0 10px; text-wrap: balance; }
  h2 { font: 700 24px/1.2 var(--display); letter-spacing: -.01em; margin: 40px 0 8px; }
  p, ul { margin: 0 0 14px; color: var(--soft); } ul { padding-left: 22px; } li { margin-bottom: 7px; } b { color: var(--text); }
  .date { color: var(--muted); font-size: 15px; }
  .box { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 22px; margin: 22px 0; } .box > :last-child { margin-bottom: 0; }
  label { display: block; font-weight: 600; margin-bottom: 6px; }
  input { width: 100%; font: inherit; color: var(--text); background: var(--bg); border: 1px solid rgba(255,255,255,.35); border-radius: 12px; padding: 12px 14px; }
  button { font: 600 16px 'Instrument Sans', system-ui, sans-serif; border: 0; border-radius: 12px; padding: 14px 20px; margin-top: 14px; background: var(--mint); color: var(--ink); cursor: pointer; }
  button.danger { background: var(--coral); color: #2a0b07; } button:disabled { opacity: .6; cursor: default; }
  :focus-visible { outline: 3px solid var(--mint); outline-offset: 2px; }
  #msg { margin: 14px 0 0; color: var(--text); } #msg:empty { display: none; } #msg.bad { color: var(--coral); }
  footer { margin-top: 56px; padding: 32px 0; color: var(--muted); font-size: 14px; border-top: 1px solid var(--line); }`;

function shell(lang, kind, { LOGO, SITE }, { title, description, body }) {
  const T = (pl, en) => (lang === 'en' ? en : pl);
  const up = lang === 'en' ? '../../' : '../';
  const other = lang === 'en' ? 'pl' : 'en';
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — SplitFree</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#0F1B17">
<link rel="alternate" hreflang="pl" href="${SITE}${LEGAL[kind].pl}">
<link rel="alternate" hreflang="en" href="${SITE}${LEGAL[kind].en}">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Instrument+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>${CSS}
</style>
</head>
<body>
<nav><div class="wrap"><a class="brand" href="../">${LOGO}SplitFree</a><a class="lang" hreflang="${other}" href="${up}${LEGAL[kind][other]}">${T('English', 'Polski')}</a></div></nav>
<main class="wrap">
${body}
</main>
<footer><div class="wrap">SplitFree · DavIT Futures, Dawid Domagała · <a href="${up}${LEGAL.privacy[lang]}">${T('Polityka prywatności', 'Privacy policy')}</a> · <a href="${up}${LEGAL.del[lang]}">${T('Usuwanie konta', 'Delete account')}</a></div></footer>
</body>
</html>
`;
}

export function privacyPage(lang, ctx) {
  const del = lang === 'en' ? '../delete-account/' : '../usun-konto/';
  const pl = `<h1>Polityka prywatności aplikacji SplitFree</h1>
<p class="date">Obowiązuje od ${UPDATED.pl}</p>
<div class="box"><p><b>W skrócie:</b> bez konta twoje grupy i wydatki zostają w telefonie. Do chmury trafiają dopiero grupy, które udostępnisz po zalogowaniu, i widzą je tylko osoby, które do nich dołączyły. Nie ma reklam, nie sprzedajemy danych i nie profilujemy.</p></div>
<h2>Kto odpowiada za dane</h2>
<p>Administratorem danych jest DavIT Futures, Dawid Domagała, ul. Ścinawska 30/8, 53-629 Wrocław. W sprawach prywatności pisz na ${mailto}.</p>
<h2>Jakie dane i po co</h2>
<ul>
<li><b>Dane w telefonie.</b> Grupy, osoby, wydatki, notatki i ustawienia są zapisane na twoim urządzeniu. Nie mamy do nich dostępu, dopóki nie udostępnisz grupy w chmurze.</li>
<li><b>Konto (nieobowiązkowe).</b> Adres e-mail i losowy identyfikator konta, żeby cię zalogować i połączyć ze wspólnymi grupami. Gdy logujesz się przez Google, dostajemy od Google także imię i nazwisko oraz adres zdjęcia z twojego konta Google. Zapisują się przy koncie, ale aplikacja ich nie używa ani nikomu nie pokazuje. Nie widzimy twojego hasła ani innych danych z konta Google.</li>
<li><b>Grupy udostępnione w chmurze.</b> Nazwa grupy, imiona lub pseudonimy osób, wydatki i spłaty (nazwa, kwota, waluta, data, kategoria, notatka, kto płacił i za kogo), żeby każdy w grupie widział to samo. Wpisuj tylko to, co może zobaczyć cała grupa.</li>
<li><b>Dane techniczne aktualizacji.</b> Aplikacja sprawdza, czy jest nowa wersja. Wysyła wtedy losowy identyfikator instalacji, wersję aplikacji i systemu, a po nieudanej aktualizacji także opis błędu.</li>
<li><b>Kursy walut.</b> Przy wydatku w innej walucie aplikacja pyta o kurs. Wysyła waluty i datę, nigdy kwotę ani nazwę wydatku.</li>
<li><b>Adres IP.</b> Jak przy każdym połączeniu z internetem, widzą go serwery, z którymi łączy się aplikacja, i mogą go krótko przechowywać w dziennikach dla bezpieczeństwa.</li>
</ul>
<p>Aplikacja nie prosi o dostęp do lokalizacji, kontaktów, zdjęć, aparatu ani mikrofonu. Nie wykonuje przelewów i nie prosi o numery kart ani kont.</p>
<h2>Podstawa prawna</h2>
<p>Konto i wspólne grupy: wykonanie umowy, czyli działanie usługi, o którą prosisz (art. 6 ust. 1 lit. b RODO). Bezpieczeństwo, naprawa błędów i dostarczanie aktualizacji oraz dane osób dopisanych do grupy przez innych: nasz prawnie uzasadniony interes i interes użytkowników, którzy razem się rozliczają (art. 6 ust. 1 lit. f RODO). Podanie e-maila jest dobrowolne, ale bez niego nie da się korzystać ze wspólnych grup.</p>
<h2>Kto dostaje dane</h2>
<ul>
<li><b>Osoby w twojej wspólnej grupie</b> widzą jej zawartość. Kto ma link lub kod zaproszenia, może dołączyć, więc wysyłaj go tylko znajomym.</li>
<li><b>Supabase</b> przechowuje konta i wspólne grupy w naszym imieniu, na serwerach w Unii Europejskiej (Irlandia).</li>
<li><b>Google</b> potwierdza, kim jesteś, jeśli logujesz się przez Google, i wie wtedy, że używasz SplitFree.</li>
<li><b>Dostawca poczty</b> dostarcza e-maile z linkiem do logowania.</li>
<li><b>Expo (650 Industries, USA)</b> dostarcza aktualizacje aplikacji.</li>
<li><b>GitHub (USA)</b> udostępnia tę stronę i listę wersji, a <b>Google</b> czcionki na tej stronie.</li>
<li><b>Coinbase i Frankfurter</b> podają kursy walut.</li>
</ul>
<p>Część tych firm działa poza Europejskim Obszarem Gospodarczym. Przekazywanie danych opiera się wtedy na decyzji Komisji Europejskiej o odpowiednim poziomie ochrony albo na standardowych klauzulach umownych. Danych nie sprzedajemy i nie przekazujemy do celów reklamowych.</p>
<h2>Bezpieczeństwo</h2>
<p>Połączenia są szyfrowane (HTTPS). Baza danych przy każdym odczycie i zapisie sprawdza, czy konto należy do grupy. Nie ma haseł, które mogłyby wyciec: logujesz się przez Google albo jednorazowym linkiem.</p>
<h2 id="usuwanie">Jak długo i jak usunąć dane</h2>
<p>Dane w chmurze trzymamy, dopóki masz konto. Konto usuniesz w aplikacji (<b>Więcej → Konto i synchronizacja → Usuń konto</b>) albo <a href="${del}">na stronie, bez aplikacji</a>. Wtedy:</p>
<ul>
<li>od razu znika konto z adresem e-mail oraz grupy, do których nikt inny nie dołączył,</li>
<li>w grupach, do których dołączyli inni, zostają wydatki i salda, bo są też ich rozliczeniem, ale bez twojego imienia i bez powiązania z twoim kontem. Treść, którą wpisałeś lub wpisałaś w nazwach i notatkach, zostaje, więc wcześniej usuń z niej to, co chcesz zabrać,</li>
<li>dane, które nigdy nie trafiły do chmury, zostają w telefonie. Usuniesz je, odinstalowując aplikację.</li>
</ul>
<p>Wydatek usunięty we wspólnej grupie znika z aplikacji, a z serwera razem z całą grupą.</p>
<h2>Twoje prawa</h2>
<p>Możesz poprosić o dostęp do danych, ich kopię, poprawienie, usunięcie, ograniczenie przetwarzania lub przeniesienie, a także wnieść sprzeciw. Napisz na ${mailto}. Dotyczy to też osób dopisanych do grupy bez konta. Masz prawo złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych (uodo.gov.pl).</p>
<h2>Dzieci</h2>
<p>Konto jest dla osób, które mają co najmniej 16 lat. Aplikacja nie jest kierowana do dzieci.</p>
<h2>Zmiany</h2>
<p>Gdy polityka się zmieni, opublikujemy nową wersję na tej stronie i zmienimy datę u góry. O istotnych zmianach poinformujemy w aplikacji.</p>`;
  const en = `<h1>SplitFree privacy policy</h1>
<p class="date">Effective from ${UPDATED.en}</p>
<div class="box"><p><b>In short:</b> without an account, your groups and expenses stay on your phone. Only groups you share after signing in go to the cloud, and only people who joined them can see them. There are no ads, we do not sell data and we do not profile you.</p></div>
<h2>Who is responsible</h2>
<p>The data controller is DavIT Futures, Dawid Domagała, ul. Ścinawska 30/8, 53-629 Wrocław, Poland. For anything about privacy, write to ${mailto}.</p>
<h2>What data and why</h2>
<ul>
<li><b>Data on your phone.</b> Groups, people, expenses, notes and settings are stored on your device. We cannot see them unless you share a group in the cloud.</li>
<li><b>Account (optional).</b> Your e-mail address and a random account identifier, to sign you in and connect you with shared groups. When you sign in with Google, we also receive your name and the address of your profile picture from Google. They are stored with the account, but the app does not use them or show them to anyone. We never see your password or other data in your Google account.</li>
<li><b>Groups shared in the cloud.</b> The group's name, people's names or nicknames, expenses and payments (title, amount, currency, date, category, note, who paid and for whom), so that everyone in the group sees the same. Only enter what the whole group may see.</li>
<li><b>Technical data for updates.</b> The app checks whether there is a new version. It then sends a random installation identifier, the app and system version and, after a failed update, a description of the error.</li>
<li><b>Exchange rates.</b> For an expense in another currency the app asks for the rate. It sends the currencies and the date, never the amount or the title of the expense.</li>
<li><b>IP address.</b> As with any internet connection, the servers the app talks to see it and may keep it briefly in security logs.</li>
</ul>
<p>The app does not ask for access to your location, contacts, photos, camera or microphone. It does not move money and never asks for card or bank account numbers.</p>
<h2>Legal basis</h2>
<p>Account and shared groups: performing a contract, that is, running the service you ask for (Art. 6(1)(b) GDPR). Security, fixing errors, delivering updates, and the data of people added to a group by others: our legitimate interest and that of users who settle up together (Art. 6(1)(f) GDPR). Giving your e-mail is voluntary, but shared groups do not work without it.</p>
<h2>Who receives data</h2>
<ul>
<li><b>People in your shared group</b> see its contents. Anyone with the invite link or code can join, so send it only to friends.</li>
<li><b>Supabase</b> stores accounts and shared groups on our behalf, on servers in the European Union (Ireland).</li>
<li><b>Google</b> confirms who you are if you sign in with Google, and then knows that you use SplitFree.</li>
<li><b>An e-mail provider</b> delivers the messages with the sign-in link.</li>
<li><b>Expo (650 Industries, USA)</b> delivers app updates.</li>
<li><b>GitHub (USA)</b> hosts this website and the list of versions, and <b>Google</b> serves the fonts on this website.</li>
<li><b>Coinbase and Frankfurter</b> provide exchange rates.</li>
</ul>
<p>Some of these companies operate outside the European Economic Area. Transfers then rely on a European Commission adequacy decision or on standard contractual clauses. We do not sell data or pass it on for advertising.</p>
<h2>Security</h2>
<p>Connections are encrypted (HTTPS). On every read and write the database checks that the account belongs to the group. There are no passwords to leak: you sign in with Google or a one-time link.</p>
<h2 id="deletion">How long we keep data and how to delete it</h2>
<p>We keep cloud data for as long as you have an account. Delete the account in the app (<b>More → Account and sync → Delete account</b>) or <a href="${del}">on the website, without the app</a>. Then:</p>
<ul>
<li>the account with its e-mail address, and groups nobody else joined, are removed at once,</li>
<li>in groups other people joined, expenses and balances stay, because they are those people's records too, but without your name and without a link to your account. Text you typed in titles and notes stays, so remove anything you want to take with you first,</li>
<li>data that never went to the cloud stays on your phone. Uninstall the app to remove it.</li>
</ul>
<p>An expense deleted in a shared group disappears from the app, and from the server together with the whole group.</p>
<h2>Your rights</h2>
<p>You can ask for access to your data, a copy, correction, deletion, restriction or portability, and you can object to processing. Write to ${mailto}. This also applies to people added to a group without an account. You have the right to complain to a data protection authority, in Poland the President of the Personal Data Protection Office (uodo.gov.pl).</p>
<h2>Children</h2>
<p>Accounts are for people aged 16 or over. The app is not directed at children.</p>
<h2>Changes</h2>
<p>When this policy changes, we will publish the new version on this page and change the date at the top. We will announce important changes in the app.</p>`;
  return shell(lang, 'privacy', ctx, {
    title: lang === 'en' ? 'Privacy policy' : 'Polityka prywatności',
    description: lang === 'en' ? 'What data the SplitFree app uses, why, who receives it and how to delete it.' : 'Jakich danych używa aplikacja SplitFree, po co, kto je dostaje i jak je usunąć.',
    body: lang === 'en' ? en : pl,
  });
}

/** Signs in with a one-time link that comes back to this page, then calls delete_my_account(). */
export function deletePage(lang, ctx) {
  const T = (pl, en) => (lang === 'en' ? en : pl);
  const { url, publishableKey } = ctx.cloud;
  const subject = encodeURIComponent(T('Usunięcie konta SplitFree', 'Delete my SplitFree account'));
  const TXT = {
    sending: T('Wysyłam…', 'Sending…'),
    sent: T('Jeśli ten adres ma konto w SplitFree, za chwilę przyjdzie e-mail z linkiem. Link wróci na tę stronę, gdzie potwierdzisz usunięcie. Nie przyszedł? Zajrzyj do spamu albo napisz do nas.', 'If this address has a SplitFree account, an e-mail with a link will arrive shortly. The link brings you back here to confirm. Nothing came? Check your spam folder or write to us.'),
    fail: T('Nie udało się. Spróbuj za chwilę albo napisz do nas na davit.futures@gmail.com.', 'That did not work. Try again in a moment or write to us at davit.futures@gmail.com.'),
    expired: T('Link wygasł albo został już użyty. Wyślij nowy.', 'The link has expired or was already used. Send a new one.'),
    deleting: T('Usuwam…', 'Deleting…'),
    done: T('Konto usunięte. Możesz też odinstalować aplikację, żeby usunąć dane z telefonu.', 'Account deleted. You can also uninstall the app to remove the data from your phone.'),
  };
  const body = `<h1>${T('Usuń konto SplitFree', 'Delete your SplitFree account')}</h1>
<p>${T('Tutaj usuniesz konto w aplikacji SplitFree (DavIT Futures) razem z danymi, także bez aplikacji.', 'Delete your account in the SplitFree app (DavIT Futures) and its data here, even without the app.')}</p>
<div class="box">
  <form id="ask">
    <label for="email">${T('E-mail konta', 'Account e-mail')}</label>
    <input id="email" type="email" autocomplete="email" required>
    <button id="send">${T('Wyślij link do usunięcia konta', 'Send a link to delete the account')}</button>
  </form>
  <div id="confirm" hidden>
    <p>${T('Konto', 'Account')}: <b id="who"></b></p>
    <p>${T('Tego nie da się cofnąć.', 'This cannot be undone.')}</p>
    <button id="delete" class="danger">${T('Usuń konto na zawsze', 'Delete account for good')}</button>
  </div>
  <p id="msg" role="status"></p>
  <noscript><p>${T('Bez JavaScriptu napisz do nas, adres jest niżej.', 'Without JavaScript, write to us at the address below.')}</p></noscript>
</div>
<h2>${T('Wolisz e-mail?', 'Prefer e-mail?')}</h2>
<p>${T('Napisz z adresu, którym się logujesz, na', 'Write from the address you sign in with to')} <a href="mailto:${MAIL}?subject=${subject}">${MAIL}</a>. ${T('Usuniemy konto najpóźniej w ciągu 30 dni i odpiszemy.', 'We will delete the account within 30 days at the latest and reply to you.')}</p>
<h2>${T('Masz aplikację?', 'Have the app?')}</h2>
<p>${T('Otwórz <b>Więcej → Konto i synchronizacja → Usuń konto</b>.', 'Open <b>More → Account and sync → Delete account</b>.')}</p>
<h2>${T('Co zniknie, a co zostanie', 'What goes and what stays')}</h2>
<ul>
<li><b>${T('Znika od razu:', 'Removed at once:')}</b> ${T('konto z adresem e-mail, grupy w chmurze, do których nikt inny nie dołączył, i twoje imię we wspólnych grupach.', 'the account with its e-mail address, cloud groups nobody else joined, and your name in shared groups.')}</li>
<li><b>${T('Zostaje:', 'Stays:')}</b> ${T('wydatki i salda w grupach, do których dołączyli inni, bo są też ich rozliczeniem. Nie są już powiązane z tobą.', 'expenses and balances in groups other people joined, because they are their records too. They are no longer linked to you.')}</li>
<li><b>${T('W telefonie:', 'On your phone:')}</b> ${T('dane zapisane w aplikacji usuniesz, odinstalowując ją.', 'uninstall the app to remove the data stored in it.')}</li>
</ul>
<p>${T('Więcej w', 'More in the')} <a href="${T('../prywatnosc/', '../privacy/')}">${T('polityce prywatności', 'privacy policy')}</a>.</p>
<script>
(function () {
  var URL_ = ${JSON.stringify(url)}, KEY = ${JSON.stringify(publishableKey)}, TXT = ${JSON.stringify(TXT)};
  var $ = function (id) { return document.getElementById(id); };
  function say(text, bad) { $('msg').textContent = text; $('msg').className = bad ? 'bad' : ''; }
  function call(path, token, body) {
    var headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(URL_ + path, { method: body ? 'POST' : 'GET', headers: headers, body: body && JSON.stringify(body) });
  }
  var hash = new URLSearchParams(location.hash.slice(1)), token = hash.get('access_token');
  if (location.hash) history.replaceState(null, '', location.pathname); // keep the sign-in out of the address and history
  if (hash.get('error_description')) say(TXT.expired, true);
  if (token) {
    call('/auth/v1/user', token).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (u) {
      $('who').textContent = u.email; $('ask').hidden = true; $('confirm').hidden = false;
    }).catch(function () { say(TXT.expired, true); });
  }
  $('ask').addEventListener('submit', function (e) {
    e.preventDefault(); $('send').disabled = true; say(TXT.sending);
    call('/auth/v1/otp?redirect_to=' + encodeURIComponent(location.origin + location.pathname), null, { email: $('email').value.trim(), create_user: false })
      // An unknown address (422) gets the same answer, so nobody can check who has an account.
      .then(function (r) { if (r.ok || r.status === 422) say(TXT.sent); else throw 0; })
      .catch(function () { say(TXT.fail, true); })
      .then(function () { $('send').disabled = false; });
  });
  $('delete').addEventListener('click', function () {
    $('delete').disabled = true; say(TXT.deleting);
    call('/rest/v1/rpc/delete_my_account', token, {}).then(function (r) { if (!r.ok) throw 0; $('confirm').hidden = true; say(TXT.done); })
      .catch(function () { $('delete').disabled = false; say(TXT.fail, true); });
  });
})();
</script>`;
  return shell(lang, 'del', ctx, {
    title: T('Usuwanie konta', 'Delete account'),
    description: T('Usuń konto SplitFree i jego dane, także bez aplikacji.', 'Delete your SplitFree account and its data, even without the app.'),
    body,
  });
}
