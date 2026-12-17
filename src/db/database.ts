import * as SQLite from 'expo-sqlite';

import { balances, settleUp, type Transfer } from '@/money/balance';
import { inGroupCurrency, SAME } from '@/money/currency';
import type { Share } from '@/money/split';

import { newId } from './id';
import { notifyDataChanged } from './store';

/* ------------------------------------------------------------------------ */
/* Types                                                                    */
/* ------------------------------------------------------------------------ */

export type Group = {
  id: string;
  name: string;
  currency: string;
  createdAt: string;
  archived: boolean;
  /** Shared in the cloud: synced with everyone who joined. */
  cloud: boolean;
  inviteCode: string | null;
};

export type Member = {
  id: string;
  groupId: string;
  name: string;
  /** The phone's owner ("Ja"); one per group. */
  isMe: boolean;
  /** Cloud account linked to this person, if any. */
  userId: string | null;
};

/** An expense, or a payment between two people when kind is 'payment'. */
export type Expense = {
  id: string;
  groupId: string;
  kind: 'expense' | 'payment';
  title: string;
  /** Minor units (grosze), in the expense's own currency. */
  amount: number;
  currency: string;
  /** Group-currency units for 1 unit of `currency`, times RATE_SCALE; SAME when it is the group's currency. */
  rate: number;
  paidBy: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  category: string | null;
  note: string | null;
  shares: Share[];
};

export type GroupSummary = Group & { members: number; expenses: number; myBalance: number };

/* ------------------------------------------------------------------------ */
/* Connection and migrations                                                */
/* ------------------------------------------------------------------------ */

let ready: Promise<SQLite.SQLiteDatabase> | null = null;

const MIGRATIONS: string[] = [
  // 1: initial schema
  `
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT);
  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    currency TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY NOT NULL,
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    is_me INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS members_group ON members(group_id);
  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY NOT NULL,
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'expense',
    title TEXT NOT NULL,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL,
    paid_by TEXT NOT NULL REFERENCES members(id),
    date TEXT NOT NULL,
    category TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS expenses_group ON expenses(group_id, date);
  CREATE TABLE IF NOT EXISTS expense_shares (
    expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id),
    amount INTEGER NOT NULL,
    PRIMARY KEY (expense_id, member_id)
  );
  `,
  // 2: cloud sync. dirty = changed on this phone and not sent yet; cloud = the group is shared.
  `
  ALTER TABLE groups ADD COLUMN cloud INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE groups ADD COLUMN invite_code TEXT;
  ALTER TABLE groups ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE members ADD COLUMN user_id TEXT;
  ALTER TABLE members ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE expenses ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  `,
  // 3: expenses in other currencies. rate = group currency per 1 unit of the expense's currency, times 1 000 000.
  `
  ALTER TABLE expenses ADD COLUMN rate INTEGER NOT NULL DEFAULT 1000000;
  `,
];

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!ready) {
    ready = (async () => {
      const conn = await SQLite.openDatabaseAsync('splitfree.db');
      await conn.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      const row = await conn.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      let current = row?.user_version ?? 0;
      while (current < MIGRATIONS.length) {
        await conn.withTransactionAsync(async () => {
          await conn.execAsync(MIGRATIONS[current]);
        });
        current++;
        await conn.execAsync(`PRAGMA user_version = ${current}`);
      }
      return conn;
    })();
  }
  return ready;
}

const now = () => new Date().toISOString();

/* ------------------------------------------------------------------------ */
/* Groups and members                                                       */
/* ------------------------------------------------------------------------ */

type GroupRow = { id: string; name: string; currency: string; created_at: string; archived: number; cloud: number; invite_code: string | null };
const toGroup = (r: GroupRow): Group => ({
  id: r.id,
  name: r.name,
  currency: r.currency,
  createdAt: r.created_at,
  archived: !!r.archived,
  cloud: !!r.cloud,
  inviteCode: r.invite_code,
});

/** Creates a group with the phone's owner and the other people in it. */
export async function createGroup(input: { name: string; currency: string; me: string; others: string[] }): Promise<string> {
  const conn = await getDb();
  const id = newId();
  const t = now();
  await conn.withTransactionAsync(async () => {
    await conn.runAsync('INSERT INTO groups (id, name, currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, input.name.trim(), input.currency, t, t);
    const names = [input.me, ...input.others].map((n) => n.trim()).filter(Boolean);
    for (let i = 0; i < names.length; i++) {
      await conn.runAsync(
        'INSERT INTO members (id, group_id, name, is_me, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        newId(),
        id,
        names[i],
        i === 0 ? 1 : 0,
        t,
        t,
      );
    }
  });
  notifyDataChanged(true);
  return id;
}

export async function getGroup(id: string): Promise<Group | null> {
  const conn = await getDb();
  const r = await conn.getFirstAsync<GroupRow>('SELECT * FROM groups WHERE id = ? AND deleted_at IS NULL', id);
  return r ? toGroup(r) : null;
}

export async function listMembers(groupId: string): Promise<Member[]> {
  const conn = await getDb();
  const rows = await conn.getAllAsync<{ id: string; group_id: string; name: string; is_me: number; user_id: string | null }>(
    'SELECT id, group_id, name, is_me, user_id FROM members WHERE group_id = ? AND deleted_at IS NULL ORDER BY is_me DESC, created_at, name',
    groupId,
  );
  return rows.map((r) => ({ id: r.id, groupId: r.group_id, name: r.name, isMe: !!r.is_me, userId: r.user_id }));
}

export async function addMember(groupId: string, name: string, userId: string | null = null): Promise<string> {
  const conn = await getDb();
  const id = newId();
  const t = now();
  await conn.withTransactionAsync(async () => {
    if (userId) await conn.runAsync('UPDATE members SET is_me = 0 WHERE group_id = ?', groupId);
    await conn.runAsync(
      'INSERT INTO members (id, group_id, name, user_id, is_me, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id,
      groupId,
      name.trim(),
      userId,
      userId ? 1 : 0,
      t,
      t,
    );
  });
  notifyDataChanged(true);
  return id;
}

/** "This is me": links a person in the group to my cloud account on this phone. */
export async function claimMember(memberId: string, userId: string): Promise<void> {
  const conn = await getDb();
  const m = await conn.getFirstAsync<{ group_id: string }>('SELECT group_id FROM members WHERE id = ?', memberId);
  if (!m) throw new Error('Member not found');
  await conn.withTransactionAsync(async () => {
    await conn.runAsync('UPDATE members SET is_me = 0 WHERE group_id = ?', m.group_id);
    await conn.runAsync('UPDATE members SET is_me = 1, user_id = ?, dirty = 1, updated_at = ? WHERE id = ?', userId, now(), memberId);
  });
  notifyDataChanged(true);
}

/** Groups with my balance (in the group's currency), newest first. */
export async function listGroups(): Promise<GroupSummary[]> {
  const conn = await getDb();
  const rows = await conn.getAllAsync<GroupRow & { members: number; expenses: number }>(
    `SELECT g.*,
       (SELECT COUNT(*) FROM members m WHERE m.group_id = g.id AND m.deleted_at IS NULL) AS members,
       (SELECT COUNT(*) FROM expenses e WHERE e.group_id = g.id AND e.deleted_at IS NULL AND e.kind = 'expense') AS expenses
     FROM groups g WHERE g.deleted_at IS NULL ORDER BY g.archived, g.created_at DESC`,
  );
  const out: GroupSummary[] = [];
  for (const r of rows) {
    const members = await listMembers(r.id);
    const me = members.find((m) => m.isMe);
    const b = balances((await listExpenses(r.id)).map(inGroupCurrency), members.map((m) => m.id));
    out.push({ ...toGroup(r), members: r.members, expenses: r.expenses, myBalance: me ? (b.get(me.id) ?? 0) : 0 });
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* Expenses and payments                                                    */
/* ------------------------------------------------------------------------ */

export type ExpenseInput = Omit<Expense, 'id' | 'currency' | 'rate'> & { currency?: string; rate?: number };

/** The group's currency always has rate SAME; another currency needs a positive rate. */
function currencyAndRate(group: Group, input: { currency?: string; rate?: number }): { currency: string; rate: number } {
  const currency = input.currency ?? group.currency;
  if (currency === group.currency) return { currency, rate: SAME };
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error(`Bad currency ${currency}`);
  if (!input.rate || !Number.isSafeInteger(input.rate) || input.rate <= 0) throw new Error(`An expense in ${currency} needs an exchange rate`);
  return { currency, rate: input.rate };
}

export async function addExpense(input: ExpenseInput): Promise<string> {
  const total = input.shares.reduce((a, s) => a + s.amount, 0);
  if (total !== input.amount) throw new Error(`Shares (${total}) do not add up to the amount (${input.amount})`);
  const conn = await getDb();
  const group = await getGroup(input.groupId);
  if (!group) throw new Error('Group not found');
  const { currency, rate } = currencyAndRate(group, input);
  const id = newId();
  const t = now();
  await conn.withTransactionAsync(async () => {
    await conn.runAsync(
      `INSERT INTO expenses (id, group_id, kind, title, amount, currency, rate, paid_by, date, category, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.groupId,
      input.kind,
      input.title.trim(),
      input.amount,
      currency,
      rate,
      input.paidBy,
      input.date,
      input.category,
      input.note,
      t,
      t,
    );
    for (const s of input.shares) {
      if (s.amount !== 0) await conn.runAsync('INSERT INTO expense_shares (expense_id, member_id, amount) VALUES (?, ?, ?)', id, s.memberId, s.amount);
    }
  });
  notifyDataChanged(true);
  return id;
}

/**
 * Changes an expense (title, amount, currency and rate, who paid, split, date,
 * category, note); shares are replaced as a whole. Without a currency the
 * expense keeps its own.
 */
export async function updateExpense(id: string, input: Omit<ExpenseInput, 'groupId' | 'kind'>): Promise<void> {
  const total = input.shares.reduce((a, s) => a + s.amount, 0);
  if (total !== input.amount) throw new Error(`Shares (${total}) do not add up to the amount (${input.amount})`);
  const conn = await getDb();
  const old = await getExpense(id);
  if (!old) throw new Error('Expense not found');
  const group = await getGroup(old.groupId);
  if (!group) throw new Error('Group not found');
  const { currency, rate } = currencyAndRate(group, { currency: input.currency ?? old.currency, rate: input.rate ?? old.rate });
  await conn.withTransactionAsync(async () => {
    await conn.runAsync(
      `UPDATE expenses SET title = ?, amount = ?, currency = ?, rate = ?, paid_by = ?, date = ?, category = ?, note = ?, updated_at = ?, dirty = 1 WHERE id = ?`,
      input.title.trim(),
      input.amount,
      currency,
      rate,
      input.paidBy,
      input.date,
      input.category,
      input.note,
      now(),
      id,
    );
    await conn.runAsync('DELETE FROM expense_shares WHERE expense_id = ?', id);
    for (const s of input.shares) {
      if (s.amount !== 0) await conn.runAsync('INSERT INTO expense_shares (expense_id, member_id, amount) VALUES (?, ?, ?)', id, s.memberId, s.amount);
    }
  });
  notifyDataChanged(true);
}

export async function getExpense(id: string): Promise<Expense | null> {
  const conn = await getDb();
  const row = await conn.getFirstAsync<{ group_id: string }>('SELECT group_id FROM expenses WHERE id = ? AND deleted_at IS NULL', id);
  if (!row) return null;
  return (await listExpenses(row.group_id)).find((e) => e.id === id) ?? null;
}

export async function renameMember(id: string, name: string): Promise<void> {
  if (!name.trim()) return;
  const conn = await getDb();
  await conn.runAsync('UPDATE members SET name = ?, updated_at = ?, dirty = 1 WHERE id = ?', name.trim(), now(), id);
  notifyDataChanged(true);
}

/** Records "from paid to" so the debt between them goes down (in the group's currency). */
export function addPayment(groupId: string, t: Transfer, date: string): Promise<string> {
  return addExpense({
    groupId,
    kind: 'payment',
    title: '',
    amount: t.amount,
    paidBy: t.from,
    date,
    category: null,
    note: null,
    shares: [{ memberId: t.to, amount: t.amount }],
  });
}

/** Soft delete, so a future cloud sync can pass the deletion on to others. */
export async function deleteExpense(id: string): Promise<void> {
  const conn = await getDb();
  const t = now();
  await conn.runAsync('UPDATE expenses SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE id = ?', t, t, id);
  notifyDataChanged(true);
}

export function listExpenses(groupId: string): Promise<Expense[]> {
  return queryExpenses('e.group_id = ?', [groupId]);
}

/** One expense or payment from any group, with the names the activity list shows. */
export type ActivityItem = Expense & { groupName: string; payerName: string; payeeName: string | null };

/** Newest expenses and payments from all groups (not archived or deleted), for the Activity tab. */
export async function recentActivity(limit = 100): Promise<ActivityItem[]> {
  const conn = await getDb();
  const expenses = await queryExpenses(
    'e.group_id IN (SELECT id FROM groups WHERE deleted_at IS NULL AND archived = 0)',
    [],
    limit,
  );
  if (expenses.length === 0) return [];
  const groups = new Map((await conn.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM groups')).map((g) => [g.id, g.name]));
  const members = new Map((await conn.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM members')).map((m) => [m.id, m.name]));
  return expenses.map((e) => ({
    ...e,
    groupName: groups.get(e.groupId) ?? '',
    payerName: members.get(e.paidBy) ?? '?',
    payeeName: e.kind === 'payment' ? (members.get(e.shares[0]?.memberId ?? '') ?? '?') : null,
  }));
}

async function queryExpenses(where: string, args: string[], limit?: number): Promise<Expense[]> {
  const conn = await getDb();
  const rows = await conn.getAllAsync<{
    id: string;
    group_id: string;
    kind: 'expense' | 'payment';
    title: string;
    amount: number;
    currency: string;
    rate: number;
    paid_by: string;
    date: string;
    category: string | null;
    note: string | null;
  }>(
    `SELECT * FROM expenses e WHERE ${where} AND e.deleted_at IS NULL ORDER BY e.date DESC, e.created_at DESC${limit ? ` LIMIT ${Math.floor(limit)}` : ''}`,
    ...args,
  );
  const ids = rows.map((r) => r.id);
  const shares = ids.length
    ? await conn.getAllAsync<{ expense_id: string; member_id: string; amount: number }>(
        `SELECT s.* FROM expense_shares s WHERE s.expense_id IN (${ids.map(() => '?').join(',')})`,
        ...ids,
      )
    : [];
  const byExpense = new Map<string, Share[]>();
  for (const s of shares) {
    const list = byExpense.get(s.expense_id) ?? [];
    list.push({ memberId: s.member_id, amount: s.amount });
    byExpense.set(s.expense_id, list);
  }
  return rows.map((r) => ({
    id: r.id,
    groupId: r.group_id,
    kind: r.kind,
    title: r.title,
    amount: r.amount,
    currency: r.currency,
    rate: r.rate,
    paidBy: r.paid_by,
    date: r.date,
    category: r.category,
    note: r.note,
    shares: byExpense.get(r.id) ?? [],
  }));
}

/**
 * Everything a group screen needs: members, expenses, balances and suggested
 * transfers. `converted` has every expense in the group's currency, in the same
 * order as `expenses`; balances and transfers are computed from it.
 */
export async function groupOverview(groupId: string) {
  const [group, members, expenses] = await Promise.all([getGroup(groupId), listMembers(groupId), listExpenses(groupId)]);
  const converted = expenses.map(inGroupCurrency);
  const b = balances(converted, members.map((m) => m.id));
  return { group, members, expenses, converted, balances: b, transfers: settleUp(b) };
}

/* ------------------------------------------------------------------------ */
/* Meta (settings, sync state)                                              */
/* ------------------------------------------------------------------------ */

export async function getMeta(key: string): Promise<string | null> {
  const conn = await getDb();
  const row = await conn.getFirstAsync<{ value: string | null }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const conn = await getDb();
  await conn.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}

/** Currencies used in the group's expenses, most used first (for the expense screen). */
export async function usedCurrencies(groupId: string): Promise<string[]> {
  const conn = await getDb();
  const rows = await conn.getAllAsync<{ currency: string }>(
    'SELECT currency FROM expenses WHERE group_id = ? AND deleted_at IS NULL GROUP BY currency ORDER BY COUNT(*) DESC, currency',
    groupId,
  );
  return rows.map((r) => r.currency);
}

/** Shared groups with changes on this phone that have not reached the cloud yet. */
export async function pendingChanges(): Promise<number> {
  const conn = await getDb();
  const row = await conn.getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM groups WHERE cloud = 1 AND dirty = 1)
          + (SELECT COUNT(*) FROM members m JOIN groups g ON g.id = m.group_id WHERE g.cloud = 1 AND m.dirty = 1)
          + (SELECT COUNT(*) FROM expenses e JOIN groups g ON g.id = e.group_id WHERE g.cloud = 1 AND e.dirty = 1) AS n`,
  );
  return row?.n ?? 0;
}
