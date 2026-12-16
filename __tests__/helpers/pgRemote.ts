/**
 * A real PostgreSQL standing in for Supabase: the app's cloud schema
 * (scripts/supabase/schema.sql) with its row-level security, a minimal `auth`
 * schema like Supabase's, and a Remote that runs every request as the
 * "authenticated" role of one user, like PostgREST does.
 *
 * Needs PGTEST_URL (e.g. postgresql://postgres:postgres@localhost:5432/postgres).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Pool as PgPool } from 'pg';

import type { Filter, Remote } from '@/cloud/sync';

const { Pool, types } = require('pg') as typeof import('pg');

// Same JSON shapes as PostgREST: numbers for bigint, text for dates and timestamps.
types.setTypeParser(20, (v: string) => Number(v));
types.setTypeParser(1082, (v: string) => v);
types.setTypeParser(1184, (v: string) => v);

const AUTH_STUB = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
drop schema if exists public cascade;
drop schema if exists auth cascade;
create schema public;
grant usage on schema public to anon, authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant select on auth.users to authenticated;
`;

const PK: Record<string, string[]> = {
  groups: ['id'],
  members: ['id'],
  expenses: ['id'],
  expense_shares: ['expense_id', 'member_id'],
};
const ident = (s: string) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error(`Bad identifier ${s}`);
  return `"${s}"`;
};

export async function setupDatabase(url: string, users: string[]): Promise<PgPool> {
  const pool = new Pool({ connectionString: url, max: 4 });
  await pool.query(AUTH_STUB);
  await pool.query(readFileSync(join(__dirname, '../../scripts/supabase/schema.sql'), 'utf8'));
  for (const u of users) await pool.query('insert into auth.users (id, email) values ($1, $2)', [u, `${u.slice(-4)}@test`]);
  return pool;
}

/** Runs one request as `uid` (or as an anonymous visitor), inside its own transaction. */
async function as<T>(pool: PgPool, uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    await c.query("select set_config('request.uid', $1, true)", [uid ?? '']);
    const r = await c.query(sql, params);
    await c.query('commit');
    return r.rows as T[];
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

export function pgRemote(pool: PgPool, uid: string | null): Remote {
  return {
    uid: () => uid,
    async upsert(table, rows) {
      if (!rows.length) return;
      const cols = Object.keys(rows[0]);
      const params: unknown[] = [];
      const values = rows.map((r) => `(${cols.map((c) => (params.push(r[c]), `$${params.length}`)).join(', ')})`).join(', ');
      const pk = PK[table];
      const rest = cols.filter((c) => !pk.includes(c));
      const action = rest.length ? `do update set ${rest.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(', ')}` : 'do nothing';
      await as(pool, uid, `insert into public.${ident(table)} (${cols.map(ident).join(', ')}) values ${values} on conflict (${pk.map(ident).join(', ')}) ${action}`, params);
    },
    async select<T>(table: string, filter: Filter = {}) {
      const where: string[] = [];
      const params: unknown[] = [];
      for (const [k, v] of Object.entries(filter.eq ?? {})) where.push(`${ident(k)} = $${params.push(v)}`);
      if (filter.gt) where.push(`${ident(filter.gt[0])} > $${params.push(filter.gt[1])}`);
      if (filter.in) where.push(`${ident(filter.in[0])}::text = any($${params.push(filter.in[1])})`);
      return as<T>(pool, uid, `select * from public.${ident(table)}${where.length ? ` where ${where.join(' and ')}` : ''}`, params);
    },
    async remove(table, column, values) {
      if (values.length) await as(pool, uid, `delete from public.${ident(table)} where ${ident(column)}::text = any($1)`, [values]);
    },
    async rpc<T>(name: string, args: Record<string, unknown>) {
      const keys = Object.keys(args);
      const rows = await as<{ r: T }>(pool, uid, `select public.${ident(name)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(', ')}) as r`, keys.map((k) => args[k]));
      return rows[0]?.r as T;
    },
  };
}
