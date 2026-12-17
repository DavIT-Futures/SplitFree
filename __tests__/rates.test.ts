import { findRate, parseFrankfurter } from '@/rates';

const mockMeta = new Map<string, string>();
jest.mock('@/db/database', () => ({
  getMeta: async (k: string) => mockMeta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void mockMeta.set(k, v),
}));

const answer = (body: unknown, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => body });

describe('exchange rates', () => {
  beforeEach(() => mockMeta.clear());

  it('reads Frankfurter answers and rejects the wrong pair', () => {
    expect(parseFrankfurter({ date: '2026-12-15', base: 'EUR', quote: 'PLN', rate: 4.2537 }, 'EUR', 'PLN')).toEqual({ rate: 4_253_700, date: '2026-12-15' });
    expect(parseFrankfurter({ date: '2026-12-15', base: 'USD', quote: 'PLN', rate: 4 }, 'EUR', 'PLN')).toBeNull();
    expect(parseFrankfurter({ error: 'not found' }, 'EUR', 'PLN')).toBeNull();
  });

  it('asks for the day of the expense, then works offline with the saved rate', async () => {
    const urls: string[] = [];
    const online = jest.fn(async (url: string) => {
      urls.push(url);
      return answer({ date: '2026-12-12', base: 'EUR', quote: 'PLN', rate: 4.2537 })();
    });
    expect(await findRate('EUR', 'PLN', '2026-12-13', online)).toEqual({ rate: 4_253_700, date: '2026-12-12', source: 'online' });
    expect(urls).toEqual(['https://api.frankfurter.dev/v2/rate/EUR/PLN?date=2026-12-13']);

    const offline = async () => {
      throw new Error('Network request failed');
    };
    expect(await findRate('EUR', 'PLN', '2026-12-14', offline)).toEqual({ rate: 4_253_700, date: '2026-12-12', source: 'saved' });
    expect(await findRate('USD', 'PLN', '2026-12-14', offline)).toBeNull();
    expect(await findRate('EUR', 'PLN', '2026-12-14', answer({}, false))).toMatchObject({ source: 'saved' });
  });

  it('needs no lookup for the same currency', async () => {
    const f = jest.fn();
    expect(await findRate('PLN', 'PLN', '2026-12-14', f)).toMatchObject({ rate: 1_000_000 });
    expect(f).not.toHaveBeenCalled();
  });
});
