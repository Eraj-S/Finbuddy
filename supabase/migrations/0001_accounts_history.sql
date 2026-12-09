-- finbuddy: per-user statement history.
--
-- Two layers of protection:
-- 1. Row level security: every policy limits rows to the signed-in user, so nobody can read or
--    change another user's rows, even with the public key.
-- 2. App-level encryption: the app server encrypts statements and category choices
--    (AES-256-GCM, key in FINBUDDY_DATA_KEY) before saving them. This database only ever holds
--    ciphertext: no merchant names, amounts, dates, card names or file names in the clear.
-- Supabase also encrypts the disk at rest and all traffic in transit.

create table public.statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- keyed hash of the file name, so re-uploading the same file replaces it without storing the name
  name_hash text not null,
  -- encrypted JSON: { name, card, type, txns: [{ date, desc, amount }] }
  payload text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name_hash)
);

-- One row per user for small settings; overrides is the encrypted { merchant: "cat|Sub" } map.
create table public.user_data (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  overrides text not null,
  updated_at timestamptz not null default now()
);

alter table public.statements enable row level security;
alter table public.user_data enable row level security;

create policy "own statements" on public.statements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own data" on public.user_data for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Newer Supabase projects grant nothing on new tables by default. Signed-in users get access
-- (still limited to their own rows by the policies above); signed-out visitors get none.
grant select, insert, update, delete on public.statements, public.user_data to authenticated;
revoke all on public.statements, public.user_data from anon;
