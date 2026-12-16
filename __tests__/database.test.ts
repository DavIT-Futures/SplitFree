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
    expect(row?.user_version).toBe(2);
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
