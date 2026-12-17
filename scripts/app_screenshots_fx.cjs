/**
 * Screenshots of expenses in other currencies for the "Testy i dowody" page:
 * the "Wiedeń i Budapeszt" example from scripts/site_proofs.mjs, typed into the
 * app. Setup is the same as scripts/app_screenshots.cjs (Expo web on :8099).
 *
 *   node scripts/app_screenshots_fx.cjs /tmp/shots
 *
 * The exchange-rate services are answered by the script with the same rates as
 * the example (EUR 4,2537, HUF 0,010812), so the numbers must match the page.
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/shots';
const RATES = { EUR: 4.2537, HUF: 0.010812 };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', colorScheme: 'dark' });
  // Current rates (today's expenses), same numbers as the example.
  await ctx.route('https://api.coinbase.com/**', (route) => {
    const from = new URL(route.request().url()).searchParams.get('currency');
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' },
      body: JSON.stringify({ data: { currency: from, rates: { PLN: String(RATES[from]) } } }),
    });
  });
  await ctx.route('https://api.frankfurter.dev/**', (route) => {
    const [, from, to] = new URL(route.request().url()).pathname.match(/rate\/(\w+)\/(\w+)/) ?? [];
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' },
      body: JSON.stringify({ date: '2026-12-16', base: from, quote: to, rate: RATES[from] }),
    });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  const shot = async (name) => {
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/${name}.png` });
    console.log('shot', name);
  };
  const click = (t) => p.locator(`text="${t}" >> visible=true`).last().click();

  await p.goto('http://localhost:8099/');
  await p.waitForTimeout(3000);
  await click('Nowa grupa');
  await p.waitForTimeout(800);
  await p.getByPlaceholder('np. Chorwacja 2027').fill('Wiedeń i Budapeszt');
  await p.locator('input').nth(1).fill('Ty');
  await p.getByPlaceholder('Ania, Bartek, Kasia').fill('Ania, Bartek');
  await click('Utwórz grupę');
  await p.waitForTimeout(1200);

  const addExpense = async (title, amount, payer, setup, shotName) => {
    await click('Wydatek');
    await p.waitForTimeout(800);
    await p.getByTestId('title').fill(title);
    await setup();
    await p.getByTestId('amount').fill(amount);
    await p.locator(`text="${payer}" >> visible=true`).first().click();
    if (shotName) await shot(shotName);
    await click('Zapisz');
    await p.waitForTimeout(1000);
  };

  await addExpense('Hotel', '360', 'Ty', async () => {
    await p.locator('text="EUR" >> visible=true').first().click();
    await p.getByText('Kurs bieżący').waitFor();
  }, '13-waluta-euro');
  await addExpense('Kolacja', '45000', 'Ania', async () => {
    await p.getByTestId('currency-other').fill('HUF');
    await p.getByText('Kurs bieżący').waitFor();
    await click('Procentowo');
    await p.getByTestId('percent-0').fill('30');
    await p.getByTestId('percent-1').fill('30');
    await p.getByTestId('percent-2').fill('40');
  });
  await addExpense('Bilety', '213,90', 'Bartek', async () => {
    await p.locator('text="Ania" >> visible=true').nth(1).click();
  });
  await shot('14-waluty-saldo');
  await p.mouse.wheel(0, 1200);
  await shot('15-waluty-lista');
  await b.close();
})();
