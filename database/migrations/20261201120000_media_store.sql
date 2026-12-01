-- Uploaded images (profile photos, brand logos) stored in the database instead of on disk, for
-- hosts without a persistent disk (e.g. Render's free plan with an external PostgreSQL). Used
-- when UPLOAD_STORAGE=database, the default whenever DATABASE_URL is set.
--
-- The same rules as the disk store apply: images are re-encoded to WebP by the server before
-- they get here, names are random and server-generated, and request roles have no access —
-- the server reads and writes only after it has authorised the caller.

create table public.media_files (
  kind text not null check (kind in ('avatars', 'logos')),
  name text not null check (name ~ '^[0-9a-f]{32}\.webp$'),
  bytes bytea not null check (octet_length(bytes) between 1 and 5242880),
  created_at timestamptz not null default now(),
  primary key (kind, name)
);

alter table public.media_files enable row level security;
revoke all on public.media_files from anon, authenticated;
