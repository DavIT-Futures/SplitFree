#!/usr/bin/env node
/**
 * Builds the project website (GitHub Pages) into site/, like SafetyStop's:
 * features, how it works, and the version history from src/data/changelog.json
 * with every git commit grouped under the release that shipped it.
 * Polish at /, English at /en/, group invite landing page at /join/?c=CODE.
 *
 *   node scripts/build_site.mjs [outDir]
 */
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { copyShots, proofsPage } from './site_proofs.mjs';

const OUT = process.argv[2] ?? 'site';
const REPO = 'https://github.com/DavIT-Futures/SplitFree';
const SITE = 'https://davit-futures.github.io/SplitFree/';
const APK = `${REPO}/releases/latest/download/SplitFree.apk`;

const changelog = JSON.parse(readFileSync('src/data/changelog.json', 'utf8'));
const latestBuild = changelog.releases.find((r) => r.kind === 'build');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = {
  pl: ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

// ---- Commits, grouped by release -------------------------------------------
let commits = [];
try {
  commits = execSync("git log --reverse --format='%H%x09%h%x09%ad%x09%an%x09%s' --date=format:'%Y-%m-%d %H:%M'", { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, short, when, author, subject] = line.split('\t');
      return { hash, short, when, author, subject };
    });
} catch {
  console.warn('git log unavailable: building without commits');
}

const releases = changelog.releases.map((r) => ({ ...r, gitCommits: [] }));
const byShort = new Map();
for (const r of releases) for (const c of r.commits) byShort.set(c, r);
const newest = releases.find((r) => r.version === changelog.current) ?? releases[0];
let lastAssigned = null;
for (const c of commits) {
  const r = byShort.get(c.short) ?? [...byShort.entries()].find(([k]) => c.hash.startsWith(k))?.[1];
  if (r) {
    r.gitCommits.push(c);
    lastAssigned = r;
  } else {
    // Not listed yet: belongs to the release in progress (newest).
    (lastAssigned && releases.indexOf(lastAssigned) < releases.indexOf(newest) ? lastAssigned : newest).gitCommits.push(c);
  }
}

const TAGS = /\s*\[(build|update|release|supabase)\]/g;
const clean = (subject) => subject.replace(TAGS, '');

/** 123456 → "1 234,56 PLN" (pl) / "1,234.56 PLN" (en); cur '' leaves the currency out. */
function siteMoney(lang) {
  return (minor, cur = 'PLN') => {
    const s = (Math.abs(minor) / 100).toFixed(2);
    const [w, f] = s.split('.');
    const whole = w.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'pl' ? ' ' : ',');
    return `${minor < 0 ? '−' : ''}${whole}${lang === 'pl' ? ',' : '.'}${f}${cur ? ` ${cur}` : ''}`;
  };
}

const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14B8A6"/><stop offset=".55" stop-color="#3DDC97"/><stop offset="1" stop-color="#FCD34D"/></linearGradient><radialGradient id="gold" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".45" stop-color="#FBBF24"/><stop offset="1" stop-color="#D97706"/></radialGradient><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E7490"/><stop offset="1" stop-color="#0F1B17"/></linearGradient></defs><clipPath id="r"><rect width="1024" height="1024" rx="224"/></clipPath><g clip-path="url(#r)"><rect width="1024" height="1024" fill="url(#sky)"/><circle cx="420" cy="470" r="210" fill="url(#gold)"/><circle cx="420" cy="470" r="168" fill="none" stroke="#B9770E" stroke-width="12.6" opacity=".55"/><text x="420" y="545.6" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="220.5" fill="#8A4F05">$</text><path d="M0 700 C 170 660, 340 740, 512 700 S 860 660, 1024 700 L1024 1024 L0 1024 Z" fill="url(#sea)"/><path d="M0 760 C 170 725, 340 800, 512 760 S 860 725, 1024 760" fill="none" stroke="#99F6E4" stroke-width="14" opacity=".55"/><path d="M120 820 C 260 795, 380 850, 512 820 S 780 795, 904 820" fill="none" stroke="#99F6E4" stroke-width="10" opacity=".35"/><path d="M455 805 Q 585 715 720 805 Z" fill="#FCD34D"/><g fill="#0F1B17" opacity="1" transform="translate(512 512) scale(.88) translate(-532 -512)"> <path d="M598 820 C 610 700, 640 590, 700 470 L 716 478 C 662 596, 634 704, 626 820 Z"/> <path d="M706 470 C 650 420, 560 410, 490 450 C 560 440, 625 450, 700 486 Z"/> <path d="M706 470 C 690 400, 640 350, 560 340 C 625 370, 665 410, 694 482 Z"/> <path d="M706 470 C 740 400, 800 370, 870 380 C 805 395, 760 430, 718 486 Z"/> <path d="M706 470 C 780 450, 850 480, 890 540 C 840 505, 780 490, 714 490 Z"/> <path d="M706 470 C 720 410, 710 360, 680 320 C 735 360, 745 420, 716 484 Z"/></g></g></svg>`;

/** The whole page in one language ('pl' at /, 'en' at /en/). */
function page(lang) {
  const T = (pl, en) => (lang === 'en' ? en : pl);
  const base = lang === 'en' ? '../' : '';
  const date = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${MONTHS[lang][m - 1]} ${y}`;
  };
  const money = (minor, cur = 'PLN') => {
    const s = (Math.abs(minor) / 100).toFixed(2);
    const [w, f] = s.split('.');
    const whole = w.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'pl' ? ' ' : ',');
    return `${minor < 0 ? '−' : ''}${whole}${lang === 'pl' ? ',' : '.'}${f} ${cur}`;
  };
  const tagLabel = (subject) => {
    const tags = [];
    if (subject.includes('[build]')) tags.push('<span class="tag build">build APK</span>');
    if (subject.includes('[update]')) tags.push(`<span class="tag update">${T('aktualizacja', 'update')}</span>`);
    if (subject.includes('[supabase]')) tags.push(`<span class="tag cloud">${T('chmura', 'cloud')}</span>`);
    return tags.join('');
  };

  // ---- Features ----------------------------------------------------------
  const ICONS = {
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><circle cx="17" cy="9" r="2.8"/><path d="M15.5 14.2A5.5 5.5 0 0121.5 20"/>',
    split: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 12l6.4-6.4"/>',
    arrows: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    offline: '<path d="M2 8.5a15 15 0 0120 0M5.5 12a10 10 0 0113 0M9 15.5a5 5 0 016 0"/><circle cx="12" cy="19" r="1"/><path d="M3 3l18 18"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1.2-1.7-2-3-2-1.9 0-3 1-3 2.3 0 3 6 1.6 6 4.5 0 1.4-1.3 2.4-3 2.4-1.5 0-2.7-.8-3.1-2M12 6v1.5M12 16.7v1.3"/>',
    lang: '<path d="M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c0 4-3 7-6 8"/><path d="M13 21l4-10 4 10M14.5 17.5h5"/>',
    cloud: '<path d="M7 18a5 5 0 01-.5-10A6 6 0 0118 9a4.5 4.5 0 01-1 9H7z"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    pie: '<path d="M12 3v9h9a9 9 0 11-9-9z"/><path d="M15 3.5A9 9 0 0120.5 9H15z"/>',
    receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>',
    update: '<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>',
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>`;
  const NOW = [
    ['people', T('Grupy na wszystko', 'Groups for everything'), T('Wyjazd, mieszkanie, wspólny prezent. Każda grupa ma swoje osoby i walutę.', 'A trip, a shared flat, a group gift. Every group has its own people and currency.')],
    ['split', T('Podział co do grosza', 'Split to the cent'), T('Po równo, procentowo albo dowolnymi kwotami. Grosze z zaokrąglenia rozkładają się uczciwie, suma zawsze się zgadza.', 'Equally, by percent or by exact amounts. Rounding cents are spread fairly and the total always adds up.')],
    ['arrows', T('Kto komu ile', 'Who pays whom'), T('Udowodnione minimum przelewów, żeby wszyscy wyszli na zero. Spłatę zapisujesz jednym dotknięciem.', 'The proven minimum of transfers to get everybody to zero. Record a payment with one tap.')],
    ['offline', T('Działa offline', 'Works offline'), T('Dane są w telefonie. Wydatek dopiszesz w górach, na łodzi i w samolocie.', 'Your data lives on the phone. Add an expense in the mountains, on a boat or on a plane.')],
    ['cloud', T('Wspólne grupy w chmurze', 'Shared groups in the cloud'), T('Logowanie linkiem z e-maila, bez hasła. Każdy dopisuje wydatki u siebie, a salda zgadzają się na wszystkich telefonach, także po powrocie z miejsca bez zasięgu.', 'Sign in with a link from e-mail, no password. Everyone adds expenses on their own phone and the balances match on every phone, also after coming back from a place without signal.')],
    ['link', T('Zaproszenia linkiem lub kodem', 'Invite by link or code'), T('Wyślij link albo 8-znakowy kod, znajomy dołącza i wskazuje, kim jest w grupie. Grupę widzą tylko osoby z zaproszeniem.', 'Send a link or an 8-character code; a friend joins and picks who they are in the group. Only invited people can see the group.')],
    ['pie', T('Edycja, kategorie, udziały', 'Edits, categories, shares'), T('Zmieniasz każdy wydatek, dzielisz też w udziałach (2 noce i 1 noc), a kategoria podpowiada się sama z nazwy. Na ekranie grupy widać, na co poszły pieniądze.', 'Change any expense, split by shares too (2 nights and 1 night), and the category is suggested from the title. The group screen shows where the money went.')],
    ['globe', T('Wiele walut', 'Multiple currencies'), T('Wydatek w euro, forintach czy dolarach w grupie liczonej w złotych. Kurs pobiera się sam: bieżący rynkowy dla dzisiejszych wydatków, a dla starszych kurs banków centralnych z tego dnia (bez internetu: ostatni zapisany). Możesz też wpisać kurs z wyciągu. Salda i rozliczenie w walucie grupy, co do grosza.', 'An expense in euro, forints or dollars in a group that counts in złoty. The rate is fetched for you: the current market rate for today’s expenses, the central-bank rate of that day for older ones (offline: the last saved one). Or type the rate from your bank statement. Balances and settling up in the group’s currency, to the cent.')],
    ['coin', T('Za darmo, bez limitów', 'Free, no limits'), T('Bez reklam, bez limitu wydatków dziennie, bez płatnej wersji „Pro”.', 'No ads, no daily expense limit, no paid "Pro" tier.')],
    ['lang', T('Polski i angielski', 'Polish and English'), T('Język i motyw (jasny, ciemny, jak w telefonie) zmieniasz w Więcej.', 'Change the language and theme (light, dark, like the phone) in More.')],
  ];
  const NEXT = [
    ['receipt', T('Zdjęcia paragonów', 'Receipt photos'), T('Zdjęcie paragonu przy wydatku, widoczne dla całej grupy.', 'A receipt photo on each expense, visible to the whole group.')],
    ['update', T('Eksport i statystyki', 'Export and statistics'), T('CSV, PDF i wykresy: na co poszły pieniądze.', 'CSV, PDF and charts: where the money went.')],
  ];
  const cards = (list, soon) =>
    list.map(([k, t, d], i) => `<div class="feat${soon ? ' soon' : ''}"><div class="fi">${icon(k)}<span>${soon ? T('w drodze', 'coming') : String(i + 1).padStart(2, '0')}</span></div><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('\n');

  // ---- Hero receipt: a real split, computed here ---------------------------
  const people = [T('Ty', 'You'), 'Ania', 'Bartek', 'Kasia'];
  const items = [
    [T('Nocleg, 3 noce', 'Stay, 3 nights'), 0, 144000],
    [T('Paliwo', 'Fuel'), 1, 38750],
    [T('Zakupy', 'Groceries'), 2, 21390],
    [T('Kolacja', 'Dinner'), 3, 31260],
  ];
  const total = items.reduce((a, [, , v]) => a + v, 0);
  const each = Math.floor(total / people.length);
  const bal = people.map((_, i) => items.filter(([, p]) => p === i).reduce((a, [, , v]) => a + v, 0) - each - (i < total % people.length ? 1 : 0));
  const debt = bal.map((v, i) => ({ i, v }));
  const transfers = [];
  for (;;) {
    const d = debt.filter((x) => x.v < 0).sort((a, b) => a.v - b.v)[0];
    const c = debt.filter((x) => x.v > 0).sort((a, b) => b.v - a.v)[0];
    if (!d || !c) break;
    const amt = Math.min(-d.v, c.v);
    transfers.push([d.i, c.i, amt]);
    d.v += amt;
    c.v -= amt;
  }
  const receipt = `<div class="receipt" aria-hidden="true">
    <div class="rc-head"><b>${T('Chorwacja 2027', 'Croatia 2027')}</b><span>4 ${T('osoby', 'people')} · PLN</span></div>
    ${items.map(([t, p, v], i) => `<div class="rc-line" style="--d:${i * 0.12 + 0.2}s"><span>${esc(t)}<small>${T('płacił(a)', 'paid by')} ${esc(people[p])}</small></span><b>${money(v)}</b></div>`).join('')}
    <div class="rc-total"><span>${T('Razem', 'Total')}</span><b>${money(total)}</b></div>
    <div class="rc-cut"></div>
    <div class="rc-sub">${T('Jak się rozliczyć', 'How to settle up')}</div>
    ${transfers.map(([f, t, v], i) => `<div class="rc-pay" style="--d:${i * 0.15 + 1}s"><span>${esc(people[f])} <i>→</i> ${esc(people[t])}</span><b>${money(v)}</b></div>`).join('')}
  </div>`;

  // ---- Versions ------------------------------------------------------------
  const releaseItems = releases.map((r) => {
    const kind = r.kind === 'build' ? `<span class="tag build">${T('nowy APK', 'new APK')}${r.build ? ` · build ${r.build}` : ''}</span>` : `<span class="tag update">${T('aktualizacja w tle', 'background update')}</span>`;
    const current = r.version === changelog.current ? `<span class="tag current">${T('aktualna', 'current')}</span>` : '';
    const title = lang === 'en' && r.title_en ? r.title_en : r.title;
    const features = lang === 'en' && r.features_en ? r.features_en : r.features;
    const n = r.gitCommits.length;
    const commitList = n
      ? `<details><summary>${n} ${lang === 'en' ? (n === 1 ? 'commit' : 'commits') : n === 1 ? 'commit' : n < 5 ? 'commity' : 'commitów'}</summary><ul class="commits">${r.gitCommits
          .slice()
          .reverse()
          .map((c) => `<li><a href="${REPO}/commit/${c.hash}"><code>${c.short}</code></a> <span class="when">${esc(c.when)}</span> ${esc(clean(c.subject))} ${tagLabel(c.subject)}${c.author.includes('[bot]') ? '<span class="tag bot">bot</span>' : ''}</li>`)
          .join('')}</ul></details>`
      : '';
    return `<article class="release" id="v${esc(r.version)}"><div class="dot"></div>
    <div class="rhead"><h3>${esc(r.version)}</h3>${kind}${current}<span class="rdate">${date(r.date)}</span></div>
    <p class="rtitle">${esc(title)}</p>
    <ul class="rfeat">${features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    ${commitList}
  </article>`;
  });
  const SHOWN = 6;
  const releaseHtml =
    releaseItems.slice(0, SHOWN).join('\n') +
    (releaseItems.length > SHOWN ? `<details class="older"><summary>${T(`Starsze wersje (${releaseItems.length - SHOWN})`, `Older versions (${releaseItems.length - SHOWN})`)}</summary>${releaseItems.slice(SHOWN).join('\n')}</details>` : '');

  const other = lang === 'en' ? '../' : 'en/';
  const dl = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${T('SplitFree — darmowy podział wydatków ze znajomymi', 'SplitFree — free expense splitting with friends')}</title>
<meta name="description" content="${T('Darmowa aplikacja na Androida do dzielenia wydatków w grupie: wyjazdy, mieszkanie, prezenty. Bez reklam i bez limitów, działa offline. Open source.', 'A free Android app for splitting expenses in a group: trips, a shared flat, gifts. No ads, no limits, works offline. Open source.')}">
<meta name="theme-color" content="#0F1B17">
<link rel="alternate" hreflang="pl" href="${SITE}">
<link rel="alternate" hreflang="en" href="${SITE}en/">
<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=JetBrains+Mono:wght@400;600;800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root { --bg:#0F1B17; --bg2:#13231D; --panel:#16261F; --text:#EEF7F2; --soft:rgba(232,245,238,.78); --muted:rgba(214,236,224,.55); --line:rgba(255,255,255,.12);
    --mint:#3DDC97; --ink:#06261A; --coral:#FF7A6B; --paper:#F6F1E7; --paperInk:#1C2A24;
    --display:'Bricolage Grotesque', Georgia, serif; --mono:'JetBrains Mono', ui-monospace, monospace; }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; background: var(--bg); }
  body { margin: 0; color: var(--text); font: 16px/1.6 'Instrument Sans', system-ui, -apple-system, sans-serif; background: var(--bg); overflow-x: hidden; }
  a { color: var(--mint); text-decoration: underline; text-decoration-color: rgba(61,220,151,.4); text-underline-offset: 3px; }
  a:hover { text-decoration-color: var(--mint); }
  code { font-family: var(--mono); font-size: .88em; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 0 28px; position: relative; }

  nav { position: fixed; inset: 0 0 auto; z-index: 20; transition: background .3s; }
  nav.solid { background: rgba(15,27,23,.86); backdrop-filter: blur(12px); box-shadow: 0 1px 0 var(--line); }
  nav .wrap { display: flex; align-items: center; gap: 24px; height: 64px; }
  .brand { display: flex; align-items: center; gap: 10px; font: 800 19px var(--display); color: var(--text); text-decoration: none; letter-spacing: -.01em; }
  .brand svg { width: 30px; height: 30px; }
  nav .right { margin-left: auto; display: flex; align-items: center; gap: 22px; }
  nav .links { display: flex; gap: 20px; font-size: 14px; }
  nav .links a { color: var(--soft); text-decoration: none; } nav .links a:hover { color: #fff; }
  .lang { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; overflow: hidden; font: 600 12px var(--mono); }
  .lang a, .lang span { padding: 5px 10px; color: var(--soft); text-decoration: none; } .lang span { background: var(--text); color: var(--bg); }

  header.hero { position: relative; overflow: hidden; padding: 132px 0 88px;
    background: radial-gradient(900px 500px at 85% 10%, rgba(61,220,151,.16), transparent 60%), radial-gradient(700px 400px at 0% 100%, rgba(255,122,107,.08), transparent 60%), var(--bg); }
  .grid-bg { position: absolute; inset: 0; pointer-events: none; background-image: linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px); background-size: 48px 48px; opacity: .35; -webkit-mask: radial-gradient(ellipse at 70% 30%, #000, transparent 70%); mask: radial-gradient(ellipse at 70% 30%, #000, transparent 70%); }
  .hero-grid { display: grid; grid-template-columns: 1.25fr .95fr; gap: 56px; align-items: center; position: relative; }
  .kicker { font: 600 13px var(--mono); letter-spacing: .14em; text-transform: uppercase; color: var(--mint); margin: 0 0 18px; display: flex; gap: 10px; align-items: center; }
  .kicker::before { content: ''; width: 28px; height: 2px; background: var(--mint); }
  .hero h1 { font: 800 clamp(44px, 7.2vw, 86px)/.95 var(--display); letter-spacing: -.035em; margin: 0 0 22px; text-wrap: balance; }
  .hero h1 em { font-style: normal; color: var(--mint); }
  .hero h1 s { text-decoration-color: var(--coral); text-decoration-thickness: .08em; color: var(--muted); }
  .lead { font-size: clamp(17px, 2vw, 20px); color: var(--soft); max-width: 600px; margin: 0 0 30px; }
  .cta { display: flex; gap: 12px; flex-wrap: wrap; }
  .btn { display: inline-flex; align-items: center; gap: 10px; padding: 14px 22px; border-radius: 14px; font-weight: 600; font-size: 15px; text-decoration: none; transition: transform .15s; }
  .btn:hover { transform: translateY(-2px); }
  .btn.primary { background: var(--mint); color: var(--ink); box-shadow: 0 10px 30px -10px rgba(61,220,151,.7); }
  .btn.ghost { color: var(--text); border: 1px solid rgba(255,255,255,.25); background: rgba(255,255,255,.04); }
  .btn svg { width: 18px; height: 18px; }
  .facts { display: flex; flex-wrap: wrap; gap: 8px 22px; margin: 34px 0 0; padding: 0; list-style: none; font: 13px var(--mono); color: var(--soft); }
  .facts b { color: var(--text); font-weight: 800; }

  .receipt { justify-self: center; width: min(380px, 100%); background: var(--paper); color: var(--paperInk); padding: 26px 26px 30px; font: 14px/1.4 var(--mono); transform: rotate(2deg); box-shadow: 0 40px 70px -30px rgba(0,0,0,.8);
    -webkit-mask: radial-gradient(circle 7px at 50% 100%, transparent 98%, #000) 0 100% / 18px 100% repeat-x, linear-gradient(#000, #000) top / 100% calc(100% - 7px) no-repeat;
    mask: radial-gradient(circle 7px at 50% 100%, transparent 98%, #000) 0 100% / 18px 100% repeat-x, linear-gradient(#000, #000) top / 100% calc(100% - 7px) no-repeat; }
  .rc-head { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 12px; margin-bottom: 8px; border-bottom: 2px solid var(--paperInk); }
  .rc-head b { font: 800 20px var(--display); letter-spacing: -.01em; } .rc-head span { font-size: 11px; opacity: .6; }
  .rc-line, .rc-pay, .rc-total { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; }
  .rc-line { border-bottom: 1px dashed rgba(28,42,36,.25); opacity: 0; animation: in .5s var(--d) forwards; }
  .rc-line small { display: block; font-size: 10.5px; opacity: .55; }
  .rc-total { font-weight: 800; font-size: 16px; padding-top: 10px; }
  .rc-cut { margin: 12px -26px; border-top: 2px dashed rgba(28,42,36,.4); position: relative; }
  .rc-cut::before { content: '✂'; position: absolute; left: 14px; top: -12px; font-size: 16px; background: var(--paper); padding: 0 4px; }
  .rc-sub { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; opacity: .6; margin-bottom: 4px; }
  .rc-pay { font-weight: 600; opacity: 0; animation: in .5s var(--d) forwards; } .rc-pay i { font-style: normal; color: #12985F; } .rc-pay b { color: #12985F; }
  @keyframes in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

  section { position: relative; padding: 96px 0; }
  section.alt { background: var(--bg2); }
  .label { font: 600 12px var(--mono); letter-spacing: .16em; text-transform: uppercase; color: var(--mint); margin-bottom: 14px; }
  h2 { font: 800 clamp(32px, 4.6vw, 54px)/1 var(--display); letter-spacing: -.03em; margin: 0 0 16px; text-wrap: balance; }
  .sub { color: var(--soft); max-width: 680px; margin: 0 0 44px; font-size: 17px; }
  .note { color: var(--muted); font-size: 14px; }

  .feats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .feat { background: var(--panel); border: 1px solid var(--line); border-radius: 18px; padding: 22px; }
  .feat .fi { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; color: var(--mint); }
  .feat .fi svg { width: 28px; height: 28px; } .feat .fi span { font: 600 12px var(--mono); color: var(--muted); }
  .feat h3 { margin: 0 0 6px; font: 600 21px/1.2 var(--display); letter-spacing: -.01em; }
  .feat p { margin: 0; color: var(--soft); font-size: 15px; }
  .feat.soon { background: transparent; border-style: dashed; } .feat.soon .fi { color: var(--muted); } .feat.soon .fi span { color: var(--coral); }
  h3.group { font: 600 13px var(--mono); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin: 44px 0 16px; }

  .chain { display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; position: relative; padding-top: 30px; }
  .chain::before { content: ''; position: absolute; left: 0; right: 0; top: 8px; border-top: 2px dashed rgba(255,255,255,.25); }
  .node { position: relative; } .node::before { content: ''; position: absolute; top: -29px; left: 0; width: 14px; height: 14px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 0 4px rgba(61,220,151,.2); }
  .node .k { font: 600 11px var(--mono); color: var(--muted); letter-spacing: .1em; }
  .node h4 { margin: 4px 0 6px; font: 600 18px var(--display); } .node p { margin: 0; font-size: 14px; color: var(--soft); }
  .panes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 56px; }
  .pane { border-left: 2px solid var(--line); padding: 2px 0 2px 18px; } .pane h4 { margin: 0 0 6px; font: 600 17px var(--display); }

  .timeline { position: relative; padding-left: 34px; }
  .timeline::before { content: ''; position: absolute; left: 9px; top: 10px; bottom: 10px; width: 2px; background: repeating-linear-gradient(180deg, rgba(255,255,255,.35) 0 8px, transparent 8px 14px); }
  .release { position: relative; padding: 18px 0 22px; border-top: 1px solid var(--line); }
  .release .dot { position: absolute; left: -31px; top: 24px; width: 15px; height: 15px; border-radius: 50%; background: var(--bg); border: 3px solid var(--mint); }
  .rhead { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .rhead h3 { margin: 0; font: 800 26px var(--mono); letter-spacing: -.03em; }
  .rdate { margin-left: auto; color: var(--muted); font: 13px var(--mono); }
  .rtitle { margin: 6px 0 4px; font: 600 19px var(--display); } .rfeat { margin: 0; padding-left: 20px; color: var(--soft); font-size: 15px; }
  .tag { display: inline-block; font: 600 10px var(--mono); padding: 2px 8px; margin-right: 4px; border-radius: 999px; border: 1px solid; text-transform: uppercase; letter-spacing: .06em; vertical-align: middle; }
  .tag.build { color: #9CC9FF; border-color: #9CC9FF; } .tag.update { color: var(--mint); border-color: var(--mint); } .tag.cloud { color: #C9A7FF; border-color: #C9A7FF; }
  .tag.current { color: var(--ink); background: var(--mint); border-color: var(--mint); } .tag.bot { color: var(--muted); border-color: var(--line); }
  details { margin-top: 10px; } summary { cursor: pointer; color: var(--muted); font: 13px var(--mono); }
  .commits { list-style: none; padding: 0; margin: 10px 0 0; font-size: 14px; } .commits li { padding: 6px 0; border-top: 1px dashed var(--line); color: var(--soft); }
  .commits code { color: var(--mint); } .commits a { text-decoration: none; } .when { color: var(--muted); font: 12px var(--mono); margin: 0 6px; }

  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 28px; }
  pre { margin: 0; background: rgba(0,0,0,.3); border: 1px solid var(--line); border-radius: 14px; padding: 20px; overflow-x: auto; font: 14px/1.7 var(--mono); color: var(--soft); }
  .side { border-left: 2px solid var(--line); padding-left: 18px; } .side h4 { margin: 0 0 6px; font: 600 18px var(--display); } .side + .side { margin-top: 26px; }

  #pobierz { background: linear-gradient(180deg, var(--bg2), #0B3A27); }
  .dlgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 56px; align-items: start; }
  .steps { padding: 0; margin: 0; list-style: none; counter-reset: s; }
  .steps li { counter-increment: s; position: relative; padding: 10px 0 10px 44px; border-top: 1px solid var(--line); color: var(--soft); font-size: 15px; }
  .steps li::before { content: counter(s, decimal-leading-zero); position: absolute; left: 0; top: 10px; font: 600 13px var(--mono); color: var(--mint); }

  footer { padding: 56px 0; color: var(--muted); font-size: 13px; background: #0B3A27; border-top: 1px solid var(--line); }
  footer p { margin: 6px 0; } footer b { color: var(--text); } footer a { color: var(--text); }

  @media (max-width: 900px) { .hero-grid, .dlgrid { grid-template-columns: 1fr; } .feats, .panes { grid-template-columns: 1fr 1fr; } .chain { grid-template-columns: 1fr 1fr; gap: 34px 18px; } .chain::before { display: none; } .receipt { transform: none; } }
  @media (max-width: 680px) { nav .links { display: none; } .feats, .panes { grid-template-columns: 1fr; } .rdate { margin-left: 0; width: 100%; } section { padding: 72px 0; } .wrap { padding: 0 20px; } }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } .rc-line, .rc-pay { opacity: 1; } }
</style>
${lang === 'pl' ? `<script>try{var l=localStorage.getItem('lang');if(l==='en'||(!l&&!/^pl/i.test(navigator.language||'')))location.replace('en/'+location.hash)}catch(e){}</script>` : ''}
</head>
<body>
<nav id="nav"><div class="wrap">
  <a class="brand" href="#">${LOGO}SplitFree</a>
  <div class="right">
    <div class="links"><a href="#funkcje">${T('Funkcje', 'Features')}</a><a href="#jak">${T('Jak działa', 'How it works')}</a><a href="#wersje">${T('Wersje', 'Versions')}</a><a href="dowody/">${T('Testy i dowody', 'Tests and proofs')}</a><a href="#pobierz">${T('Pobierz', 'Download')}</a><a href="${REPO}">GitHub</a></div>
    <div class="lang" aria-label="Language">${lang === 'pl' ? '<span>PL</span>' : `<a href="${other}" onclick="try{localStorage.setItem('lang','pl')}catch(e){}">PL</a>`}${lang === 'en' ? '<span>EN</span>' : `<a href="${other}" onclick="try{localStorage.setItem('lang','en')}catch(e){}">EN</a>`}</div>
  </div>
</div></nav>

<header class="hero"><div class="grid-bg"></div><div class="wrap">
  <div class="hero-grid">
    <div>
      <p class="kicker">${T('Podział wydatków · Android', 'Expense splitting · Android')}</p>
      <h1>${T('Kto komu ile, <em>bez</em> <s>abonamentu</s>.', 'Who owes whom, <em>no</em> <s>subscription</s>.')}</h1>
      <p class="lead">${T('SplitFree liczy wspólne wydatki na wyjeździe, w mieszkaniu i przy prezentach. Dopisujesz, kto zapłacił, a aplikacja pokazuje najkrótszą drogę do rozliczenia. Za darmo, bez reklam, bez limitu wydatków dziennie.', 'SplitFree adds up shared costs on trips, in a shared flat and for gifts. Note who paid and the app shows the shortest way to settle up. Free, no ads, no daily expense limit.')}</p>
      <div class="cta"><a class="btn primary" href="${APK}">${dl}${T('Pobierz APK', 'Download APK')}</a><a class="btn ghost" href="#wersje">${T('Co nowego w', "What's new in")} ${esc(changelog.current)}</a></div>
      <ul class="facts"><li>v<b>${esc(changelog.current)}</b></li><li><b>0</b> ${T('reklam', 'ads')}</li><li><b>∞</b> ${T('wydatków', 'expenses')}</li><li>offline</li><li>PL · EN</li><li>open source</li></ul>
    </div>
    ${receipt}
  </div>
</div></header>

<section id="funkcje" class="alt"><div class="wrap">
  <div class="label">${T('Funkcje', 'Features')}</div>
  <h2>${T('Co już umie', 'What it does today')}</h2>
  <p class="sub">${T('Wszystko, czego potrzebujesz, żeby po wyjeździe nikt nie musiał liczyć w Excelu.', 'Everything you need so that nobody has to do spreadsheet maths after the trip.')}</p>
  <div class="feats">${cards(NOW, false)}</div>
  <h3 class="group">${T('W drodze', 'Coming next')}</h3>
  <div class="feats">${cards(NEXT, true)}</div>
</div></section>

<section id="jak"><div class="wrap">
  <div class="label">${T('Jak działa', 'How it works')}</div>
  <h2>${T('Od paragonu do zera', 'From receipt to zero')}</h2>
  <p class="sub">${T('Każda kwota jest liczbą całkowitą w groszach, więc nic się nie gubi przy dzieleniu. Spłata to po prostu wydatek „od A dla B”, więc ta sama matematyka liczy salda i rozliczenia.', 'Every amount is a whole number of cents, so nothing gets lost when splitting. A payment is just an expense "from A to B", so the same maths covers balances and settling up.')}</p>
  <div class="chain">
    <div class="node"><span class="k">01</span><h4>${T('Grupa', 'Group')}</h4><p>${T('Nazwa, waluta i osoby, także te bez telefonu.', 'A name, a currency and people, including those without the app.')}</p></div>
    <div class="node"><span class="k">02</span><h4>${T('Wydatek', 'Expense')}</h4><p>${T('Za co, ile i kto płacił.', 'What for, how much and who paid.')}</p></div>
    <div class="node"><span class="k">03</span><h4>${T('Podział', 'Split')}</h4><p>${T('Między wybrane osoby; grosze z zaokrąglenia rozdzielone uczciwie.', 'Between the people you pick; rounding cents spread fairly.')}</p></div>
    <div class="node"><span class="k">04</span><h4>${T('Saldo', 'Balance')}</h4><p>${T('Ile kto jest na plusie, a ile na minusie.', 'Who is up and who is down.')}</p></div>
    <div class="node"><span class="k">05</span><h4>${T('Rozliczenie', 'Settle up')}</h4><p>${T('Najmniej przelewów do zera i spłata jednym dotknięciem.', 'The fewest transfers to zero and a payment in one tap.')}</p></div>
  </div>
  <div class="panes">
    <div class="pane"><h4>${T('Twoje dane', 'Your data')}</h4><p class="note">${T('Grupy i wydatki są w telefonie (SQLite). Wspólne grupy w chmurze (Supabase) widzą tylko osoby, które dołączyły kodem zaproszenia.', 'Groups and expenses live on your phone (SQLite). Shared groups in the cloud (Supabase) are visible only to people who joined with the invite code.')}</p></div>
    <div class="pane"><h4>${T('Pod spodem', 'Under the hood')}</h4><p class="note">${T('Expo i React Native, TypeScript, Expo Router, SQLite, testy Jest dla każdej złotówki. Ta sama architektura co <a href="https://davit-futures.github.io/SafetyStop/">SafetyStop</a>.', 'Expo and React Native, TypeScript, Expo Router, SQLite, Jest tests for every cent. The same architecture as <a href="https://davit-futures.github.io/SafetyStop/">SafetyStop</a>.')}</p></div>
    <div class="pane"><h4>${T('Aktualizacje', 'Updates')}</h4><p class="note">${T(`Wersja <b>${esc(changelog.current)}</b> = APK ${esc(latestBuild?.version ?? '')} + aktualizacje w tle. Nowy APK jest potrzebny tylko przy zmianach natywnych.`, `Version <b>${esc(changelog.current)}</b> = APK ${esc(latestBuild?.version ?? '')} + background updates. A new APK is only needed for native changes.`)}</p></div>
  </div>
</div></section>

<section id="dowody" class="alt"><div class="wrap">
  <div class="label">${T('Testy i dowody', 'Tests and proofs')}</div>
  <h2>${T('Musi się zgadzać co do grosza', 'It has to add up to the cent')}</h2>
  <p class="sub">${T('Dowody matematyczne, dziesiątki tysięcy sprawdzonych przypadków, przykłady przed i po uproszczeniu rozliczeń oraz zrzuty ekranu z działającej aplikacji.', 'Mathematical proofs, tens of thousands of checked cases, before/after examples of simplified settling up and screenshots of the running app.')}</p>
  <a class="btn primary" href="dowody/">${T('Zobacz testy i dowody', 'See tests and proofs')} →</a>
</div></section>

<section id="wersje"><div class="wrap">
  <div class="label">${T('Wersje', 'Versions')}</div>
  <h2>${T('Historia wersji', 'Version history')}</h2>
  <p class="sub">${T('Każda wersja z listą funkcji i commitami. „Nowy APK” wymaga instalacji, „aktualizacja w tle” przychodzi sama po uruchomieniu aplikacji.', 'Every version with its features and commits. A "new APK" needs installing; a "background update" arrives by itself when the app starts.')}</p>
  <div class="timeline">${releaseHtml}</div>
</div></section>

<section id="dev"><div class="wrap">
  <div class="label">${T('Dla deweloperów', 'For developers')}</div>
  <h2>${T('Kod jest otwarty', 'The code is open')}</h2>
  <div class="two">
    <div><pre>git clone ${REPO}.git
cd splitfree && npm install
npx expo start
npx jest   # ${T('testy', 'tests')}</pre></div>
    <div class="side"><p class="note" style="margin-top:0">${T('Commit na <code>main</code> z tagiem w opisie uruchamia GitHub Actions:', 'A commit on <code>main</code> with a tag in its message runs GitHub Actions:')}</p>
      <p class="note"><span class="tag build">[build]</span> ${T('nowy APK w Expo (EAS Build) i wydanie na GitHubie', 'new APK in Expo (EAS Build) and a GitHub release')}<br><span class="tag update">[update]</span> ${T('aktualizacja w tle (EAS Update)', 'background update (EAS Update)')}<br><span class="tag cloud">[supabase]</span> ${T('schemat i ustawienia chmury', 'cloud schema and settings')}</p></div>
  </div>
</div></section>

<section id="pobierz"><div class="wrap">
  <div class="label">${T('Pobierz', 'Download')}</div>
  <div class="dlgrid">
    <div>
      <h2>${T('Zainstaluj w minutę', 'Install in a minute')}</h2>
      <p class="note">${T(`Najnowszy APK: wersja ${esc(latestBuild?.version ?? '')} (build ${latestBuild?.build ?? '?'}) + aktualizacje w tle do ${esc(changelog.current)}. Telefony arm64 (praktycznie wszystkie z ostatnich lat).`, `Latest APK: version ${esc(latestBuild?.version ?? '')} (build ${latestBuild?.build ?? '?'}) + background updates to ${esc(changelog.current)}. arm64 phones (practically every phone from recent years).`)}</p>
      <a class="btn primary" href="${APK}">${dl}${T('Pobierz SplitFree.apk', 'Download SplitFree.apk')}</a>
    </div>
    <div>
      <ol class="steps">${T('<li>Otwórz ten link na telefonie i pobierz plik.</li><li>Otwórz pobrany plik i zezwól przeglądarce na instalację aplikacji z nieznanych źródeł.</li><li>Po uruchomieniu aplikacja sama pobierze najnowszą aktualizację.</li><li>Załóż pierwszą grupę i dopisz pierwszy wydatek.</li>', '<li>Open this link on your phone and download the file.</li><li>Open the downloaded file and allow the browser to install apps from unknown sources.</li><li>When started, the app downloads the latest update by itself.</li><li>Create your first group and add the first expense.</li>')}</ol>
      <div class="side" style="margin-top:26px"><h4>iOS</h4><p class="note">${T('Kod działa też na iPhonie, ale instalacja wymaga konta Apple Developer (TestFlight). Na razie tylko Android.', 'The code also runs on iPhone, but installing needs an Apple Developer account (TestFlight). Android only for now.')}</p></div>
      <div class="side"><h4>${T('Wszystkie wersje', 'All versions')}</h4><p class="note">${T(`Poprzednie APK są w <a href="${REPO}/releases">wydaniach na GitHubie</a>.`, `Older APKs are in the <a href="${REPO}/releases">GitHub releases</a>.`)}</p></div>
    </div>
  </div>
</div></section>

<footer><div class="wrap">
  <p><b>SplitFree</b> · ${T('darmowy podział wydatków', 'free expense splitting')} · by <a href="https://davit.com.pl">DavIT Futures</a> · <a href="${REPO}">${REPO.replace('https://', '')}</a></p>
  <p>${T(`Strona wygenerowana ${new Date().toISOString().slice(0, 10)} z commita na <code>main</code>.`, `Page generated ${new Date().toISOString().slice(0, 10)} from a commit on <code>main</code>.`)}</p>
</div></footer>
<script>
  (function () { var nav = document.getElementById('nav'); function f() { nav.classList.toggle('solid', scrollY > 40); } addEventListener('scroll', f, { passive: true }); f(); })();
</script>
</body>
</html>
`;
}

/** Invite landing page: /join/?c=CODE opens the app (or offers the APK). */
function joinPage() {
  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SplitFree — zaproszenie do grupy</title>
<meta name="robots" content="noindex">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0F1B17; color: #EEF7F2; font: 16px/1.5 system-ui, -apple-system, sans-serif; }
  main { width: min(420px, 100% - 40px); text-align: center; }
  main > svg { width: 72px; height: 72px; }
  h1 { font-size: 28px; margin: 18px 0 6px; } p { color: rgba(232,245,238,.75); margin: 0 0 22px; }
  .code { font: 800 34px ui-monospace, monospace; letter-spacing: .14em; padding: 14px; border: 2px dashed rgba(61,220,151,.6); border-radius: 14px; margin-bottom: 22px; color: #3DDC97; }
  .btn { display: block; padding: 14px; border-radius: 14px; font-weight: 600; text-decoration: none; margin-bottom: 12px; }
  .primary { background: #3DDC97; color: #06261A; } .secondary { border: 1px solid rgba(255,255,255,.25); color: #EEF7F2; }
  small { color: rgba(214,236,224,.55); }
</style>
</head>
<body>
<main>
  ${LOGO}
  <h1 id="t">Zaproszenie do grupy</h1>
  <p id="s">Wspólne wydatki w SplitFree.</p>
  <div class="code" id="code">—</div>
  <a class="btn primary" id="open" href="#">Otwórz w SplitFree</a>
  <a class="btn secondary" id="apk" href="${APK}">Nie masz aplikacji? Pobierz APK</a>
  <small id="h">Albo w aplikacji: Grupy → Dołącz kodem.</small>
</main>
<script>
  var code = (new URLSearchParams(location.search).get('c') || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  document.getElementById('code').textContent = code || '—';
  var en = !/^pl/i.test(navigator.language || '');
  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'SplitFree — group invite';
    document.getElementById('t').textContent = 'Group invite';
    document.getElementById('s').textContent = 'Shared expenses in SplitFree.';
    document.getElementById('open').textContent = 'Open in SplitFree';
    document.getElementById('apk').textContent = "Don't have the app? Download the APK";
    document.getElementById('h').textContent = 'Or in the app: Groups → Join with a code.';
  }
  var fallback = encodeURIComponent(location.href.split('?')[0].replace(/join[/]?$/, '') + (en ? 'en/' : '') + '#pobierz');
  var android = /android/i.test(navigator.userAgent);
  document.getElementById('open').href = android
    ? 'intent://join?code=' + code + '#Intent;scheme=splitfree;package=com.davitfutures.splitfree;S.browser_fallback_url=' + fallback + ';end'
    : 'splitfree://join?code=' + code;
</script>
</body>
</html>
`;
}

mkdirSync(join(OUT, 'en'), { recursive: true });
mkdirSync(join(OUT, 'join'), { recursive: true });
writeFileSync(join(OUT, 'join', 'index.html'), joinPage());
const pl = page('pl');
const en = page('en');
writeFileSync(join(OUT, 'index.html'), pl);
writeFileSync(join(OUT, 'en', 'index.html'), en);
const shots = copyShots(OUT);
mkdirSync(join(OUT, 'dowody'), { recursive: true });
mkdirSync(join(OUT, 'en', 'dowody'), { recursive: true });
const proofCtx = { esc, LOGO, REPO, shots };
writeFileSync(join(OUT, 'dowody', 'index.html'), proofsPage('pl', { ...proofCtx, money: siteMoney('pl') }));
writeFileSync(join(OUT, 'en', 'dowody', 'index.html'), proofsPage('en', { ...proofCtx, money: siteMoney('en') }));
writeFileSync(join(OUT, 'icon.svg'), LOGO);
writeFileSync(join(OUT, '.nojekyll'), '');
console.log(`site: ${join(OUT, 'index.html')} + en/ + join/ (${Math.round(pl.length / 1024)} KB, ${commits.length} commits, ${releases.length} releases)`);
