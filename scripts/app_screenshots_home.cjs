/**
 * The four screenshots at the top of the website's home page
 * (site-assets/home/{pl,en}-{groups,expenses,new,balance}.webp).
 * Setup is the same as scripts/app_screenshots.cjs (Expo web on :8099), then:
 *
 *   node scripts/app_screenshots_home.cjs /tmp/shots
 *   # then convert to .webp into site-assets/home/
 *
 * Polish: a group in złoty, paid in euro. English: a group in pounds, paid in euro.
 * The exchange-rate services are answered by the script.
 */
const { mkdirSync } = require('node:fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/shots';

const TEXTS = {
  pl: {
    locale: 'pl-PL', currency: 'PLN', rate: 4.2537, me: 'Jan', others: ['Ania', 'Bartek', 'Kasia'],
    newGroup: 'Nowa grupa', name: 'np. Chorwacja 2027', people: 'Ania, Bartek, Kasia', create: 'Utwórz grupę',
    expense: 'Wydatek', save: 'Zapisz', groups: 'Grupy', balance: 'Saldo', live: 'Kurs bieżący', num: (s) => s,
    trip: 'Chorwacja', flat: 'Mieszkanie', gift: 'Prezent dla Oli',
    flatItems: [['Internet', '89', 0], ['Prąd', '214,60', 1], ['Środki czystości', '63,40', 0]],
    giftItems: [['Prezent', '240', 2]],
    ski: 'Narty w Alpach', skiItems: [['Skipassy', '1860', 1], ['Domek', '3200', 0]],
    items: [['Nocleg, 5 nocy', '2480', 0, '2026-08-10'], ['Paliwo', '412,50', 1, '2026-08-10'], ['Zakupy', '286,30', 2, '2026-08-11'], ['Bilety na prom', '64', 3, '2026-08-12', 'EUR'], ['Obiad w Splicie', '92,50', 1, '2026-08-13', 'EUR']],
    fresh: ['Kolacja nad morzem', '118', 2],
  },
  en: {
    locale: 'en-GB', currency: 'GBP', rate: 0.8642, me: 'Mark', others: ['Anna', 'Ben', 'Kate'],
    newGroup: 'New group', name: 'e.g. Croatia 2027', people: 'Anna, Ben, Kate', create: 'Create group',
    expense: 'Expense', save: 'Save', groups: 'Groups', balance: 'Balance', live: 'Current rate', num: (s) => s.replace(',', '.'),
    trip: 'Croatia', flat: 'Shared flat', gift: 'Gift for Olivia',
    flatItems: [['Internet', '32', 0], ['Electricity', '74,60', 1], ['Cleaning supplies', '18,40', 0]],
    giftItems: [['Gift', '60', 2]],
    ski: 'Skiing in the Alps', skiItems: [['Ski passes', '420', 1], ['Cabin', '780', 0]],
    items: [['Hotel, 5 nights', '640', 0, '2026-08-10'], ['Fuel', '96,50', 1, '2026-08-10'], ['Groceries', '71,30', 2, '2026-08-11'], ['Ferry tickets', '64', 3, '2026-08-12', 'EUR'], ['Lunch in Split', '92,50', 1, '2026-08-13', 'EUR']],
    fresh: ['Dinner by the sea', '118', 2],
  },
};

async function run(browser, lang) {
  const t = TEXTS[lang];
  const people = [t.me, ...t.others];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: t.locale, timezoneId: 'Europe/Warsaw', colorScheme: 'dark' });
  await ctx.clock.install({ time: new Date('2026-08-14T19:42:00+02:00') });
  // The group's colour comes from its random id: the same ids give the same colours on every run.
  await ctx.addInitScript(() => {
    let x = 7;
    crypto.randomUUID = () =>
      'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => {
        x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
        return (x >>> 28).toString(16);
      });
  });
  await ctx.route('https://api.github.com/**', (r) => r.abort()); // no "new APK" banner
  const json = (route, body) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' }, body: JSON.stringify(body) });
  await ctx.route('https://api.coinbase.com/**', (r) => json(r, { data: { currency: 'EUR', rates: { [t.currency]: String(t.rate) } } }));
  await ctx.route('https://api.frankfurter.dev/**', (r) => json(r, { date: '2026-08-13', base: 'EUR', quote: t.currency, rate: t.rate }));

  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  const shot = async (name) => {
    await p.evaluate(() => document.activeElement?.blur());
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/${lang}-${name}.png` });
    console.log('shot', lang, name);
  };
  /** Clicks the text on the screen in front: tabs and screens underneath stay in the page and hold the same texts. */
  const click = async (text) => {
    const all = p.locator(`text="${text}" >> visible=true`);
    for (let i = (await all.count()) - 1; i >= 0; i--) {
      const inFront = await all.nth(i).evaluate((el) => {
        el.scrollIntoView({ block: 'nearest' });
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      if (inFront) return all.nth(i).click();
    }
    throw new Error(`"${text}" is not on the screen in front`);
  };

  const addGroup = async (name, others) => {
    await click(t.groups);
    await p.waitForTimeout(400);
    await click(t.newGroup);
    await p.getByPlaceholder(t.name).fill(name);
    await p.locator('input >> visible=true').nth(1).fill(t.me);
    await p.getByPlaceholder(t.people).fill(others.join(', '));
    await click(t.currency);
    await click(t.create);
    await p.waitForTimeout(900);
  };
  const fillExpense = async ([title, amount, payer, date, currency]) => {
    await click(t.expense);
    await p.waitForTimeout(500);
    await p.getByTestId('title').fill(title);
    if (date) await p.getByPlaceholder('2026-12-31').fill(date);
    if (currency) {
      await p.locator(`text="${currency}" >> visible=true`).first().click();
      await p.waitForTimeout(500);
    }
    await p.getByTestId('amount').fill(t.num(amount));
    await p.locator(`text="${people[payer]}" >> visible=true`).first().click();
  };
  const addExpense = async (item) => {
    await fillExpense(item);
    await click(t.save);
    await p.waitForTimeout(600);
  };

  await p.goto('http://localhost:8099/');
  await p.locator(`text="${t.newGroup}" >> visible=true`).last().waitFor();
  await addGroup(t.ski, t.others);
  for (const i of t.skiItems) await addExpense(i);
  await addGroup(t.gift, t.others);
  for (const i of t.giftItems) await addExpense(i);
  await addGroup(t.flat, t.others.slice(0, 2));
  for (const i of t.flatItems) await addExpense(i);
  await addGroup(t.trip, t.others);
  for (const i of t.items) await addExpense(i);

  await shot('expenses');
  await click(t.groups);
  await shot('groups');
  await click(t.balance);
  await shot('balance');
  await p.goBack();
  await p.goto('http://localhost:8099/');
  await p.locator(`text="${t.expense}" >> visible=true`).last().waitFor();
  await fillExpense([...t.fresh, null, 'EUR']);
  await p.getByText(t.live).waitFor();
  await shot('new');
  await ctx.close();
}

(async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  await Promise.all(Object.keys(TEXTS).map((lang) => run(browser, lang)));
  await browser.close();
})();
