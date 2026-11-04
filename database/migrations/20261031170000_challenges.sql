-- Community challenges: a themed brief with a start and end date. Members enter by publishing
-- a post into an open challenge (one entry per member); likes on the entries are the votes.
-- Challenges are created by admins through trusted server code only (no write grants).

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  title_en text not null check (char_length(btrim(title_en)) between 3 and 100),
  title_tr text not null check (char_length(btrim(title_tr)) between 3 and 100),
  body_en text not null check (char_length(btrim(body_en)) between 10 and 600),
  body_tr text not null check (char_length(btrim(body_tr)) between 10 and 600),
  kind text not null default 'any' check (kind in ('any', 'campaign', 'visual_prompt', 'scene_3d')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '60 days')
);
create index challenges_ends_idx on public.challenges (ends_at desc);

alter table public.challenges enable row level security;
revoke all on public.challenges from anon, authenticated;
grant select on public.challenges to anon, authenticated;
create policy "read challenges" on public.challenges for select to anon, authenticated using (true);

alter table public.community_posts add column challenge_id uuid references public.challenges (id) on delete set null;
create unique index community_posts_one_entry on public.community_posts (challenge_id, user_id) where challenge_id is not null;
create index community_posts_challenge_idx on public.community_posts (challenge_id, like_count desc) where challenge_id is not null;
-- Set once, when publishing; there is no update grant, so an entry can't be moved later.
grant insert (challenge_id) on public.community_posts to authenticated;

create or replace function public.check_challenge_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ch public.challenges;
begin
  if new.challenge_id is null then
    return new;
  end if;
  select * into ch from public.challenges where id = new.challenge_id;
  if ch.id is null or now() < ch.starts_at or now() >= ch.ends_at then
    raise exception 'challenge_closed' using errcode = 'P0001';
  end if;
  if ch.kind <> 'any' and ch.kind <> new.kind then
    raise exception 'challenge_kind' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger community_posts_challenge before insert on public.community_posts
  for each row execute function public.check_challenge_entry();

-- The first challenge, open for two weeks from when the migration runs.
insert into public.challenges (title_en, title_tr, body_en, body_tr, kind, starts_at, ends_at) values (
  'Retro future',
  'Retro gelecek',
  'Imagine a product launch from 2080 told with the look and voice of the 1980s. Any format: a campaign, an image prompt or a 3D scene.',
  '2080''den bir ürün lansmanını 1980''lerin görselliği ve diliyle anlat. Her biçim olur: kampanya, görsel prompt ya da 3D sahne.',
  'any',
  now(),
  now() + interval '14 days'
);
