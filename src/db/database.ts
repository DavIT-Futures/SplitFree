import * as SQLite from 'expo-sqlite';

import { balances, settleUp, type Transfer } from '@/money/balance';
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
};

export type Member = {
  id: string;
  groupId: string;
  name: string;
  /** The phone's owner ("Ja"); one per group. */
  isMe: boolean;
};

/** An expense, or a payment between two people when kind is 'payment'. */
export type Expense = {
  id: string;
  groupId: string;
  kind: 'expense' | 'payment';
  title: string;
  /** Minor units (grosze). */
  amount: number;
  currency: string;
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

type GroupRow = { id: string; name: string; currency: string; created_at: string; archived: number };
const toGroup = (r: GroupRow): Group => ({ id: r.id, name: r.name, currency: r.currency, createdAt: r.created_at, archived: !!r.archived });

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
  notifyDataChanged();
  return id;
}

export async function getGroup(id: string): Promise<Group | null> {
  const conn = await getDb();
  const r = await conn.getFirstAsync<GroupRow>('SELECT * FROM groups WHERE id = ? AND deleted_at IS NULL', id);
  return r ? toGroup(r) : null;
}

export async function listMembers(groupId: string): Promise<Member[]> {
  const conn = await getDb();
  const rows = await conn.getAllAsync<{ id: string; group_id: string; name: string; is_me: number }>(
    'SELECT id, group_id, name, is_me FROM members WHERE group_id = ? AND deleted_at IS NULL ORDER BY is_me DESC, created_at, name',
    groupId,
  );
  return rows.map((r) => ({ id: r.id, groupId: r.group_id, name: r.name, isMe: !!r.is_me }));
}

export async function addMember(groupId: string, name: string): Promise<string> {
  const conn = await getDb();
  const id = newId();
  const t = now();
  await conn.runAsync('INSERT INTO members (id, group_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', id, groupId, name.trim(), t, t);
  notifyDataChanged();
  return id;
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
    const b = balances(await listExpenses(r.id), members.map((m) => m.id));
    out.push({ ...toGroup(r), members: r.members, expenses: r.expenses, myBalance: me ? (b.get(me.id) ?? 0) : 0 });
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/* Expenses and payments                                                    */
/* ------------------------------------------------------------------------ */

export type ExpenseInput = Omit<Expense, 'id' | 'currency'> & { currency?: string };

export async function addExpense(input: ExpenseInput): Promise<string> {
  const total = input.shares.reduce((a, s) => a + s.amount, 0);
  if (total !== input.amount) throw new Error(`Shares (${total}) do not add up to the amount (${input.amount})`);
  const conn = await getDb();
  const group = await getGroup(input.groupId);
  if (!group) throw new Error('Group not found');
  const id = newId();
  const t = now();
  await conn.withTransactionAsync(async () => {
    await conn.runAsync(
      `INSERT INTO expenses (id, group_id, kind, title, amount, currency, paid_by, date, category, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.groupId,
      input.kind,
      input.title.trim(),
      input.amount,
      input.currency ?? group.currency,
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
  notifyDataChanged();
  return id;
}

/** Records "from paid to" so the debt between them goes down. */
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
  await conn.runAsync('UPDATE expenses SET deleted_at = ?, updated_at = ? WHERE id = ?', t, t, id);
  notifyDataChanged();
}

export async function listExpenses(groupId: string): Promise<Expense[]> {
  const conn = await getDb();
  const rows = await conn.getAllAsync<{
    id: string;
    group_id: string;
    kind: 'expense' | 'payment';
    title: string;
    amount: number;
    currency: string;
    paid_by: string;
    date: string;
    category: string | null;
    note: string | null;
  }>('SELECT * FROM expenses WHERE group_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC', groupId);
  const shares = await conn.getAllAsync<{ expense_id: string; member_id: string; amount: number }>(
    `SELECT s.* FROM expense_shares s JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = ? AND e.deleted_at IS NULL`,
    groupId,
  );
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
    paidBy: r.paid_by,
    date: r.date,
    category: r.category,
    note: r.note,
    shares: byExpense.get(r.id) ?? [],
  }));
}

/** Everything a group screen needs: members, expenses, balances and suggested transfers. */
export async function groupOverview(groupId: string) {
  const [group, members, expenses] = await Promise.all([getGroup(groupId), listMembers(groupId), listExpenses(groupId)]);
  const b = balances(expenses, members.map((m) => m.id));
  return { group, members, expenses, balances: b, transfers: settleUp(b) };
}
