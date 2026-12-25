/**
 * Two-way sync of shared groups between this phone's SQLite and Supabase.
 *
 * - Push: rows changed on this phone (dirty = 1) in shared groups are upserted,
 *   parents first (group → people → expenses, then each expense's shares are
 *   replaced as a whole). A row is marked clean only if it did not change again
 *   while it was being sent.
 * - Pull: per group, everything the server changed since the last pull (minus a
 *   minute of overlap, because a row's server time is taken before its
 *   transaction commits). Rows with unsent local changes are kept; they win when
 *   they are pushed (last write wins).
 *
 * The server is reached through `Remote`, so tests can run the same code
 * against a real PostgreSQL with the app's row-level security.
 */
import { getDb } from '@/db/database';
import { notifyDataChanged } from '@/db/store';

export type Filter = { eq?: Record<string, string>; gt?: [string, string]; in?: [string, string[]] };

export interface Remote {
  /** The signed-in account, or null. */
  uid(): string | null;
  upsert(table: string, rows: Record<string, unknown>[]): Promise<void>;
  select<T = Record<string, unknown>>(table: string, filter?: Filter): Promise<T[]>;
  remove(table: string, column: string, values: string[]): Promise<void>;
  rpc<T = unknown>(name: string, args: Record<string, unknown>): Promise<T>;
}

type RGroup = { id: string; name: string; currency: string; owner: string; invite_code: string; archived: boolean; updated_at: string; deleted_at: string | null };
type RMember = { id: string; group_id: string; name: string; user_id: string | null; created_at: string; updated_at: string; deleted_at: string | null };
type RExpense = {
  id: string;
  group_id: string;
  kind: 'expense' | 'payment';
  title: string;
  amount: number | string;
  currency: string;
  /** Missing on a server without the column yet. */
  rate?: number | string | null;
  paid_by: string;
  date: string;
  category: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
type RShare = { expense_id: string; member_id: string; amount: number | string };

/** Server timestamps ("2026-12-16T13:00:00.123456+00:00" or "2026-12-16 13:00:00.123+00") to ms. */
export function toMillis(ts: string): number {
  const iso = ts.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}
const day = (d: string) => String(d).slice(0, 10);
/** Same as the server's clock skew allowance: rows committed late are fetched again. */
const OVERLAP_MS = 60_000;

export type SyncResult = { pushed: number; pulled: number };
let running: Promise<SyncResult> | null = null;
let queued: Promise<SyncResult> | null = null;

/**
 * Runs a sync. A call during a run waits for it and then runs once more (so
 * changes made meanwhile are sent); further calls share that second run.
 */
export function sync(remote: Remote): Promise<SyncResult> {
  if (!running) {
    running = run(remote).finally(() => (running = null));
    return running;
  }
  if (!queued) {
    queued = running
      .catch(() => undefined)
      .then(() => {
        queued = null;
        return sync(remote);
      });
  }
  return queued;
}

async function run(remote: Remote): Promise<SyncResult> {
  const uid = remote.uid();
  if (!uid) return { pushed: 0, pulled: 0 };
  const pushed = await push(remote);
  const pulled = await pull(remote, uid);
  const conn = await getDb();
  await conn.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('lastSync', ?)", new Date().toISOString());
  if (pulled) notifyDataChanged(false);
  return { pushed, pulled };
}

/* ------------------------------------------------------------------------ */
/* Push                                                                     */
/* ------------------------------------------------------------------------ */

async function push(remote: Remote): Promise<number> {
  const conn = await getDb();
  let n = 0;
  const groups = await conn.getAllAsync<{ id: string; name: string; currency: string; archived: number; deleted_at: string | null; updated_at: string }>(
    'SELECT id, name, currency, archived, deleted_at, updated_at FROM groups WHERE cloud = 1 AND dirty = 1',
  );
  if (groups.length) {
    await remote.upsert(
      'groups',
      groups.map((g) => ({ id: g.id, name: g.name, currency: g.currency, archived: !!g.archived, deleted_at: g.deleted_at })),
    );
    const codes = await remote.select<{ id: string; invite_code: string }>('groups', { in: ['id', groups.map((g) => g.id)] });
    for (const g of groups) {
      const code = codes.find((c) => c.id === g.id)?.invite_code ?? null;
      await conn.runAsync('UPDATE groups SET dirty = 0, invite_code = COALESCE(?, invite_code) WHERE id = ? AND updated_at = ?', code, g.id, g.updated_at);
    }
    n += groups.length;
  }

  const members = await conn.getAllAsync<{ id: string; group_id: string; name: string; user_id: string | null; deleted_at: string | null; updated_at: string }>(
    `SELECT m.id, m.group_id, m.name, m.user_id, m.deleted_at, m.updated_at FROM members m JOIN groups g ON g.id = m.group_id
     WHERE g.cloud = 1 AND m.dirty = 1`,
  );
  if (members.length) {
    await remote.upsert(
      'members',
      members.map((m) => ({ id: m.id, group_id: m.group_id, name: m.name, user_id: m.user_id, deleted_at: m.deleted_at })),
    );
    for (const m of members) await conn.runAsync('UPDATE members SET dirty = 0 WHERE id = ? AND updated_at = ?', m.id, m.updated_at);
    n += members.length;
  }

  const expenses = await conn.getAllAsync<{
    id: string;
    group_id: string;
    kind: string;
    title: string;
    amount: number;
    currency: string;
    rate: number;
    paid_by: string;
    date: string;
    category: string | null;
    note: string | null;
    deleted_at: string | null;
    updated_at: string;
  }>(
    `SELECT e.id, e.group_id, e.kind, e.title, e.amount, e.currency, e.rate, e.paid_by, e.date, e.category, e.note, e.deleted_at, e.updated_at
     FROM expenses e JOIN groups g ON g.id = e.group_id WHERE g.cloud = 1 AND e.dirty = 1`,
  );
  if (expenses.length) {
    await remote.upsert(
      'expenses',
      expenses.map((e) => ({
        id: e.id,
        group_id: e.group_id,
        kind: e.kind,
        title: e.title,
        amount: e.amount,
        currency: e.currency,
        rate: e.rate,
        paid_by: e.paid_by,
        date: e.date,
        category: e.category,
        note: e.note,
        deleted_at: e.deleted_at,
      })),
    );
    const ids = expenses.map((e) => e.id);
    const shares = await conn.getAllAsync<{ expense_id: string; member_id: string; amount: number }>(
      `SELECT expense_id, member_id, amount FROM expense_shares WHERE expense_id IN (${ids.map(() => '?').join(',')})`,
      ids,
    );
    await remote.remove('expense_shares', 'expense_id', ids);
    const groupOf = new Map(expenses.map((e) => [e.id, e.group_id]));
    if (shares.length) {
      await remote.upsert(
        'expense_shares',
        shares.map((s) => ({ expense_id: s.expense_id, member_id: s.member_id, amount: s.amount, group_id: groupOf.get(s.expense_id) })),
      );
    }
    for (const e of expenses) await conn.runAsync('UPDATE expenses SET dirty = 0 WHERE id = ? AND updated_at = ?', e.id, e.updated_at);
    n += expenses.length;
  }
  return n;
}

/* ------------------------------------------------------------------------ */
/* Pull                                                                     */
/* ------------------------------------------------------------------------ */

async function pull(remote: Remote, uid: string): Promise<number> {
  const conn = await getDb();
  let n = 0;
  const groups = await remote.select<RGroup>('groups');
  for (const g of groups) {
    const r = await conn.runAsync(
      `INSERT INTO groups (id, name, currency, created_at, updated_at, archived, deleted_at, cloud, invite_code, dirty)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, currency = excluded.currency, archived = excluded.archived,
         deleted_at = excluded.deleted_at, invite_code = excluded.invite_code, cloud = 1, updated_at = excluded.updated_at
       WHERE groups.dirty = 0 AND groups.updated_at IS NOT excluded.updated_at`,
      g.id,
      g.name,
      g.currency,
      g.updated_at,
      g.updated_at,
      g.archived ? 1 : 0,
      g.deleted_at,
      g.invite_code,
    );
    n += r.changes;
    // The founder never changes; also fills it in for groups pulled before it was stored.
    await conn.runAsync('UPDATE groups SET owner = ? WHERE id = ? AND owner IS NOT ?', g.owner, g.id, g.owner);
    n += await pullGroup(remote, uid, g.id);
  }
  return n;
}

async function pullGroup(remote: Remote, uid: string, groupId: string): Promise<number> {
  const conn = await getDb();
  const key = `pull:${groupId}`;
  const cursorRow = await conn.getFirstAsync<{ value: string | null }>('SELECT value FROM meta WHERE key = ?', key);
  const since = cursorRow?.value ? new Date(Number(cursorRow.value) - OVERLAP_MS).toISOString() : null;
  const filter = (): Filter => ({ eq: { group_id: groupId }, ...(since ? { gt: ['updated_at', since] as [string, string] } : {}) });
  let newest = cursorRow?.value ? Number(cursorRow.value) : 0;
  let n = 0;

  const members = await remote.select<RMember>('members', filter());
  for (const m of members) {
    newest = Math.max(newest, toMillis(m.updated_at));
    const r = await conn.runAsync(
      `INSERT INTO members (id, group_id, name, user_id, is_me, created_at, updated_at, deleted_at, dirty)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, user_id = excluded.user_id, is_me = excluded.is_me,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
       WHERE members.dirty = 0 AND members.updated_at IS NOT excluded.updated_at`,
      m.id,
      m.group_id,
      m.name,
      m.user_id,
      m.user_id === uid ? 1 : 0,
      m.created_at,
      m.updated_at,
      m.deleted_at,
    );
    n += r.changes;
  }

  const expenses = await remote.select<RExpense>('expenses', filter());
  const applied: string[] = [];
  for (const e of expenses) {
    newest = Math.max(newest, toMillis(e.updated_at));
    const r = await conn.runAsync(
      `INSERT INTO expenses (id, group_id, kind, title, amount, currency, rate, paid_by, date, category, note, created_at, updated_at, deleted_at, dirty)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, title = excluded.title, amount = excluded.amount, currency = excluded.currency, rate = excluded.rate,
         paid_by = excluded.paid_by, date = excluded.date, category = excluded.category, note = excluded.note,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
       WHERE expenses.dirty = 0 AND expenses.updated_at IS NOT excluded.updated_at`,
      e.id,
      e.group_id,
      e.kind,
      e.title,
      Number(e.amount),
      e.currency,
      Number(e.rate ?? 1_000_000),
      e.paid_by,
      day(e.date),
      e.category,
      e.note,
      e.created_at,
      e.updated_at,
      e.deleted_at,
    );
    if (r.changes) applied.push(e.id);
  }
  if (applied.length) {
    const shares = await remote.select<RShare>('expense_shares', { in: ['expense_id', applied] });
    await conn.withTransactionAsync(async () => {
      for (const id of applied) await conn.runAsync('DELETE FROM expense_shares WHERE expense_id = ?', id);
      for (const s of shares) {
        await conn.runAsync('INSERT OR REPLACE INTO expense_shares (expense_id, member_id, amount) VALUES (?, ?, ?)', s.expense_id, s.member_id, Number(s.amount));
      }
    });
    n += applied.length;
  }
  if (newest) await conn.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, String(newest));
  return n;
}

/* ------------------------------------------------------------------------ */
/* Sharing and joining                                                      */
/* ------------------------------------------------------------------------ */

/** Puts a group in the cloud: I become its owner, the "me" person is linked to my account. */
export async function shareGroup(remote: Remote, groupId: string): Promise<string | null> {
  const uid = remote.uid();
  if (!uid) throw new Error('Not signed in');
  const conn = await getDb();
  const t = new Date().toISOString();
  await conn.withTransactionAsync(async () => {
    await conn.runAsync('UPDATE groups SET cloud = 1, owner = ?, dirty = 1, updated_at = ? WHERE id = ?', uid, t, groupId);
    await conn.runAsync('UPDATE members SET user_id = ?, dirty = 1, updated_at = ? WHERE group_id = ? AND is_me = 1', uid, t, groupId);
    await conn.runAsync('UPDATE members SET dirty = 1 WHERE group_id = ?', groupId);
    await conn.runAsync('UPDATE expenses SET dirty = 1 WHERE group_id = ?', groupId);
  });
  await sync(remote);
  const row = await conn.getFirstAsync<{ invite_code: string | null }>('SELECT invite_code FROM groups WHERE id = ?', groupId);
  notifyDataChanged(false);
  return row?.invite_code ?? null;
}

/** Joins by invite code and downloads the group. Returns its id, or null for a wrong code. */
export async function joinGroup(remote: Remote, code: string): Promise<string | null> {
  const id = await remote.rpc<string | null>('join_group', { code: code.trim().toUpperCase() });
  if (!id) return null;
  await sync(remote);
  return id;
}

/**
 * Deletes the signed-in account in the cloud, then the shared groups on this
 * phone. Groups that were never shared stay. If the cloud refuses (or there is
 * no network), nothing changes on the phone.
 */
export async function deleteAccountData(remote: Remote): Promise<void> {
  await remote.rpc('delete_my_account', {});
  // A pull that started before the deletion must not bring the groups back.
  while (running) await running.catch(() => undefined);
  const conn = await getDb();
  await conn.withTransactionAsync(async () => {
    const shared = '(SELECT id FROM groups WHERE cloud = 1)';
    await conn.runAsync(`DELETE FROM expense_shares WHERE expense_id IN (SELECT id FROM expenses WHERE group_id IN ${shared})`);
    await conn.runAsync(`DELETE FROM expenses WHERE group_id IN ${shared}`);
    await conn.runAsync(`DELETE FROM members WHERE group_id IN ${shared}`);
    await conn.runAsync('DELETE FROM groups WHERE cloud = 1');
    await conn.runAsync("DELETE FROM meta WHERE key LIKE 'pull:%' OR key = 'lastSync'");
  });
  notifyDataChanged(false);
}

/** Link shared in invitations; the page opens the app (splitfree://join?code=…). */
export const inviteLink = (code: string) => `https://davit-futures.github.io/SplitFree/join/?c=${encodeURIComponent(code)}`;
