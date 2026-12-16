/**
 * Clicks through the app in a browser and saves the screenshots used on the
 * "Testy i dowody" page (site-assets/proofs/). How to run it:
 *
 *   npm i --no-save react-native-web @expo/metro-runtime   # web deps, not shipped in the APK
 *   # metro.config.js (temporary): getDefaultConfig + config.resolver.assetExts.push('wasm')
 *   npx expo export -p web --output-dir /tmp/web
 *   # serve /tmp/web on :8099 with COOP same-origin + COEP require-corp
 *   #   (expo-sqlite on web needs SharedArrayBuffer), SPA fallback to index.html
 *   node scripts/app_screenshots.cjs /tmp/shots
 *   # then convert to .webp into site-assets/proofs/
 *
 * The data typed here is the same as the "Chorwacja 2027" and "Mieszkanie"
 * examples in scripts/site_proofs.mjs, so the numbers must match.
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/shots';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  const shot = async (name) => { await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); };
  const click = (t) => p.locator(`text="${t}" >> visible=true`).last().click();
  const fill = async (placeholderOrTestId, v, byTest) => {
    const l = byTest ? p.getByTestId(placeholderOrTestId) : p.getByPlaceholder(placeholderOrTestId);
    await l.fill(v);
  };
  await p.goto('http://localhost:8099/');
  await p.waitForTimeout(3000);
  await click('Nowa grupa');
  await p.waitForTimeout(800);
  await fill('np. Chorwacja 2027', 'Chorwacja 2027');
  await p.locator('input').nth(1).fill('Ty');
  await fill('Ania, Bartek, Kasia', 'Ania, Bartek, Kasia');
  await shot('01-nowa-grupa');
  await click('Utwórz grupę');
  await p.waitForTimeout(1200);

  const addExpense = async (title, amount, payer, setup, shotName) => {
    await click('Wydatek');
    await p.waitForTimeout(800);
    await p.getByTestId('title').fill(title);
    await p.getByTestId('amount').fill(amount);
    await p.locator(`text="${payer}" >> visible=true`).first().click();
    await setup();
    if (shotName) await shot(shotName);
    await click('Zapisz');
    await p.waitForTimeout(1000);
  };

  // 1) Equal: accommodation, 1440 zł paid by Ty
  await addExpense('Nocleg, 3 noce', '1440', 'Ty', async () => {}, '02-po-rowno');
  // 2) Percent: fuel 387,50 paid by Ania; car owner Bartek pays more
  await addExpense('Paliwo', '387,50', 'Ania', async () => {
    await click('Procentowo');
    await p.getByTestId('percent-0').fill('20');
    await p.getByTestId('percent-1').fill('20');
    await p.getByTestId('percent-2').fill('40');
    await p.getByTestId('percent-3').fill('10');
    await shot('03-procentowo-brakuje');
    await p.getByTestId('percent-3').fill('20');
  }, '04-procentowo-100');
  // 3) Exact: dinner 312,60 paid by Kasia
  await addExpense('Kolacja', '312,60', 'Kasia', async () => {
    await click('Dowolne kwoty');
    await p.getByTestId('exact-0').fill('95');
    await p.getByTestId('exact-1').fill('64,30');
    await p.getByTestId('exact-2').fill('88');
    await shot('05-dowolnie-zostalo');
    await p.getByTestId('exact-3').fill('65,30');
  }, '06-dowolnie-ok');
  // 4) Equal between three: groceries 213,90 by Bartek, without Kasia
  await addExpense('Zakupy', '213,90', 'Bartek', async () => {
    await p.locator('text="Kasia" >> visible=true').nth(1).click(); await shot('07-po-rowno-wybrane-osoby');
  });
  // 5) Ania paid Bartek back 50 zł earlier: exact, only Bartek
  await addExpense('Bilety na prom', '120', 'Bartek', async () => {
    await click('Dowolne kwoty');
    await p.getByTestId('exact-1').fill('60');
    await p.getByTestId('exact-3').fill('60');
  });
  await shot('08-saldo-i-rozliczenie');
  console.log(await p.innerText('body'));
  await p.mouse.wheel(0, 600);
  await shot('09-lista-wydatkow');
  // Settle everything with the check buttons
  for (let i = 0; i < 5; i++) {
    const btn = p.getByLabel('Zapisz spłatę');
    if (!(await btn.count())) break;
    await btn.first().click();
    await p.waitForTimeout(800);
  }
  await p.mouse.wheel(0, -2000);
  await shot('10-po-splatach');
  console.log('---- AFTER ----\n' + (await p.innerText('body')).slice(0, 400));

  // Second group: a chain and a circle of debts that simplify to one transfer.
  await p.goto('http://localhost:8099/');
  await p.waitForTimeout(2500);
  await click('Nowa grupa');
  await p.waitForTimeout(800);
  await fill('np. Chorwacja 2027', 'Mieszkanie');
  await p.locator('input').nth(1).fill('Ty');
  await fill('Ania, Bartek, Kasia', 'Ania, Bartek');
  await click('Utwórz grupę');
  await p.waitForTimeout(1200);
  const only = (i, v) => async () => { await click('Dowolne kwoty'); await p.getByTestId(`exact-${i}`).fill(v); };
  await addExpense('Internet', '90', 'Ty', only(1, '90'));
  await addExpense('Prąd', '90', 'Ania', only(2, '90'));
  await addExpense('Woda', '60', 'Bartek', only(0, '60'));
  await shot('11-lancuch-dlugow');
  console.log('---- FLAT ----\n' + (await p.innerText('body')).slice(0, 500));
  await p.goto('http://localhost:8099/');
  await p.waitForTimeout(2500);
  await shot('12-lista-grup');
  await b.close();
})();
