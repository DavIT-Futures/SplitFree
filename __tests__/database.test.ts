import type * as DbModule from '@/db/database';

jest.mock('expo-sqlite', () => require('./helpers/sqlite'));

type Db = typeof DbModule;

function freshDb(): Db {
  jest.resetModules();
  const sqlite = require('./helpers/sqlite') as typeof import('./helpers/sqlite');
  sqlite.databases.clear();
  return require('@/db/database') as Db;
}

describe('database', () => {
  it('runs the migrations and sets the schema version', async () => {
    const db = freshDb();
    const conn = await db.getDb();
    const row = await conn.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(3);
  });

  it('creates a group with me first and computes balances and transfers', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: ' Trip ', currency: 'PLN', me: 'Me', others: ['Ania', 'Bartek', ' '] });
    const members = await db.listMembers(id);
    expect(members.map((m) => [m.name, m.isMe])).toEqual([
      ['Me', true],
      ['Ania', false],
      ['Bartek', false],
    ]);
    const [me, ania, bartek] = members.map((m) => m.id);

    await db.addExpense({
      groupId: id,
      kind: 'expense',
      title: 'Fuel',
      amount: 30000,
      paidBy: me,
      date: '2026-12-15',
      category: null,
      note: null,
      shares: [
        { memberId: me, amount: 10000 },
        { memberId: ania, amount: 10000 },
        { memberId: bartek, amount: 10000 },
      ],
    });

    let o = await db.groupOverview(id);
    expect(o.group?.name).toBe('Trip');
    expect(o.balances.get(me)).toBe(20000);
    expect(o.transfers).toHaveLength(2);

    await db.addPayment(id, o.transfers[0], '2026-12-16');
    await db.addPayment(id, o.transfers[1], '2026-12-16');
    o = await db.groupOverview(id);
    expect(o.transfers).toEqual([]);
    expect([...o.balances.values()]).toEqual([0, 0, 0]);

    const groups = await db.listGroups();
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ name: 'Trip', members: 3, expenses: 1, myBalance: 0 });
  });

  it('rejects shares that do not add up', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: 'X', currency: 'EUR', me: 'Me', others: ['Bo'] });
    const [me] = (await db.listMembers(id)).map((m) => m.id);
    await expect(
      db.addExpense({ groupId: id, kind: 'expense', title: 'x', amount: 100, paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: me, amount: 99 }] }),
    ).rejects.toThrow('do not add up');
  });

  it('hides deleted expenses from balances', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: 'X', currency: 'EUR', me: 'Me', others: ['Bo'] });
    const [me, bo] = (await db.listMembers(id)).map((m) => m.id);
    const e = await db.addExpense({ groupId: id, kind: 'expense', title: 'x', amount: 100, paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: bo, amount: 100 }] });
    await db.deleteExpense(e);
    const o = await db.groupOverview(id);
    expect(o.expenses).toEqual([]);
    expect(o.balances.get(me)).toBe(0);
  });
});

describe('editing', () => {
  it('updates an expense, replaces its shares and marks it for sync', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: 'X', currency: 'PLN', me: 'Me', others: ['Bo', 'Cy'] });
    const [me, bo, cy] = (await db.listMembers(id)).map((m) => m.id);
    const e = await db.addExpense({ groupId: id, kind: 'expense', title: 'Pizza', amount: 300, paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: me, amount: 100 }, { memberId: bo, amount: 100 }, { memberId: cy, amount: 100 }] });
    await db.updateExpense(e, { title: ' Pizza i cola ', amount: 400, paidBy: bo, date: '2026-12-14', category: 'food', note: 'Na plaży', shares: [{ memberId: me, amount: 200 }, { memberId: cy, amount: 200 }] });
    const got = await db.getExpense(e);
    expect(got).toMatchObject({ title: 'Pizza i cola', amount: 400, paidBy: bo, date: '2026-12-14', category: 'food', note: 'Na plaży' });
    expect(got!.shares).toHaveLength(2);
    expect(got!.shares).toEqual(expect.arrayContaining([{ memberId: me, amount: 200 }, { memberId: cy, amount: 200 }]));
    const o = await db.groupOverview(id);
    expect(Object.fromEntries(o.balances)).toEqual({ [me]: -200, [bo]: 400, [cy]: -200 });
    await expect(db.updateExpense(e, { title: 'x', amount: 5, paidBy: me, date: '2026-12-14', category: null, note: null, shares: [{ memberId: me, amount: 4 }] })).rejects.toThrow('do not add up');
  });

  it('renames a person', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: 'X', currency: 'PLN', me: 'Me', others: ['Bo'] });
    const [, bo] = await db.listMembers(id);
    await db.renameMember(bo.id, ' Bożena ');
    await db.renameMember(bo.id, '  ');
    expect((await db.listMembers(id)).map((m) => m.name)).toEqual(['Me', 'Bożena']);
  });
});

describe('other currencies', () => {
  it('keeps the expense in its own currency and counts it in the group currency', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: 'Wiedeń', currency: 'PLN', me: 'Me', others: ['Bo'] });
    const [me, bo] = (await db.listMembers(id)).map((m) => m.id);
    const e = await db.addExpense({
      groupId: id, kind: 'expense', title: 'Hotel', amount: 10000, currency: 'EUR', rate: 4_253_700,
      paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: me, amount: 5000 }, { memberId: bo, amount: 5000 }],
    });
    expect(await db.getExpense(e)).toMatchObject({ amount: 10000, currency: 'EUR', rate: 4_253_700 });
    const o = await db.groupOverview(id);
    expect(o.converted[0].amount).toBe(42537);
    // 425,37 / 2: the odd grosz goes to the lower member id, whatever the order of the shares.
    const half = me < bo ? 21268 : 21269;
    expect(Object.fromEntries(o.balances)).toEqual({ [me]: half, [bo]: -half });
    expect(o.transfers).toEqual([{ from: bo, to: me, amount: half }]);
    expect((await db.listGroups())[0].myBalance).toBe(half);
    expect(await db.usedCurrencies(id)).toEqual(['EUR']);

    // A payment in PLN settles it exactly.
    await db.addPayment(id, o.transfers[0], '2026-12-16');
    expect([...(await db.groupOverview(id)).balances.values()]).toEqual([0, 0]);

    // Editing: a new rate, then back to the group currency (rate goes back to 1).
    await db.updateExpense(e, { title: 'Hotel', amount: 10000, rate: 4_300_000, paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: bo, amount: 10000 }] });
    let g = await db.getExpense(e);
    expect(g).toMatchObject({ currency: 'EUR', rate: 4_300_000 });
    await db.updateExpense(e, { title: 'Hotel', amount: 43000, currency: 'PLN', rate: 4_300_000, paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: bo, amount: 43000 }] });
    g = await db.getExpense(e);
    expect(g).toMatchObject({ currency: 'PLN', rate: 1_000_000, amount: 43000 });
  });

  it('refuses a foreign expense without a rate', async () => {
    const db = freshDb();
    const id = await db.createGroup({ name: 'X', currency: 'PLN', me: 'Me', others: ['Bo'] });
    const [me] = (await db.listMembers(id)).map((m) => m.id);
    await expect(
      db.addExpense({ groupId: id, kind: 'expense', title: 'x', amount: 100, currency: 'EUR', paidBy: me, date: '2026-12-15', category: null, note: null, shares: [{ memberId: me, amount: 100 }] }),
    ).rejects.toThrow('exchange rate');
  });
});

describe('activity', () => {
  it('lists the newest expenses and payments from all groups with names', async () => {
    const db = freshDb();
    const trip = await db.createGroup({ name: 'Trip', currency: 'PLN', me: 'Me', others: ['Ania'] });
    const flat = await db.createGroup({ name: 'Flat', currency: 'EUR', me: 'Me', others: ['Bartek'] });
    const [me1, ania] = (await db.listMembers(trip)).map((m) => m.id);
    const [me2, bartek] = (await db.listMembers(flat)).map((m) => m.id);
    const base = { kind: 'expense' as const, category: null, note: null };
    await db.addExpense({ ...base, groupId: trip, title: 'Fuel', amount: 200, paidBy: me1, date: '2026-12-10', shares: [{ memberId: me1, amount: 100 }, { memberId: ania, amount: 100 }] });
    await db.addExpense({ ...base, groupId: flat, title: 'Rent', amount: 1000, paidBy: bartek, date: '2026-12-12', shares: [{ memberId: me2, amount: 500 }, { memberId: bartek, amount: 500 }] });
    await db.addPayment(trip, { from: ania, to: me1, amount: 100 }, '2026-12-11');

    const items = await db.recentActivity();
    expect(items.map((e) => [e.title, e.groupName, e.payerName, e.payeeName])).toEqual([
      ['Rent', 'Flat', 'Bartek', null],
      [expect.any(String), 'Trip', 'Ania', 'Me'],
      ['Fuel', 'Trip', 'Me', null],
    ]);
    expect(items[0].shares).toHaveLength(2);
    expect(await db.recentActivity(1)).toHaveLength(1);
  });
});
