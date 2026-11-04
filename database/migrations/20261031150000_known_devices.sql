-- Devices an account has signed in from, to warn the owner about sign-ins from somewhere new.
-- The fingerprint is a SHA-256 of browser family + OS + network prefix (not the full IP), so
-- the table holds no raw identifiers. Private to the server like the rest of the auth schema.

create table auth.known_devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  label text not null check (char_length(label) <= 120),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, fingerprint)
);

revoke all on auth.known_devices from public, anon, authenticated;
