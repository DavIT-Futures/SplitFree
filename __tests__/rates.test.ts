import { findRate, parseCoinbase, parseFrankfurter } from '@/rates';

const mockMeta = new Map<string, string>();
jest.mock('@/db/database', () => ({
  getMeta: async (k: string) => mockMeta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void mockMeta.set(k, v),
}));

type Answer = { ok: boolean; status: number; json(): Promise<unknown> };
const ok = (body: unknown): Answer => ({ ok: true, status: 200, json: async () => body });
const down: Answer = { ok: false, status: 503, json: async () => ({}) };
const NOW = new Date(2026, 11, 17, 14, 5); // local 2026-12-17 14:05

/** A fake internet: answers by host, records the URLs asked. */
function net(live: Answer | 'offline', daily: Answer | 'offline') {
  const urls: string[] = [];
  const fetchFn = async (url: string) => {
    urls.push(url);
    const a = url.includes('coinbase') ? live : daily;
    if (a === 'offline') throw new Error('Network request failed');
    return a;
  };
  return { urls, fetchFn };
}

const coinbase = ok({ data: { currency: 'EUR', rates: { PLN: '4.25371234', USD: '1.04' } } });
const frankfurter = ok({ date: '2026-12-16', base: 'EUR', quote: 'PLN', rate: 4.2537 });

describe('exchange rates', () => {
  beforeEach(() => mockMeta.clear());

  it('reads both answers and rejects the wrong pair', () => {
    expect(parseFrankfurter({ date: '2026-12-15', base: 'EUR', quote: 'PLN', rate: 4.2537 }, 'EUR', 'PLN')).toEqual({ rate: 4_253_700, date: '2026-12-15' });
    expect(parseFrankfurter({ date: '2026-12-15', base: 'USD', quote: 'PLN', rate: 4 }, 'EUR', 'PLN')).toBeNull();
    expect(parseFrankfurter({ error: 'not found' }, 'EUR', 'PLN')).toBeNull();
    expect(parseCoinbase({ data: { currency: 'EUR', rates: { PLN: '4.25371234' } } }, 'EUR', 'PLN')).toBe(4_253_712);
    expect(parseCoinbase({ data: { currency: 'USD', rates: { PLN: '4' } } }, 'EUR', 'PLN')).toBeNull();
    expect(parseCoinbase({ data: { currency: 'EUR', rates: {} } }, 'EUR', 'PLN')).toBeNull();
    expect(parseCoinbase({ errors: [{ id: 'invalid_request' }] }, 'EUR', 'PLN')).toBeNull();
  });

  it('today: the current market rate', async () => {
    const n = net(coinbase, frankfurter);
    expect(await findRate('EUR', 'PLN', '2026-12-17', n.fetchFn, NOW)).toEqual({ rate: 4_253_712, date: '2026-12-17', source: 'live', time: NOW.toISOString() });
    expect(n.urls).toEqual(['https://api.coinbase.com/v2/exchange-rates?currency=EUR']);
  });

  it('today without the market source: the latest central-bank rate', async () => {
    const n = net(down, frankfurter);
    expect(await findRate('EUR', 'PLN', '2026-12-17', n.fetchFn, NOW)).toEqual({ rate: 4_253_700, date: '2026-12-16', source: 'online' });
    expect(n.urls[1]).toBe('https://api.frankfurter.dev/v2/rate/EUR/PLN');
  });

  it('a past day: the central-bank rate of that day, never the current one', async () => {
    const n = net(coinbase, frankfurter);
    expect(await findRate('EUR', 'PLN', '2026-12-13', n.fetchFn, NOW)).toEqual({ rate: 4_253_700, date: '2026-12-16', source: 'online' });
    expect(n.urls).toEqual(['https://api.frankfurter.dev/v2/rate/EUR/PLN?date=2026-12-13']);
  });

  it('offline: the last saved rate, or nothing', async () => {
    await findRate('EUR', 'PLN', '2026-12-17', net(coinbase, frankfurter).fetchFn, NOW);
    const off = net('offline', 'offline');
    expect(await findRate('EUR', 'PLN', '2026-12-17', off.fetchFn, NOW)).toEqual({ rate: 4_253_712, date: '2026-12-17', source: 'saved', time: NOW.toISOString() });
    expect(await findRate('USD', 'PLN', '2026-12-17', off.fetchFn, NOW)).toBeNull();
  });

  it('needs no lookup for the same currency', async () => {
    const f = jest.fn();
    expect(await findRate('PLN', 'PLN', '2026-12-14', f)).toMatchObject({ rate: 1_000_000 });
    expect(f).not.toHaveBeenCalled();
  });

  it('rejects non-object payloads and invalid or corrupt saved cache entries', async () => {
    expect(parseFrankfurter(null, 'EUR', 'PLN')).toBeNull();
    expect(parseFrankfurter('4.25', 'EUR', 'PLN')).toBeNull();

    const off = net('offline', 'offline');
    mockMeta.set('rate:EUR:PLN', '{bad json');
    expect(await findRate('EUR', 'PLN', '2026-12-17', off.fetchFn, NOW)).toBeNull();

    mockMeta.set('rate:EUR:PLN', JSON.stringify({ rate: 0, date: '2026-12-17' }));
    expect(await findRate('EUR', 'PLN', '2026-12-17', off.fetchFn, NOW)).toBeNull();
  });
});
