/**
 * Cloud sync between phones, end to end: each "phone" is its own copy of the
 * app's SQLite and sync code; the cloud is a real PostgreSQL with the app's
 * schema and row-level security (see helpers/pgRemote.ts).
 * Skipped when PGTEST_URL is not set (CI sets it).
 */
import type { Pool } from 'pg';

import type * as SyncModule from '@/cloud/sync';
import type * as DbModule from '@/db/database';

import { pgRemote, setupDatabase } from './helpers/pgRemote';

jest.mock('expo-sqlite', () => require('./helpers/sqlite'));

const URL = process.env.PGTEST_URL;
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';

type Phone = { db: typeof DbModule; sync: typeof SyncModule; remote: SyncModule.Remote; run: () => Promise<SyncModule.SyncResult> };

let pool: Pool;

function phone(uid: string | null): Phone {
  let db!: typeof DbModule;
  let sync!: typeof SyncModule;
  jest.isolateModules(() => {
    jest.doMock('expo-sqlite', () => require('./helpers/sqlite'));
    db = require('@/db/database');
    sync = require('@/cloud/sync');
  });
  const remote = pgRemote(pool, uid);
  return { db, sync, remote, run: () => sync.sync(remote) };
}

const balancesOf = async (p: Phone, groupId: string) => {
  const o = await p.db.groupOverview(groupId);
  return Object.fromEntries(o.members.map((m) => [m.name, o.balances.get(m.id) ?? 0]));
};

const equal = (groupId: string, p: Phone, paidBy: string, amount: number, between: string[], title = 'x') =>
  p.db.addExpense({
    groupId,
    kind: 'expense',
    title,
    amount,
    paidBy,
    date: '2026-12-16',
    category: null,
    note: null,
    shares: between.map((memberId, i) => ({ memberId, amount: Math.floor(amount / between.length) + (i < amount % between.length ? 1 : 0) })),
  });

(URL ? describe : describe.skip)('cloud sync (PostgreSQL with row-level security)', () => {
  beforeAll(async () => {
    pool = await setupDatabase(URL!, [A, B, C]);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('shares a group, a friend joins with the code, both phones end up the same', async () => {
    const a = phone(A);
    const b = phone(B);
    const c = phone(C);

    // Phone A: a local group with an expense, then shared.
    const gid = await a.db.createGroup({ name: 'Chorwacja', currency: 'PLN', me: 'Ja', others: ['Ania', 'Bartek'] });
    const [me, ania, bartek] = (await a.db.listMembers(gid)).map((m) => m.id);
    await equal(gid, a, me, 30000, [me, ania, bartek], 'Paliwo');
    const code = await a.sync.shareGroup(a.remote, gid);
    expect(code).toMatch(/^[0-9A-F]{8}$/);
    expect((await a.db.getGroup(gid))?.cloud).toBe(true);

    // A stranger sees nothing and a wrong code gets nothing.
    await c.run();
    expect(await c.db.listGroups()).toEqual([]);
    expect(await c.sync.joinGroup(c.remote, 'NOPE1234')).toBeNull();

    // Phone B joins with the code (lower case works too) and gets everything.
    expect(await b.sync.joinGroup(b.remote, code!.toLowerCase())).toBe(gid);
    expect(await balancesOf(b, gid)).toEqual(await balancesOf(a, gid));
    expect((await b.db.listExpenses(gid)).map((e) => e.title)).toEqual(['Paliwo']);

    // B says "I am Bartek"; A learns who Bartek is.
    await b.db.claimMember(bartek, B);
    await b.run();
    await a.run();
    const bartekOnA = (await a.db.listMembers(gid)).find((m) => m.id === bartek)!;
    expect(bartekOnA.userId).toBe(B);
    expect(bartekOnA.isMe).toBe(false);
    expect((await b.db.listMembers(gid)).find((m) => m.isMe)?.name).toBe('Bartek');

    // B adds an expense, A adds a payment, both sync: same balances, same transfers.
    await equal(gid, b, bartek, 9000, [ania, bartek], 'Lody');
    await b.run();
    const { transfers } = await a.db.groupOverview(gid);
    await a.db.addPayment(gid, transfers[0], '2026-12-16');
    await a.run();
    await b.run();
    await a.run();
    expect(await balancesOf(b, gid)).toEqual(await balancesOf(a, gid));
    expect((await b.db.groupOverview(gid)).transfers).toEqual((await a.db.groupOverview(gid)).transfers);
    expect((await b.db.listExpenses(gid)).length).toBe(3);

    // A deletes an expense; it disappears on B.
    const lody = (await a.db.listExpenses(gid)).find((e) => e.title === 'Lody')!;
    await a.db.deleteExpense(lody.id);
    await a.run();
    await b.run();
    expect((await b.db.listExpenses(gid)).map((e) => e.title).sort()).toEqual(['', 'Paliwo']);
    expect(await balancesOf(b, gid)).toEqual(await balancesOf(a, gid));

    // Still nothing for the stranger.
    await c.run();
    expect(await c.db.listGroups()).toEqual([]);
  });

  it('keeps offline changes until they are sent', async () => {
    const a = phone(A);
    const b = phone(B);
    const gid = await a.db.createGroup({ name: 'Mieszkanie', currency: 'EUR', me: 'Ja', others: ['Bob'] });
    const [me, bob] = (await a.db.listMembers(gid)).map((m) => m.id);
    const code = await a.sync.shareGroup(a.remote, gid);
    await b.sync.joinGroup(b.remote, code!);

    // B is offline: two expenses wait on the phone.
    await equal(gid, b, bob, 1000, [me, bob], 'Chleb');
    await equal(gid, b, bob, 2001, [me, bob], 'Prąd');
    // A syncs meanwhile and sees nothing new.
    await a.run();
    expect((await a.db.listExpenses(gid)).length).toBe(0);
    // B comes online.
    const r = await b.run();
    expect(r.pushed).toBe(2);
    await a.run();
    expect((await a.db.listExpenses(gid)).map((e) => e.title).sort()).toEqual(['Chleb', 'Prąd']);
    expect(await balancesOf(a, gid)).toEqual(await balancesOf(b, gid));
    // A sync with nothing to do sends nothing.
    expect((await a.run()).pushed).toBe(0);
  });

  it('passes an expense in another currency with its rate, both phones get the same balances', async () => {
    const a = phone(A);
    const b = phone(B);
    const gid = await a.db.createGroup({ name: 'Praga', currency: 'PLN', me: 'Ja', others: ['Ola', 'Piotr'] });
    const [me, ola, piotr] = (await a.db.listMembers(gid)).map((m) => m.id);
    const code = await a.sync.shareGroup(a.remote, gid);
    await b.sync.joinGroup(b.remote, code!);
    await a.db.addExpense({
      groupId: gid, kind: 'expense', title: 'Piwo', amount: 100000, currency: 'CZK', rate: 172_300,
      paidBy: me, date: '2026-12-16', category: null, note: null,
      shares: [{ memberId: me, amount: 33334 }, { memberId: ola, amount: 33333 }, { memberId: piotr, amount: 33333 }],
    });
    await a.run();
    await b.run();
    const [e] = await b.db.listExpenses(gid);
    expect(e).toMatchObject({ amount: 100000, currency: 'CZK', rate: 172_300 });
    expect(await balancesOf(b, gid)).toEqual(await balancesOf(a, gid));
    expect(await balancesOf(b, gid)).toEqual({ Ja: 11486, Ola: -5743, Piotr: -5743 }); // 1000 CZK × 0,1723 = 172,30 PLN
  });

  it('passes edits, categories, notes and renamed people to the other phone', async () => {
    const a = phone(A);
    const b = phone(B);
    const gid = await a.db.createGroup({ name: 'Edycje', currency: 'PLN', me: 'Ja', others: ['Ola', 'Piotr'] });
    const [me, ola, piotr] = (await a.db.listMembers(gid)).map((m) => m.id);
    const e = await equal(gid, a, me, 3000, [me, ola, piotr], 'Pizza');
    const code = await a.sync.shareGroup(a.remote, gid);
    await b.sync.joinGroup(b.remote, code!);

    // A changes the expense: different amount, payer, split (shares), category, date and note.
    await a.db.updateExpense(e, {
      title: 'Pizza i cola',
      amount: 4000,
      paidBy: ola,
      date: '2026-12-15',
      category: 'food',
      note: 'Na plaży',
      shares: [
        { memberId: me, amount: 2000 },
        { memberId: piotr, amount: 2000 },
      ],
    });
    await a.db.renameMember(piotr, 'Piotrek');
    await a.run();
    await b.run();
    const got = await b.db.getExpense(e);
    expect(got).toMatchObject({ title: 'Pizza i cola', amount: 4000, paidBy: ola, date: '2026-12-15', category: 'food', note: 'Na plaży' });
    expect(got!.shares.map((x) => x.memberId).sort()).toEqual([me, piotr].sort());
    expect((await b.db.listMembers(gid)).map((m) => m.name)).toContain('Piotrek');
    expect(await balancesOf(b, gid)).toEqual(await balancesOf(a, gid));

    // B adds a person; A gets them.
    await b.db.addMember(gid, 'Zosia');
    await b.run();
    await a.run();
    expect((await a.db.listMembers(gid)).map((m) => m.name)).toContain('Zosia');
  });

  it('lets only the founder rename a shared group', async () => {
    const a = phone(A);
    const b = phone(B);
    const gid = await a.db.createGroup({ name: 'Stara nazwa', currency: 'PLN', me: 'Ja', others: ['Ola'] });
    expect(a.db.canRenameGroup((await a.db.getGroup(gid))!, null)).toBe(true); // only on this phone
    const code = await a.sync.shareGroup(a.remote, gid);
    await b.sync.joinGroup(b.remote, code!);
    const onA = (await a.db.getGroup(gid))!;
    const onB = (await b.db.getGroup(gid))!;
    expect(onA.owner).toBe(A);
    expect(onB.owner).toBe(A);
    expect(a.db.canRenameGroup(onA, A)).toBe(true);
    expect(b.db.canRenameGroup(onB, B)).toBe(false);

    // The founder renames: everyone gets the new name.
    await a.db.renameGroup(gid, '  Nowa nazwa ');
    await a.run();
    await b.run();
    expect((await b.db.getGroup(gid))?.name).toBe('Nowa nazwa');

    // Someone else's rename (e.g. an old app) is ignored by the cloud and corrected on their phone; sync keeps working.
    await b.db.renameGroup(gid, 'Przejęta');
    await b.run();
    await b.run();
    expect((await b.db.getGroup(gid))?.name).toBe('Nowa nazwa');
    await a.run();
    expect((await a.db.getGroup(gid))?.name).toBe('Nowa nazwa');
  });

  it('deletes an account: own groups go, shared ones pass to a friend without the name', async () => {
    const [D, E] = ['00000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-00000000000e'];
    for (const u of [D, E]) await pool.query('insert into auth.users (id, email) values ($1, $2)', [u, `${u.slice(-4)}@test`]);
    const d = phone(D);
    const e = phone(E);
    const make = (name: string) => d.db.createGroup({ name, currency: 'PLN', me: 'Dorota', others: ['Ewa'] });
    const [local, alone, shared] = [await make('Tylko w telefonie'), await make('Sama w chmurze'), await make('Wspólna')];
    const ids = async (gid: string) => (await d.db.listMembers(gid)).map((m) => m.id);
    for (const gid of [local, alone, shared]) {
      const [me, ewa] = await ids(gid);
      await equal(gid, d, me, 5000, [me, ewa], 'Obiad');
    }
    await d.sync.shareGroup(d.remote, alone);
    const code = await d.sync.shareGroup(d.remote, shared);
    const [dorota, ewa] = await ids(shared);
    await e.sync.joinGroup(e.remote, code!);
    await e.db.claimMember(ewa, E);
    await e.run();
    await expect(pgRemote(pool, null).rpc('delete_my_account', {})).rejects.toThrow(/permission denied/);

    await d.sync.deleteAccountData(d.remote);

    // The phone keeps only the group that was never shared.
    expect((await d.db.listGroups()).map((g) => g.name)).toEqual(['Tylko w telefonie']);
    expect((await d.db.listExpenses(local)).length).toBe(1);
    // The cloud: no account, no group of hers alone, nothing linked to her.
    const count = async (sql: string, p: unknown[]) => Number((await pool.query(`select count(*) as n from ${sql}`, p)).rows[0].n);
    expect(await count('auth.users where id = $1', [D])).toBe(0);
    expect(await count('public.groups where id = $1 or owner = $2', [alone, D])).toBe(0);
    expect(await count('public.expenses where group_id = $1 or created_by = $2', [alone, D])).toBe(0);
    expect(await count('public.members where user_id = $1 or (group_id = $2 and name = $3)', [D, shared, 'Dorota'])).toBe(0);

    // The friend founds the group now, the balances are the same, the name is gone, sync works.
    await e.run();
    expect((await e.db.getGroup(shared))?.owner).toBe(E);
    expect((await e.db.listMembers(shared)).find((m) => m.id === dorota)?.name).toBe('Usunięte konto · Deleted account');
    expect(await balancesOf(e, shared)).toEqual({ Ewa: -2500, 'Usunięte konto · Deleted account': 2500 });
    await e.db.renameGroup(shared, 'Moja');
    await e.run();
    expect((await e.db.getGroup(shared))?.name).toBe('Moja');
  });

  it('does not let a signed-out phone or a stranger write into a group', async () => {
    const a = phone(A);
    const gid = await a.db.createGroup({ name: 'Prywatna', currency: 'PLN', me: 'Ja', others: ['X'] });
    await a.sync.shareGroup(a.remote, gid);
    const [me] = (await a.db.listMembers(gid)).map((m) => m.id);
    const stranger = pgRemote(pool, C);
    await expect(
      stranger.upsert('expenses', [{ id: '11111111-1111-4111-8111-111111111111', group_id: gid, title: 'hack', amount: 1, currency: 'PLN', paid_by: me, date: '2026-12-16' }]),
    ).rejects.toThrow(/row-level security/);
    await expect(pgRemote(pool, null).select('groups')).rejects.toThrow(/permission denied/);
    expect(await stranger.select('members', { eq: { group_id: gid } })).toEqual([]);
  });
});

describe('server timestamps', () => {
  it('reads both PostgREST and PostgreSQL formats', () => {
    const { toMillis } = require('@/cloud/sync') as typeof SyncModule;
    const ms = Date.UTC(2026, 11, 16, 13, 0, 0, 123);
    expect(toMillis('2026-12-16T13:00:00.123456+00:00')).toBe(ms);
    expect(toMillis('2026-12-16 13:00:00.123456+00')).toBe(ms);
    expect(toMillis('2026-12-16 15:00:00.123+02')).toBe(ms);
    expect(toMillis('garbage')).toBe(0);
  });
});
