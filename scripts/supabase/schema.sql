-- SplitFree cloud schema. Idempotent: safe to run again after changes.
-- A group is visible only to the accounts that joined it (by invite code).
-- Rows mirror the phone's SQLite tables: UUID ids made on the phone, soft
-- deletes (deleted_at) and a server-set updated_at, so phones can pull
-- "everything changed since X" and last write wins.

create extension if not exists pgcrypto;

-- People ------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles readable by signed-in users" on public.profiles;
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles own" on public.profiles;
create policy "profiles own" on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Server time for sync: every change gets a fresh updated_at ------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end $$;

-- Groups and who can see them ----------------------------------------------------
create table if not exists public.groups (
  id uuid primary key,
  name text not null check (length(name) between 1 and 200),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table if not exists public.group_accounts (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.groups enable row level security;
alter table public.group_accounts enable row level security;

create or replace function public.is_in_group(g uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.group_accounts where group_id = g and user_id = auth.uid())
$$;

create or replace function public.add_owner_to_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.group_accounts (group_id, user_id) values (new.id, new.owner) on conflict do nothing;
  return new;
end $$;
drop trigger if exists groups_owner_account on public.groups;
create trigger groups_owner_account after insert on public.groups for each row execute function public.add_owner_to_group();
-- Only the founder (owner) renames a group. Other members' pushes keep the current name
-- instead of failing, so an old name in a pending change never blocks their sync.
create or replace function public.groups_name_by_owner() returns trigger
language plpgsql as $$
begin
  -- Not for the server's own functions: delete_my_account() hands groups over to someone else.
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.name is distinct from old.name and old.owner is distinct from auth.uid() then
    new.name := old.name;
  end if;
  new.owner := old.owner;
  return new;
end $$;
drop trigger if exists groups_name_by_owner on public.groups;
create trigger groups_name_by_owner before update on public.groups for each row execute function public.groups_name_by_owner();
drop trigger if exists groups_touch on public.groups;
create trigger groups_touch before insert or update on public.groups for each row execute function public.touch_updated_at();

-- Joins a group by its invite code; returns the group id (null if the code is wrong).
create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  select id into g from public.groups where invite_code = upper(trim(code)) and deleted_at is null;
  if g is null then return null; end if;
  insert into public.group_accounts (group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

drop policy if exists "groups visible to their accounts" on public.groups;
create policy "groups visible to their accounts" on public.groups for select to authenticated using (owner = auth.uid() or public.is_in_group(id));
drop policy if exists "groups create" on public.groups;
create policy "groups create" on public.groups for insert to authenticated with check (owner = auth.uid());
drop policy if exists "groups edited by their accounts" on public.groups;
create policy "groups edited by their accounts" on public.groups for update to authenticated using (public.is_in_group(id)) with check (public.is_in_group(id));

drop policy if exists "accounts visible in the group" on public.group_accounts;
create policy "accounts visible in the group" on public.group_accounts for select to authenticated using (public.is_in_group(group_id));
drop policy if exists "accounts leave" on public.group_accounts;
create policy "accounts leave" on public.group_accounts for delete to authenticated using (user_id = auth.uid());

-- People in a group (with or without an account) ------------------------------
create table if not exists public.members (
  id uuid primary key,
  group_id uuid not null references public.groups on delete cascade,
  name text not null check (length(name) between 1 and 100),
  user_id uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists members_group on public.members (group_id, updated_at);

-- Expenses and payments ------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key,
  group_id uuid not null references public.groups on delete cascade,
  kind text not null default 'expense' check (kind in ('expense', 'payment')),
  title text not null default '',
  amount bigint not null,            -- minor units (grosze)
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  paid_by uuid not null references public.members,
  date date not null,
  category text,
  note text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists expenses_group on public.expenses (group_id, updated_at);
-- 1.2: expenses in another currency than the group's. rate = units of the group's
-- currency for 1 unit of `currency`, times 1 000 000 (1 EUR = 4,2537 PLN → 4253700).
alter table public.expenses add column if not exists rate bigint not null default 1000000 check (rate > 0);

-- Shares are written together with their expense and replaced as a whole.
create table if not exists public.expense_shares (
  expense_id uuid not null references public.expenses on delete cascade,
  member_id uuid not null references public.members,
  group_id uuid not null references public.groups on delete cascade,
  amount bigint not null,
  primary key (expense_id, member_id)
);
create index if not exists shares_group on public.expense_shares (group_id);

alter table public.members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;

drop trigger if exists members_touch on public.members;
create trigger members_touch before insert or update on public.members for each row execute function public.touch_updated_at();
drop trigger if exists expenses_touch on public.expenses;
create trigger expenses_touch before insert or update on public.expenses for each row execute function public.touch_updated_at();

-- Everyone in the group reads and writes its people, expenses and shares;
-- nothing is hard-deleted by the app (deleted_at instead), except shares.
do $$
declare t text;
begin
  foreach t in array array['members', 'expenses', 'expense_shares'] loop
    execute format('drop policy if exists "%1$s read" on public.%1$I', t);
    execute format('create policy "%1$s read" on public.%1$I for select to authenticated using (public.is_in_group(group_id))', t);
    execute format('drop policy if exists "%1$s insert" on public.%1$I', t);
    execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (public.is_in_group(group_id))', t);
    execute format('drop policy if exists "%1$s update" on public.%1$I', t);
    execute format('create policy "%1$s update" on public.%1$I for update to authenticated using (public.is_in_group(group_id)) with check (public.is_in_group(group_id))', t);
  end loop;
end $$;
drop policy if exists "expense_shares delete" on public.expense_shares;
create policy "expense_shares delete" on public.expense_shares for delete to authenticated using (public.is_in_group(group_id));

-- Deleting an account, from the app and from the website ------------------------
-- Removes the signed-in account for good: the sign-in (e-mail), and every group
-- nobody else joined. Groups with other accounts stay for them, because their
-- balances depend on it: the longest-standing one becomes the founder, and my
-- person there loses the name and the link to the account.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  update public.groups g
    set owner = (select a.user_id from public.group_accounts a where a.group_id = g.id and a.user_id <> me order by a.joined_at, a.user_id limit 1)
    where g.owner = me and exists (select 1 from public.group_accounts a where a.group_id = g.id and a.user_id <> me);
  update public.members set name = 'Usunięte konto · Deleted account', user_id = null where user_id = me;
  -- Cascades to my own groups with their people and expenses, group_accounts and sessions.
  delete from auth.users where id = me;
end $$;

-- Privileges: only signed-in users, never anonymous ------------------------------
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.groups, public.members, public.expenses, public.expense_shares to authenticated;
grant select, delete on public.group_accounts to authenticated;
grant delete on public.expense_shares to authenticated;
grant execute on function public.is_in_group(uuid), public.join_group(text), public.delete_my_account() to authenticated;
revoke all on public.profiles, public.groups, public.group_accounts, public.members, public.expenses, public.expense_shares from anon;
revoke execute on function public.join_group(text), public.delete_my_account() from anon, public;

-- Live sync: the app listens to changes of these tables (Supabase Realtime,
-- filtered by the read policies above) and pulls them at once. ---------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['groups', 'members', 'expenses', 'expense_shares'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
