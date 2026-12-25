/**
 * Graphics for the Google Play listing, in Polish and English, written to
 * store/google-play/: icon-512.png, {pl,en}/feature-graphic.png (1024×500) and
 * {pl,en}/1..4-*.png (phone screenshots, 1080×1920, 24-bit PNG without alpha).
 *
 *   # screenshots of the app first: see app_screenshots_home.cjs, with
 *   # viewport 390×760 and deviceScaleFactor 2.5
 *   node scripts/store_graphics.cjs /tmp/shots
 *
 * Play's rules: no "free", "best", "new" or "download now" in the pictures,
 * captions under 20% of a screenshot.
 */
const { mkdirSync, readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const SHOTS = process.argv[2] || '/tmp/shots';
const OUT = 'store/google-play';

const SCREENS = [
  ['expenses', 'Wspólne wydatki w jednym miejscu', 'Shared expenses in one place'],
  ['balance', 'Kto komu ile, najmniej przelewów', 'Who owes whom, fewest transfers'],
  ['new', 'Dowolny podział, wiele walut', 'Split any way, many currencies'],
  ['groups', 'Osobna grupa na każdą okazję', 'A group for every occasion'],
];
const TAGLINE = { pl: 'Wspólne wydatki,<br>jasne rozliczenia', en: 'Shared expenses,<br>settled clearly' };

const FONT = '<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&display=block" rel="stylesheet">';
const png = (path) => `data:image/png;base64,${readFileSync(path).toString('base64')}`;

const screenshot = (lang, [name, pl, en]) => `<!DOCTYPE html><meta charset="utf-8">${FONT}<style>
  body { margin: 0; width: 1080px; height: 1920px; background: #3DDC97; overflow: hidden; }
  h1 { margin: 0; height: 320px; padding: 0 90px; display: flex; align-items: center; justify-content: center; text-align: center; text-wrap: balance; color: #06261A; font: 800 78px/1.05 'Bricolage Grotesque'; letter-spacing: -.025em; box-sizing: border-box; }
  img { display: block; width: 792px; margin: 0 auto; border: 14px solid #06261A; border-radius: 64px; }
</style><h1>${lang === 'pl' ? pl : en}</h1><img src="${png(`${SHOTS}/${lang}-${name}.png`)}">`;

/** The scene of the app icon (coin as the sun, sea, palm), stretched into a banner. */
const feature = (lang) => `<!DOCTYPE html><meta charset="utf-8">${FONT}<style>
  body { margin: 0; width: 1024px; height: 500px; overflow: hidden; position: relative; }
  svg { position: absolute; inset: 0; }
  div { position: absolute; left: 72px; top: 96px; color: #06261A; font-family: 'Bricolage Grotesque'; }
  b { display: block; font-size: 92px; font-weight: 800; letter-spacing: -.035em; line-height: 1; }
  span { display: block; margin-top: 16px; font-size: 38px; font-weight: 700; line-height: 1.12; letter-spacing: -.01em; }
</style>
<svg width="1024" height="500"><defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2CC9A0"/><stop offset=".5" stop-color="#3DDC97"/><stop offset=".85" stop-color="#FCD34D"/></linearGradient>
  <radialGradient id="gold" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".45" stop-color="#FBBF24"/><stop offset="1" stop-color="#D97706"/></radialGradient>
  <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E7490"/><stop offset="1" stop-color="#0F1B17"/></linearGradient></defs>
  <rect width="1024" height="500" fill="url(#sky)"/>
  <g transform="translate(500 -105) scale(.6)">
    <circle cx="420" cy="470" r="210" fill="url(#gold)"/><circle cx="420" cy="470" r="168" fill="none" stroke="#B9770E" stroke-width="12.6" opacity=".55"/>
    <text x="420" y="545.6" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="220.5" fill="#8A4F05">$</text>
    <path d="M-860 700 C -690 660, -520 740, -348 700 S 0 660, 164 700 S 512 740, 676 700 S 900 660, 1100 700 V1100 H-860 Z" fill="url(#sea)"/>
    <path d="M-860 760 C -690 725, -520 800, -348 760 S 0 725, 164 760 S 512 800, 676 760 S 900 725, 1100 760" fill="none" stroke="#99F6E4" stroke-width="10" opacity=".45"/>
    <path d="M455 805 Q 585 715 720 805 Z" fill="#FCD34D"/>
    <g fill="#0F1B17" transform="translate(512 512) scale(.88) translate(-532 -512)"><path d="M598 820 C 610 700, 640 590, 700 470 L 716 478 C 662 596, 634 704, 626 820 Z"/><path d="M706 470 C 650 420, 560 410, 490 450 C 560 440, 625 450, 700 486 Z"/><path d="M706 470 C 690 400, 640 350, 560 340 C 625 370, 665 410, 694 482 Z"/><path d="M706 470 C 740 400, 800 370, 870 380 C 805 395, 760 430, 718 486 Z"/><path d="M706 470 C 780 450, 850 480, 890 540 C 840 505, 780 490, 714 490 Z"/><path d="M706 470 C 720 410, 710 360, 680 320 C 735 360, 745 420, 716 484 Z"/></g>
  </g></svg>
<div><b>SplitFree</b><span>${TAGLINE[lang]}</span></div>`;

(async () => {
  const browser = await chromium.launch();
  const render = async (path, width, height, html) => {
    const p = await browser.newPage({ viewport: { width, height } });
    await p.setContent(html, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: `${OUT}/${path}` });
    await p.close();
  };
  // Play asks for a 32-bit icon: convert this one to RGBA afterwards (it has no transparency).
  const jobs = [render('icon-512.png', 512, 512, `<body style="margin:0"><img style="display:block;width:512px" src="${png('assets/images/icon.png')}">`)];
  for (const lang of ['pl', 'en']) {
    mkdirSync(`${OUT}/${lang}`, { recursive: true });
    jobs.push(render(`${lang}/feature-graphic.png`, 1024, 500, feature(lang)));
    SCREENS.forEach((s, i) => jobs.push(render(`${lang}/${i + 1}-${s[0]}.png`, 1080, 1920, screenshot(lang, s))));
  }
  await Promise.all(jobs);
  await browser.close();
})();
