-- VYRA AI — self-hosted authentication foundation (no external auth provider).
--
-- Runs first. It creates:
--   * the database roles the app switches into per request (RLS is enforced for
--     `anon` and `authenticated`; the migrating/owner role is used for trusted work),
--   * the private `auth` schema: users, OAuth identities, sessions, MFA factors,
--     recovery codes, one-time tokens and rate-limit counters,
--   * auth.uid() / auth.jwt(), which read the per-transaction request context the app
--     sets, so every RLS policy in later migrations works unchanged.
--
-- Secrets are never stored in plain text: passwords are scrypt hashes, session and
-- one-time tokens are SHA-256 hashes, TOTP secrets are AES-256-GCM ciphertext.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    begin
      create role service_role nologin noinherit bypassrls;
    exception when insufficient_privilege then
      -- Managed Postgres may forbid BYPASSRLS; trusted work then runs as the owner role.
      create role service_role nologin noinherit;
    end;
  end if;
end;
$$;

-- The application's login role must be able to SET ROLE into the request roles.
grant anon, authenticated, service_role to current_user;

grant usage on schema public to anon, authenticated, service_role;
-- Mirror the usual default: later migrations revoke per table/column where needed.
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Private auth schema (never granted to request roles)
-- ---------------------------------------------------------------------------

create schema if not exists auth;
revoke all on schema auth from public;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  -- scrypt$N$r$p$salt$hash; null for accounts that only sign in with Google
  password_hash text check (password_hash is null or password_hash like 'scrypt$%'),
  email_verified_at timestamptz,
  banned_until timestamptz,
  last_sign_in_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google')),
  provider_user_id text not null check (char_length(provider_user_id) <= 255),
  email text,
  created_at timestamptz not null default now(),
  unique (provider, provider_user_id)
);
create index identities_user_idx on auth.identities (user_id);

create table auth.sessions (
  -- SHA-256 (hex) of the random cookie token; the token itself is never stored.
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  aal text not null default 'aal1' check (aal in ('aal1', 'aal2')),
  mfa_verified_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ip text check (char_length(ip) <= 64),
  user_agent text check (char_length(user_agent) <= 300)
);
create index sessions_user_idx on auth.sessions (user_id);
create index sessions_expires_idx on auth.sessions (expires_at);

create table auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  factor_type text not null default 'totp' check (factor_type = 'totp'),
  status text not null default 'unverified' check (status in ('unverified', 'verified')),
  -- AES-256-GCM ciphertext of the base32 secret (iv.tag.data, base64url)
  secret_ciphertext text not null default '',
  -- Last accepted TOTP time step: a code can never be used twice.
  last_used_step bigint,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create unique index mfa_one_verified_totp on auth.mfa_factors (user_id) where status = 'verified';

create table auth.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index recovery_codes_user_idx on auth.recovery_codes (user_id);

create table auth.one_time_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('email_verification', 'password_reset')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index one_time_tokens_user_idx on auth.one_time_tokens (user_id, purpose);

create table auth.rate_limits (
  key text primary key check (char_length(key) <= 200),
  window_start timestamptz not null,
  count integer not null
);

-- Atomically count one attempt for `p_key`; returns false once the limit is exceeded.
create or replace function auth.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into auth.rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end,
    count = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end
  returning count into v_count;
  return v_count <= p_limit;
end;
$$;

-- ---------------------------------------------------------------------------
-- Request context (set by the app at the start of every transaction)
-- ---------------------------------------------------------------------------

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;
revoke all on function auth.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
