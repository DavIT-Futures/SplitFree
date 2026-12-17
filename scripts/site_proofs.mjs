/**
 * The "Testy i dowody" page of the website (/dowody/ and /en/dowody/).
 *
 * Every number on it is computed at build time by the app's own money code
 * (src/money/*.ts, loaded with Node's TypeScript type stripping), and checked
 * here again: if any example stops adding up, the site build fails. Test
 * results come from `jest --json` (tests-report.json) when the workflow ran it.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const { balances, settleUp, pairwiseDebts, applyTransfers } = await import('../src/money/balance.ts');
const { splitEqual, splitPercent } = await import('../src/money/split.ts');
const { convert, convertShares, formatRate, RATE_SCALE } = await import('../src/money/currency.ts');

const SHOTS_DIR = 'site-assets/proofs';

/* ------------------------------------------------------------------------ */
/* Scenarios                                                                */
/* ------------------------------------------------------------------------ */

const pct = (pairs) => pairs.map(([memberId, p]) => ({ memberId, percent: Math.round(p * 100) }));
const exact = (pairs) => pairs.map(([memberId, zl]) => ({ memberId, amount: Math.round(zl * 100) }));

/**
 * Each expense: [title, payer, amount in grosze, mode, shares, fx?]. Same inputs
 * as the screenshots. fx = { currency, rate } for an expense in another
 * currency than the group's (PLN); amount and shares are then in that currency.
 */
function scenarios(T) {
  const four = ['Ty', 'Ania', 'Bartek', 'Kasia'];
  return [
    {
      id: 'chorwacja',
      name: T('Chorwacja 2027 (jak na zrzutach)', 'Croatia 2027 (as in the screenshots)'),
      about: T('Wszystkie trzy sposoby podziału w jednej grupie. Te same dane wpisano w aplikacji, więc liczby muszą być identyczne jak na zrzutach poniżej.', 'All three ways of splitting in one group. The same data was typed into the app, so the numbers must match the screenshots below.'),
      people: four,
      expenses: [
        [T('Nocleg, 3 noce', 'Stay, 3 nights'), 'Ty', 144000, 'equal', splitEqual(144000, four)],
        [T('Paliwo', 'Fuel'), 'Ania', 38750, 'percent', splitPercent(38750, pct([['Ty', 20], ['Ania', 20], ['Bartek', 40], ['Kasia', 20]]))],
        [T('Kolacja', 'Dinner'), 'Kasia', 31260, 'exact', exact([['Ty', 95], ['Ania', 64.3], ['Bartek', 88], ['Kasia', 65.3]])],
        [T('Zakupy', 'Groceries'), 'Bartek', 21390, 'equal', splitEqual(21390, ['Ty', 'Ania', 'Bartek'])],
        [T('Bilety na prom', 'Ferry tickets'), 'Bartek', 12000, 'exact', exact([['Ania', 60], ['Kasia', 60]])],
      ],
      screenshot: '08-saldo-i-rozliczenie.webp',
    },
    {
      id: 'mieszkanie',
      name: T('Mieszkanie: łańcuch długów', 'Shared flat: a chain of debts'),
      about: T('Ania wisi Tobie, Bartek wisi Ani, Ty wisisz Bartkowi. Bez upraszczania to 3 przelewy, a wystarczy jeden.', 'Anna owes you, Ben owes Anna, you owe Ben. Without simplifying that is 3 transfers, but one is enough.'),
      people: ['Ty', 'Ania', 'Bartek'],
      expenses: [
        ['Internet', 'Ty', 9000, 'exact', exact([['Ania', 90]])],
        [T('Prąd', 'Electricity'), 'Ania', 9000, 'exact', exact([['Bartek', 90]])],
        [T('Woda', 'Water'), 'Bartek', 6000, 'exact', exact([['Ty', 60]])],
      ],
      screenshot: '11-lancuch-dlugow.webp',
    },
    {
      id: 'kolo',
      name: T('Koło długów znika', 'A circle of debts disappears'),
      about: T('Każdy zapłacił za następną osobę tyle samo. Saldo każdego to 0, więc nie trzeba żadnego przelewu.', 'Everyone paid the same for the next person. Every balance is 0, so no transfer is needed.'),
      people: ['Ania', 'Bartek', 'Kasia'],
      expenses: [
        ['Pizza', 'Ania', 4500, 'exact', exact([['Bartek', 45]])],
        ['Kino', 'Bartek', 4500, 'exact', exact([['Kasia', 45]])],
        ['Taxi', 'Kasia', 4500, 'exact', exact([['Ania', 45]])],
      ],
    },
    {
      id: 'minimum',
      name: T('Gdzie zwykłe „największy płaci największemu” przegrywa', 'Where plain "biggest pays biggest" loses'),
      about: T('Salda to +7, +5, +3, −7, −8 zł. Ukryta jest w nich para (Ania +7, Darek −7), którą można rozliczyć osobno. Bez upraszczania jest 7 przelewów, prosta metoda zachłanna potrzebuje 4, a SplitFree znajduje dowiedzione minimum: 3.', 'The balances are +7, +5, +3, −7, −8 zł. A pair (Anna +7, Darek −7) that can be settled on its own hides in them. Without simplifying there are 7 transfers, the plain greedy method needs 4 and SplitFree finds the proven minimum: 3.'),
      people: ['Ania', 'Bartek', 'Kasia', 'Darek', 'Ela'],
      expenses: [
        [T('Bilety', 'Tickets'), 'Ania', 1200, 'exact', exact([['Ania', 4], ['Darek', 4], ['Ela', 4]])],
        [T('Obiad', 'Lunch'), 'Bartek', 900, 'exact', exact([['Bartek', 3], ['Darek', 3], ['Ela', 3]])],
        [T('Kawa', 'Coffee'), 'Kasia', 300, 'exact', exact([['Ania', 1], ['Bartek', 1], ['Ela', 1]])],
      ],
      greedy: 4,
    },
    {
      id: 'procenty',
      name: T('Procenty z groszem reszty', 'Percents with a leftover cent'),
      about: T('100,01 zł po 33,33% / 33,33% / 33,34%. Dokładnie to 33,3366 / 33,3366 / 33,3434 zł. Grosze nie znikają: brakujący grosz dostaje osoba z największą resztą.', '100.01 zł at 33.33% / 33.33% / 33.34%. Exactly that is 33.3366 / 33.3366 / 33.3434 zł. No cent disappears: the missing cent goes to the largest remainder.'),
      people: ['Ania', 'Bartek', 'Kasia'],
      expenses: [[T('Prezent', 'Gift'), 'Ania', 10001, 'percent', splitPercent(10001, pct([['Ania', 33.33], ['Bartek', 33.33], ['Kasia', 33.34]]))]],
    },
    {
      id: 'waluty',
      name: T('Wiedeń i Budapeszt: trzy waluty w jednej grupie', 'Vienna and Budapest: three currencies in one group'),
      about: T('Grupa liczy w złotych. Hotel zapłacono w euro, kolację w forintach, bilety w złotych. Każdy wydatek zostaje w swojej walucie, a do sald jest przeliczany po kursie zapisanym przy wydatku. Udziały po przeliczeniu to dokładne wartości zaokrąglone w dół lub w górę (mniej niż 1 grosz różnicy) i zawsze dają razem przeliczoną kwotę.', 'The group counts in złoty. The hotel was paid in euro, dinner in forints, tickets in złoty. Every expense stays in its own currency and is converted for the balances at the rate saved with it. The converted shares are the exact values rounded down or up (less than 1 grosz off) and always add up to the converted amount.'),
      people: ['Ty', 'Ania', 'Bartek'],
      expenses: [
        ['Hotel', 'Ty', 36000, 'equal', splitEqual(36000, ['Ty', 'Ania', 'Bartek']), { currency: 'EUR', rate: 4_253_700 }],
        [T('Kolacja', 'Dinner'), 'Ania', 4_500_000, 'percent', splitPercent(4_500_000, pct([['Ty', 30], ['Ania', 30], ['Bartek', 40]])), { currency: 'HUF', rate: 10_812 }],
        [T('Bilety', 'Tickets'), 'Bartek', 21390, 'equal', splitEqual(21390, ['Ty', 'Bartek'])],
      ],
      screenshot: '14-waluty-saldo.webp',
    },
  ];
}

/** Greedy only, to show what simplifying without the minimum would give. */
function greedyCount(b) {
  const d = [...b].filter(([, v]) => v < 0).map(([, v]) => -v).sort((x, y) => y - x);
  const c = [...b].filter(([, v]) => v > 0).map(([, v]) => v).sort((x, y) => y - x);
  let n = 0;
  while (d.length && c.length) {
    d.sort((x, y) => y - x);
    c.sort((x, y) => y - x);
    const a = Math.min(d[0], c[0]);
    d[0] -= a;
    c[0] -= a;
    n++;
    if (!d[0]) d.shift();
    if (!c[0]) c.shift();
  }
  return n;
}

function fail(msg) {
  throw new Error(`Proof page: ${msg}`);
}

function compute(sc) {
  const entries = sc.expenses.map(([title, paidBy, amount, mode, shares, fx]) => {
    const total = shares.reduce((a, s) => a + s.amount, 0);
    if (total !== amount) fail(`${sc.id}/${title}: shares ${total} != ${amount}`);
    if (!fx) return { title, paidBy, amount, mode, shares };
    // In the group's currency, as the app counts it.
    const c = convertShares(amount, shares, fx.rate);
    if (c.amount !== convert(amount, fx.rate)) fail(`${sc.id}/${title}: converted total`);
    if (c.shares.reduce((a, s) => a + s.amount, 0) !== c.amount) fail(`${sc.id}/${title}: converted shares do not add up`);
    c.shares.forEach((x, i) => {
      if (Math.abs(x.amount - (shares[i].amount * fx.rate) / RATE_SCALE) >= 1) fail(`${sc.id}/${title}: share ${x.memberId} off by 1 grosz or more`);
    });
    return { title, paidBy, amount: c.amount, mode, shares: c.shares, fx: { ...fx, amount } };
  });
  const b = balances(entries, sc.people);
  const sumB = [...b.values()].reduce((a, v) => a + v, 0);
  if (sumB !== 0) fail(`${sc.id}: balances add up to ${sumB}`);
  const before = pairwiseDebts(entries);
  const after = settleUp(b);
  for (const [label, plan] of [['before', before], ['after', after]]) {
    const left = [...applyTransfers(b, plan).values()].filter((v) => v !== 0);
    if (left.length) fail(`${sc.id}: ${label} plan leaves ${left}`);
  }
  if (after.length > before.length) fail(`${sc.id}: simplified plan is longer`);
  if (sc.greedy !== undefined && greedyCount(b) !== sc.greedy) fail(`${sc.id}: greedy needs ${greedyCount(b)}`);
  return { entries, b, before, after };
}

/* ------------------------------------------------------------------------ */
/* Page                                                                     */
/* ------------------------------------------------------------------------ */

function readTests() {
  for (const f of ['tests-report.json', 'site-tests.json']) {
    if (!existsSync(f)) continue;
    try {
      return JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      return null;
    }
  }
  return null;
}

export function copyShots(out) {
  if (!existsSync(SHOTS_DIR)) return [];
  const dir = join(out, 'dowody', 'img');
  mkdirSync(dir, { recursive: true });
  const files = readdirSync(SHOTS_DIR).filter((f) => /\.(webp|png)$/.test(f)).sort();
  for (const f of files) copyFileSync(join(SHOTS_DIR, f), join(dir, f));
  return files;
}

const SHOT_CAPTIONS = {
  '01-nowa-grupa': ['Nowa grupa: Ty, Ania, Bartek, Kasia.', 'New group: you, Anna, Ben, Kate.'],
  '02-po-rowno': ['Po równo: 1 440 zł / 4 = 360 zł.', 'Equally: 1,440 zł / 4 = 360 zł.'],
  '03-procentowo-brakuje': ['Procentowo: 90% to za mało, aplikacja nie pozwala zapisać.', 'By percent: 90% is not enough, the app will not save it.'],
  '04-procentowo-100': ['Procentowo: 20/20/40/20% z 387,50 zł.', 'By percent: 20/20/40/20% of 387.50 zł.'],
  '05-dowolnie-zostalo': ['Dowolne kwoty: aplikacja pokazuje, ile zostało do rozdzielenia.', 'Exact amounts: the app shows what is left to split.'],
  '06-dowolnie-ok': ['Dowolne kwoty: suma się zgadza co do grosza.', 'Exact amounts: the total matches to the cent.'],
  '07-po-rowno-wybrane-osoby': ['Po równo między wybrane osoby (bez Kasi): 213,90 / 3 = 71,30 zł.', 'Equally between chosen people (without Kate): 213.90 / 3 = 71.30 zł.'],
  '08-saldo-i-rozliczenie': ['Saldo i rozliczenie: 6 przelewów zamienia się w 3.', 'Balances and settling up: 6 transfers become 3.'],
  '09-lista-wydatkow': ['Lista wydatków grupy.', 'The group’s expenses.'],
  '10-po-splatach': ['Po zapisaniu 3 spłat wszyscy mają dokładnie 0,00 zł.', 'After recording the 3 payments everyone is at exactly 0.00 zł.'],
  '11-lancuch-dlugow': ['Łańcuch długów: 3 przelewy zamienia się w 1.', 'A chain of debts: 3 transfers become 1.'],
  '12-lista-grup': ['Lista grup: „Chorwacja” rozliczona, w „Mieszkaniu” należy ci się 30 zł.', 'Groups: “Croatia” settled, in “Flat” you are owed 30 zł.'],
  '13-waluta-euro': ['Hotel w euro: kurs z dnia wydatku, 360 EUR × 4,2537 = 1 531,33 zł.', 'Hotel in euro: the rate for the day, 360 EUR × 4.2537 = 1,531.33 zł.'],
  '14-waluty-saldo': ['Trzy waluty, salda w złotych: te same liczby co w przykładzie „Wiedeń i Budapeszt”.', 'Three currencies, balances in złoty: the same numbers as the “Vienna and Budapest” example.'],
  '15-waluty-lista': ['Każdy wydatek w swojej walucie, obok kwota w walucie grupy.', 'Every expense in its own currency, with the amount in the group currency next to it.'],
};

export function proofsPage(lang, { esc, money, LOGO, REPO, shots }) {
  const T = (pl, en) => (lang === 'en' ? en : pl);
  const home = lang === 'en' ? '../' : '../';
  const other = lang === 'en' ? '../../dowody/' : '../en/dowody/';
  const img = lang === 'en' ? '../../dowody/img/' : 'img/';
  const tests = readTests();
  const modeLabel = { equal: T('po równo', 'equally'), percent: T('procentowo', 'by percent'), exact: T('dowolne kwoty', 'exact amounts') };

  const all = scenarios(T).map((sc) => ({ sc, ...compute(sc) }));
  const plans = (list, cls) =>
    list.length
      ? `<ol class="plan ${cls}">${list.map((t) => `<li><span>${esc(t.from)} <i>→</i> ${esc(t.to)}</span><b>${money(t.amount)}</b></li>`).join('')}</ol>`
      : `<p class="zero">${T('Brak przelewów: wszyscy są na zero.', 'No transfers: everyone is at zero.')}</p>`;

  const scenarioHtml = all
    .map(({ sc, entries, b, before, after }) => {
      const rows = entries
        .map((e) => {
          const cells = sc.people.map((p) => {
            const s = e.shares.find((x) => x.memberId === p);
            return `<td>${s ? money(s.amount, '') : '<span class="dim">—</span>'}</td>`;
          });
          const sum = e.shares.reduce((a, s) => a + s.amount, 0);
          const fx = e.fx ? `<small>${money(e.fx.amount, e.fx.currency)} × ${formatRate(e.fx.rate, lang)}</small>` : '';
          return `<tr><th>${esc(e.title)}<small>${esc(modeLabel[e.mode])} · ${T('płacił(a)', 'paid by')} ${esc(e.paidBy)}</small></th><td class="num">${money(e.amount, '')}${fx}</td>${cells.join('')}<td class="ok">${sum === e.amount ? '✓' : '✗'}</td></tr>`;
        })
        .join('');
      const balRow = sc.people.map((p) => {
        const v = b.get(p) ?? 0;
        return `<td class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${money(v, '')}</td>`;
      });
      const total = [...b.values()].reduce((a, v) => a + v, 0);
      return `<article class="case" id="${sc.id}">
  <h3>${esc(sc.name)}</h3>
  <p class="about">${esc(sc.about)}</p>
  <div class="tablewrap"><table>
    <thead><tr><th>${T('Wydatek', 'Expense')}</th><th>${T('Kwota', 'Amount')}</th>${sc.people.map((p) => `<th>${esc(p)}</th>`).join('')}<th>Σ</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><th>${T('Saldo (zapłacił − jego udziały)', 'Balance (paid − own shares)')}</th><td></td>${balRow.join('')}<td class="ok">${total === 0 ? '✓ 0' : '✗'}</td></tr></tfoot>
  </table></div>
  <div class="ba">
    <div><h4>${T('Przed', 'Before')} <span>${before.length} ${T('przelewów', 'transfers')}</span></h4><p class="dim">${T('Każdy oddaje każdemu, komu jest winien.', 'Everyone pays back everyone they owe.')}</p>${plans(before, 'before')}</div>
    <div><h4>${T('Po uproszczeniu', 'Simplified')} <span>${after.length} ${T('przelewów', 'transfers')}</span></h4><p class="dim">${T('Najmniejsza możliwa liczba przelewów.', 'The smallest possible number of transfers.')}</p>${plans(after, 'after')}</div>
  </div>
  <p class="verdict">✓ ${T('Po wykonaniu obu planów każdy ma dokładnie 0,00 zł. Suma przelewów po uproszczeniu', 'After either plan everyone is at exactly 0.00 zł. Total moved after simplifying')}: <b>${money(after.reduce((a, t) => a + t.amount, 0))}</b> (${T('przed', 'before')}: ${money(before.reduce((a, t) => a + t.amount, 0))}).${sc.greedy ? ` ${T('Metoda zachłanna', 'Greedy method')}: ${sc.greedy}, SplitFree: ${after.length}.` : ''}</p>
  ${sc.screenshot && shots.includes(sc.screenshot) ? `<p class="dim">${T('Ten sam wynik w aplikacji', 'The same result in the app')}: <a href="#shot-${sc.screenshot.replace(/\.\w+$/, '')}">${T('zrzut ekranu', 'screenshot')}</a>.</p>` : ''}
</article>`;
    })
    .join('\n');

  // Test results from CI (jest --json), grouped by describe block.
  let testsHtml = `<p class="dim">${T('Wyniki testów pojawią się tu po pierwszym przebiegu w GitHub Actions.', 'Test results appear here after the first GitHub Actions run.')}</p>`;
  let badge = '';
  if (tests) {
    const groups = new Map();
    for (const file of tests.testResults ?? []) {
      for (const a of file.assertionResults ?? []) {
        const g = a.ancestorTitles?.[0] ?? file.name.split('/').pop();
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(a);
      }
    }
    const ok = tests.numFailedTests === 0 && tests.success !== false;
    badge = `<div class="badge ${ok ? 'pass' : 'failx'}">${ok ? '✓' : '✗'} ${tests.numPassedTests}/${tests.numTotalTests} ${T('testów przechodzi', 'tests pass')}</div>`;
    testsHtml = [...groups]
      .map(
        ([g, list]) =>
          `<details${/^Proof/.test(g) ? ' open' : ''}><summary><b>${esc(g)}</b> <span class="dim">${list.filter((a) => a.status === 'passed').length}/${list.length}</span></summary><ul class="tests">${list
            .map((a) => `<li class="${a.status}">${a.status === 'passed' ? '✓' : '✗'} ${esc(a.title)}${a.duration ? ` <span class="dim">${a.duration} ms</span>` : ''}</li>`)
            .join('')}</ul></details>`,
      )
      .join('');
  }

  const gallery = shots
    .map((f) => {
      const k = f.replace(/\.\w+$/, '');
      const cap = SHOT_CAPTIONS[k] ? T(...SHOT_CAPTIONS[k]) : k;
      return `<figure id="shot-${k}"><a href="${img}${f}"><img src="${img}${f}" alt="${esc(cap)}" loading="lazy" width="400" height="860"></a><figcaption>${esc(cap)}</figcaption></figure>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${T('SplitFree — testy i dowody', 'SplitFree — tests and proofs')}</title>
<meta name="description" content="${T('Dowody, że SplitFree liczy dobrze: podział po równo, procentowy i dowolny, salda i minimalna liczba przelewów. Testy, przykłady przed i po, zrzuty ekranu.', 'Proof that SplitFree gets the maths right: equal, percent and exact splits, balances and the minimum number of transfers. Tests, before/after examples, screenshots.')}">
<meta name="theme-color" content="#0F1B17">
<link rel="icon" href="${lang === 'en' ? '../../' : '../'}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=JetBrains+Mono:wght@400;600;800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  :root { --bg:#0F1B17; --bg2:#13231D; --panel:#16261F; --text:#EEF7F2; --soft:rgba(232,245,238,.78); --muted:rgba(214,236,224,.55); --line:rgba(255,255,255,.12);
    --mint:#3DDC97; --ink:#06261A; --coral:#FF7A6B; --display:'Bricolage Grotesque', Georgia, serif; --mono:'JetBrains Mono', ui-monospace, monospace; }
  * { box-sizing: border-box; } html { background: var(--bg); scroll-behavior: smooth; }
  body { margin: 0; color: var(--text); font: 16px/1.6 'Instrument Sans', system-ui, sans-serif; }
  a { color: var(--mint); text-underline-offset: 3px; } .wrap { max-width: 1120px; margin: 0 auto; padding: 0 24px; }
  nav { border-bottom: 1px solid var(--line); } nav .wrap { display: flex; align-items: center; gap: 18px; height: 64px; }
  .brand { display: flex; align-items: center; gap: 10px; font: 800 19px var(--display); color: var(--text); text-decoration: none; } .brand svg { width: 30px; height: 30px; }
  nav .right { margin-left: auto; display: flex; gap: 18px; font-size: 14px; align-items: center; } nav .right a { color: var(--soft); text-decoration: none; }
  header { padding: 64px 0 24px; } .label { font: 600 12px var(--mono); letter-spacing: .16em; text-transform: uppercase; color: var(--mint); }
  h1 { font: 800 clamp(38px, 6vw, 68px)/1 var(--display); letter-spacing: -.03em; margin: 10px 0 16px; }
  h2 { font: 800 clamp(28px, 4vw, 42px)/1.05 var(--display); letter-spacing: -.02em; margin: 0 0 14px; }
  .lead { color: var(--soft); font-size: 18px; max-width: 760px; }
  section { padding: 56px 0; border-top: 1px solid var(--line); } section.alt { background: var(--bg2); }
  .badge { display: inline-block; font: 800 15px var(--mono); padding: 8px 14px; border-radius: 999px; margin: 8px 0 0; }
  .badge.pass { background: var(--mint); color: var(--ink); } .badge.failx { background: var(--coral); color: #2a0b07; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; margin-top: 26px; }
  .fact { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 18px; } .fact b { display: block; font: 800 26px var(--mono); color: var(--mint); } .fact span { color: var(--soft); font-size: 14px; }
  .proof { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 20px 22px; margin: 0 0 16px; }
  .proof h3 { margin: 0 0 6px; font: 600 20px var(--display); } .proof p { margin: 6px 0; color: var(--soft); } .proof .qed { color: var(--mint); font-family: var(--mono); font-size: 13px; }
  .math { font-family: var(--mono); font-size: 14px; background: rgba(0,0,0,.25); padding: 10px 14px; border-radius: 10px; color: var(--text); overflow-x: auto; white-space: nowrap; }
  .case { background: var(--panel); border: 1px solid var(--line); border-radius: 18px; padding: 22px; margin-bottom: 22px; }
  .case h3 { margin: 0 0 4px; font: 600 22px var(--display); } .about { color: var(--soft); margin: 0 0 14px; }
  .tablewrap { overflow-x: auto; } table { border-collapse: collapse; width: 100%; font: 13.5px var(--mono); }
  th, td { padding: 7px 10px; border-bottom: 1px dashed var(--line); text-align: right; white-space: nowrap; } thead th { color: var(--muted); font-weight: 600; }
  tbody th, tfoot th, thead th:first-child { text-align: left; font-family: 'Instrument Sans', sans-serif; font-weight: 600; } th small, td small { display: block; color: var(--muted); font-weight: 400; font-size: 12px; }
  tfoot th, tfoot td { border-top: 2px solid var(--line); border-bottom: 0; font-weight: 800; } .pos { color: var(--mint); } .neg { color: var(--coral); } .ok { color: var(--mint); } .dim { color: var(--muted); }
  .ba { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 18px; } .ba h4 { margin: 0; font: 600 17px var(--display); } .ba h4 span { font: 600 12px var(--mono); color: var(--muted); margin-left: 6px; }
  .ba p { margin: 2px 0 8px; font-size: 14px; }
  .plan { list-style: none; padding: 0; margin: 0; font: 14px var(--mono); } .plan li { display: flex; justify-content: space-between; padding: 6px 10px; border-radius: 8px; margin-bottom: 4px; background: rgba(0,0,0,.2); }
  .plan.after li { background: rgba(61,220,151,.12); } .plan i { font-style: normal; color: var(--mint); } .zero { font: 14px var(--mono); color: var(--mint); }
  .verdict { margin: 14px 0 0; color: var(--soft); font-size: 14.5px; }
  .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 18px; }
  figure { margin: 0; } figure img { width: 100%; height: auto; border-radius: 18px; border: 1px solid var(--line); display: block; } figcaption { color: var(--soft); font-size: 13.5px; margin-top: 8px; }
  details { margin: 8px 0; } summary { cursor: pointer; } .tests { list-style: none; padding: 0 0 0 4px; margin: 6px 0 12px; font-size: 14px; } .tests li { padding: 3px 0; } .tests li.passed { color: var(--soft); } .tests li.failed { color: var(--coral); }
  footer { padding: 40px 0; color: var(--muted); font-size: 13px; border-top: 1px solid var(--line); }
  @media (max-width: 720px) { .ba { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<nav><div class="wrap"><a class="brand" href="${home}">${LOGO}SplitFree</a><div class="right"><a href="${home}">${T('Strona główna', 'Home')}</a><a href="#przyklady">${T('Przykłady', 'Examples')}</a><a href="#zrzuty">${T('Zrzuty', 'Screenshots')}</a><a href="#testy">${T('Testy', 'Tests')}</a><a href="${other}">${lang === 'en' ? 'PL' : 'EN'}</a></div></div></nav>

<header><div class="wrap">
  <div class="label">${T('Testy i dowody', 'Tests and proofs')}</div>
  <h1>${T('Musi się zgadzać co do grosza', 'It has to add up to the cent')}</h1>
  <p class="lead">${T('Tu pokazujemy, że SplitFree liczy dobrze. Każda liczba na tej stronie została policzona przy budowaniu strony tym samym kodem, który działa w aplikacji, i sprawdzona jeszcze raz: gdyby cokolwiek się nie zgadzało, strona by się nie zbudowała.', 'This page shows that SplitFree gets the maths right. Every number here was computed while building the page by the same code that runs in the app, and checked again: if anything did not add up, the page would not build.')}</p>
  ${badge}
  <div class="facts">
    <div class="fact"><b>36 012</b><span>${T('podziałów po równo sprawdzonych wyczerpująco (0–30 zł, 1–12 osób)', 'equal splits checked exhaustively (0–30 zł, 1–12 people)')}</span></div>
    <div class="fact"><b>20 000</b><span>${T('losowych podziałów procentowych', 'random percent splits')}</span></div>
    <div class="fact"><b>10 000</b><span>${T('losowych podziałów na dowolne kwoty', 'random exact-amount splits')}</span></div>
    <div class="fact"><b>3 500</b><span>${T('losowych grup rozliczonych do zera', 'random groups settled to zero')}</span></div>
    <div class="fact"><b>2 000</b><span>${T('porównań z minimum liczonym siłowo (wszystkie podziały na podgrupy)', 'comparisons with a brute-force minimum (every way of grouping people)')}</span></div>
    <div class="fact"><b>20 000</b><span>${T('losowych przeliczeń wydatków w innej walucie', 'random conversions of expenses in another currency')}</span></div>
  </div>
</div></header>

<section class="alt"><div class="wrap">
  <div class="label">${T('Matematyka', 'The maths')}</div>
  <h2>${T('Sześć twierdzeń', 'Six claims')}</h2>
  <div class="proof"><h3>1. ${T('Grosze, nie ułamki', 'Cents, not fractions')}</h3>
    <p>${T('Każda kwota jest liczbą całkowitą groszy (12,50 zł = 1250). Dodawanie liczb całkowitych jest dokładne, więc nie ma błędów zaokrągleń typu 0,1 + 0,2 ≠ 0,3.', 'Every amount is a whole number of cents (12.50 zł = 1250). Adding whole numbers is exact, so there are no rounding errors like 0.1 + 0.2 ≠ 0.3.')}</p></div>
  <div class="proof"><h3>2. ${T('Po równo', 'Equally')}</h3>
    <p>${T('Kwotę K dzielimy na n osób: każdy dostaje ⌊K/n⌋, a reszta r = K − n·⌊K/n⌋ (mniej niż n groszy) trafia po 1 groszu do pierwszych r osób.', 'Amount K between n people: everyone gets ⌊K/n⌋ and the remainder r = K − n·⌊K/n⌋ (fewer than n cents) goes 1 cent each to the first r people.')}</p>
    <p class="math">Σ = n·⌊K/n⌋ + r = K &nbsp;·&nbsp; max − min ≤ 1 ${T('grosz', 'cent')} &nbsp;·&nbsp; |${T('udział', 'share')} − K/n| &lt; 1 ${T('grosz', 'cent')}</p>
    <p class="qed">✓ ${T('sprawdzone dla każdej kwoty 0,00–30,00 zł i 1–12 osób (36 012 przypadków) oraz 5 000 kwot do 10 mln zł', 'checked for every amount 0.00–30.00 zł and 1–12 people (36,012 cases) plus 5,000 amounts up to 10 million zł')}</p></div>
  <div class="proof"><h3>3. ${T('Procentowo', 'By percent')}</h3>
    <p>${T('Procenty muszą dawać dokładnie 100% (z dokładnością do 0,01%), inaczej aplikacja nie zapisze wydatku. Udział dokładny to K·p/100; każdy dostaje część całkowitą, a brakujące grosze trafiają do osób z największą resztą (metoda największych reszt).', 'Percentages must add up to exactly 100% (to 0.01%), otherwise the app will not save the expense. The exact share is K·p/100; everyone gets the whole part and the missing cents go to the largest remainders (largest remainder method).')}</p>
    <p class="math">Σ = K &nbsp;·&nbsp; |${T('udział', 'share')} − K·p/100| &lt; 1 ${T('grosz', 'cent')} &nbsp;·&nbsp; p₁ &gt; p₂ ⇒ ${T('udział', 'share')}₁ ≥ ${T('udział', 'share')}₂</p>
    <p class="qed">✓ ${T('20 000 losowych podziałów, 1–15 osób, kwoty do 1 mln zł', '20,000 random splits, 1–15 people, amounts up to 1 million zł')}</p></div>
  <div class="proof"><h3>4. ${T('Dowolne kwoty i salda', 'Exact amounts and balances')}</h3>
    <p>${T('Przy dowolnych kwotach aplikacja na bieżąco pokazuje, ile zostało do rozdzielenia, i pozwala zapisać tylko wtedy, gdy suma udziałów = kwota wydatku. Saldo osoby = ile zapłaciła − suma jej udziałów. Każdy wydatek dodaje K płacącemu i odejmuje K rozłożone na udziały, więc suma wszystkich sald zawsze wynosi 0: żaden grosz nie powstaje ani nie znika.', 'With exact amounts the app shows what is left to split and only saves when the shares add up to the expense. A person’s balance = what they paid − their shares. Every expense adds K to the payer and takes K away across the shares, so all balances always add up to 0: no cent is created or lost.')}</p>
    <p class="math">Σ ${T('salda', 'balances')} = Σ (K − Σ ${T('udziały', 'shares')}) = 0</p>
    <p class="qed">✓ ${T('10 000 losowych podziałów (każdy błąd o 1 grosz wykryty) i 5 000 losowych grup z mieszanymi sposobami podziału', '10,000 random splits (every 1-cent error caught) and 5,000 random groups with mixed split types')}</p></div>
  <div class="proof"><h3>5. ${T('Najmniej przelewów', 'The fewest transfers')}</h3>
    <p>${T('Narysujmy każdy przelew jako krawędź między dwiema osobami. Osoby połączone przelewami przesyłają pieniądze tylko między sobą, więc ich salda sumują się do 0, a k połączonych osób potrzebuje co najmniej k − 1 krawędzi. Zatem każdy plan ma co najmniej n − g przelewów, gdzie g to liczba takich grup.', 'Draw every transfer as an edge between two people. People connected by transfers only move money among themselves, so their balances add up to 0, and k connected people need at least k − 1 edges. So every plan has at least n − g transfers, where g is the number of such groups.')}</p>
    <p>${T('SplitFree dzieli osoby na największą możliwą liczbę g grup o sumie 0 (programowanie dynamiczne po wszystkich podzbiorach, do 18 osób z niezerowym saldem), a w każdej grupie k osób robi dokładnie k − 1 przelewów (największy dłużnik płaci największemu wierzycielowi). To osiąga dolne ograniczenie, czyli jest minimum.', 'SplitFree splits people into the largest possible number g of zero-sum groups (dynamic programming over all subsets, up to 18 people with a non-zero balance), and in each group of k people makes exactly k − 1 transfers (biggest debtor pays biggest creditor). That reaches the lower bound, so it is the minimum.')}</p>
    <p class="math">${T('przelewy', 'transfers')} = n − g ≤ n − 1 &nbsp;·&nbsp; ${T('suma przelewów', 'money moved')} = Σ ${T('dodatnich sald', 'positive balances')} &nbsp;·&nbsp; ${T('nikt nie płaci i nie dostaje jednocześnie', 'nobody both pays and receives')}</p>
    <p class="qed">✓ ${T('2 000 grup porównanych z minimum liczonym siłowo, 3 000 losowych grup rozliczonych do 0, ten sam plan niezależnie od kolejności danych', '2,000 groups compared with a brute-force minimum, 3,000 random groups settled to 0, the same plan whatever the order of the data')}</p></div>
  <div class="proof"><h3>6. ${T('Inne waluty', 'Other currencies')}</h3>
    <p>${T('Wydatek w innej walucie zapamiętuje kwotę, podział w tej walucie i kurs (6 miejsc po przecinku, jako liczba całkowita: 4,2537 = 4 253 700). Do sald przeliczamy go na walutę grupy: kwota K·kurs zaokrąglona do grosza, a każdy udział u·kurs zaokrąglony w dół; brakujące grosze trafiają do największych reszt (remis: niższy identyfikator osoby). Liczymy na liczbach całkowitych (BigInt), więc wynik jest identyczny na każdym telefonie. Spłaty i rozliczenie są w walucie grupy, więc twierdzenia 4 i 5 działają bez zmian.', 'An expense in another currency keeps its amount, its split in that currency and the rate (6 decimals, as a whole number: 4.2537 = 4,253,700). For the balances it is converted to the group’s currency: amount K·rate rounded to the cent, each share s·rate rounded down; the missing cents go to the largest remainders (ties: the lower person id). The maths uses whole numbers (BigInt), so the result is identical on every phone. Payments and settling up are in the group’s currency, so claims 4 and 5 hold unchanged.')}</p>
    <p class="math">Σ ${T('udziały', 'shares')}′ = round(K·${T('kurs', 'rate')}) &nbsp;·&nbsp; |${T('udział', 'share')}′ − ${T('udział', 'share')}·${T('kurs', 'rate')}| &lt; 1 ${T('grosz', 'cent')} &nbsp;·&nbsp; Σ ${T('salda', 'balances')} = 0</p>
    <p class="qed">✓ ${T('20 000 losowych wydatków (kursy 0,0001–50, kwoty do 100 000), 3 000 sprawdzeń niezależności od kolejności, 2 000 grup z mieszanymi walutami rozliczonych do 0', '20,000 random expenses (rates 0.0001–50, amounts up to 100,000), 3,000 order-independence checks, 2,000 mixed-currency groups settled to 0')}</p></div>
</div></section>

<section id="przyklady"><div class="wrap">
  <div class="label">${T('Przykłady', 'Examples')}</div>
  <h2>${T('Przed i po uproszczeniu', 'Before and after simplifying')}</h2>
  <p class="lead">${T('„Przed” to plan bez upraszczania: każdy oddaje każdemu, komu jest winien (długi między tymi samymi dwiema osobami są już skompensowane). „Po” to plan SplitFree. Oba plany doprowadzają wszystkich do zera, ale „po” wymaga mniej przelewów.', '“Before” is the plan without simplifying: everyone pays back everyone they owe (debts between the same two people already netted). “After” is the SplitFree plan. Both bring everyone to zero, but “after” needs fewer transfers.')}</p>
  ${scenarioHtml}
</div></section>

${
  shots.length
    ? `<section id="zrzuty" class="alt"><div class="wrap">
  <div class="label">${T('Zrzuty ekranu', 'Screenshots')}</div>
  <h2>${T('Ta sama matematyka w aplikacji', 'The same maths in the app')}</h2>
  <p class="lead">${T('Aplikacja uruchomiona w przeglądarce (Expo web, ten sam kod co na Androidzie) i przeklikana automatem (Playwright). Dane z przykładów „Chorwacja 2027”, „Mieszkanie” i „Wiedeń i Budapeszt” powyżej.', 'The app running in a browser (Expo web, the same code as on Android), clicked through by a script (Playwright). The data from the “Croatia 2027”, “Shared flat” and “Vienna and Budapest” examples above.')}</p>
  <div class="gallery">${gallery}</div>
</div></section>`
    : ''
}

<section id="testy"><div class="wrap">
  <div class="label">${T('Testy automatyczne', 'Automated tests')}</div>
  <h2>${T('Każdy commit jest sprawdzany', 'Every commit is checked')}</h2>
  <p class="lead">${T('Testy Jest uruchamiają się w GitHub Actions przy każdej zmianie. Losowe przypadki mają stałe ziarno, więc każdy przebieg sprawdza dokładnie to samo. Kod testów', 'Jest tests run in GitHub Actions on every change. Random cases use a fixed seed, so every run checks exactly the same cases. Test code')}: <a href="${REPO}/blob/main/__tests__/proofs.test.ts">__tests__/proofs.test.ts</a>.</p>
  ${testsHtml}
</div></section>

<footer><div class="wrap"><p><b>SplitFree</b> · <a href="${REPO}">GitHub</a> · <a href="${home}">${T('Strona główna', 'Home')}</a></p></div></footer>
</body>
</html>
`;
}

