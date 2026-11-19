-- Studio tools: client feedback on presentation links, headline polls, shareable brand guides
-- and a campaign workflow stage.
--
-- Visitors of a link (clients, voters) have no account: they act only through SECURITY DEFINER
-- functions keyed by the random link token. Owners read and manage everything under RLS.

-- ---------------------------------------------------------------------------
-- 1. Notifications for the new events
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in ('prompt_like', 'post_like', 'prompt_comment', 'post_comment', 'follow', 'prompt_fork', 'share_comment', 'share_approval')
);
alter table public.notifications drop constraint notifications_target_type_check;
alter table public.notifications add constraint notifications_target_type_check check (target_type in ('prompt', 'post', 'user', 'asset'));

-- ---------------------------------------------------------------------------
-- 2. Client feedback on presentation links
-- ---------------------------------------------------------------------------

create table public.share_feedback (
  id uuid primary key default gen_random_uuid(),
  token text not null references public.share_links (token) on delete cascade,
  slide integer not null check (slide between 1 and 7),
  kind text not null check (kind in ('comment', 'approval')),
  author_name text not null check (char_length(btrim(author_name)) between 1 and 80),
  body text not null default '' check (char_length(body) <= 1000 and (kind = 'approval' or char_length(btrim(body)) >= 1)),
  created_at timestamptz not null default now()
);
create index share_feedback_token_idx on public.share_feedback (token, created_at);

alter table public.share_feedback enable row level security;
revoke all on public.share_feedback from anon, authenticated;
grant select, delete on public.share_feedback to authenticated;
create policy "owner reads feedback" on public.share_feedback for select to authenticated using (
  exists (select 1 from public.share_links s where s.token = share_feedback.token and s.user_id = (select auth.uid()))
);
create policy "owner deletes feedback" on public.share_feedback for delete to authenticated using (
  exists (select 1 from public.share_links s where s.token = share_feedback.token and s.user_id = (select auth.uid()))
);
create policy "require mfa when enrolled" on public.share_feedback as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());

-- Leave a comment or an approval through a link; notifies the owner. At most 200 per link.
create or replace function public.share_feedback_add(p_token text, p_slide integer, p_kind text, p_name text, p_body text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  owner uuid;
  asset uuid;
  new_id uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select s.user_id, s.asset_id into owner, asset
    from public.share_links s join public.profile_cards c on c.id = s.user_id
   where s.token = p_token;
  if owner is null then
    return null;
  end if;
  if (select count(*) from public.share_feedback where token = p_token) >= 200 then
    raise exception 'feedback_full' using errcode = 'P0001';
  end if;
  insert into public.share_feedback (token, slide, kind, author_name, body)
  values (p_token, p_slide, p_kind, btrim(p_name), coalesce(btrim(p_body), ''))
  returning id into new_id;
  perform public.notify(owner, null, case when p_kind = 'approval' then 'share_approval' else 'share_comment' end, 'asset', asset);
  return new_id;
end;
$$;
revoke all on function public.share_feedback_add(text, integer, text, text, text) from public;
grant execute on function public.share_feedback_add(text, integer, text, text, text) to anon, authenticated;

-- Everyone holding the link sees the conversation on it.
create or replace function public.share_feedback_list(p_token text)
returns table (id uuid, slide integer, kind text, author_name text, body text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.slide, f.kind, f.author_name, f.body, f.created_at
    from public.share_feedback f
    join public.share_links s on s.token = f.token
    join public.profile_cards c on c.id = s.user_id
   where p_token ~ '^[0-9a-f]{32}$' and f.token = p_token
   order by f.created_at
   limit 200
$$;
revoke all on function public.share_feedback_list(text) from public;
grant execute on function public.share_feedback_list(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Headline polls (A/B votes through a link)
-- ---------------------------------------------------------------------------

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', '') check (token ~ '^[0-9a-f]{32}$'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  asset_id uuid references public.generated_assets (id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 200),
  options text[] not null check (cardinality(options) between 2 and 8),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index polls_user_idx on public.polls (user_id, created_at desc);

create table public.poll_votes (
  poll_id uuid not null references public.polls (id) on delete cascade,
  -- SHA-256 of the voter's network + browser + poll id, computed by the server: one vote per
  -- browser without storing who voted.
  voter_hash text not null check (voter_hash ~ '^[0-9a-f]{64}$'),
  option_index integer not null check (option_index between 0 and 7),
  created_at timestamptz not null default now(),
  primary key (poll_id, voter_hash)
);

alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
revoke all on public.polls, public.poll_votes from anon, authenticated;
grant select, delete on public.polls to authenticated;
grant insert (asset_id, question, options) on public.polls to authenticated;
grant update (closed_at) on public.polls to authenticated;

create policy "own polls" on public.polls for select to authenticated using (user_id = (select auth.uid()));
create policy "create polls on own assets" on public.polls for insert to authenticated with check (
  user_id = (select auth.uid())
  and (asset_id is null or exists (select 1 from public.generated_assets a where a.id = asset_id and a.user_id = (select auth.uid())))
);

-- At most 100 polls per user (a trigger, not the policy: a policy counting its own table recurses).
create or replace function public.enforce_poll_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.polls where user_id = new.user_id) >= 100 then
    raise exception 'poll_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger polls_limit before insert on public.polls for each row execute function public.enforce_poll_limit();
create policy "close own polls" on public.polls for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own polls" on public.polls for delete to authenticated using (user_id = (select auth.uid()));
create policy "require mfa when enrolled" on public.polls as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());

-- The poll and its live counts, for anyone with the link.
create or replace function public.poll_public(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'question', p.question,
           'options', to_jsonb(p.options),
           'closed', p.closed_at is not null,
           'counts', (select coalesce(jsonb_agg(coalesce(v.n, 0) order by i.idx), '[]'::jsonb)
                        from generate_series(0, cardinality(p.options) - 1) as i(idx)
                        left join (select option_index, count(*)::int as n from public.poll_votes where poll_id = p.id group by option_index) v
                          on v.option_index = i.idx),
           'author', (select coalesce(c.display_name, c.username) from public.profile_cards c where c.id = p.user_id)
         )
    from public.polls p
    join public.profile_cards c2 on c2.id = p.user_id
   where p_token ~ '^[0-9a-f]{32}$' and p.token = p_token
$$;
revoke all on function public.poll_public(text) from public;
grant execute on function public.poll_public(text) to anon, authenticated;

-- Cast or change a vote. Returns false when the poll is closed or the option is out of range.
create or replace function public.poll_vote(p_token text, p_option integer, p_voter text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  poll public.polls;
begin
  if p_token !~ '^[0-9a-f]{32}$' or p_voter !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  select * into poll from public.polls where token = p_token;
  if poll.id is null or poll.closed_at is not null or p_option < 0 or p_option >= cardinality(poll.options)
     or not public.is_active_author(poll.user_id) then
    return false;
  end if;
  insert into public.poll_votes (poll_id, voter_hash, option_index) values (poll.id, p_voter, p_option)
  on conflict (poll_id, voter_hash) do update set option_index = excluded.option_index, created_at = now();
  return true;
end;
$$;
revoke all on function public.poll_vote(text, integer, text) from public;
grant execute on function public.poll_vote(text, integer, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Shareable brand guides
-- ---------------------------------------------------------------------------

create table public.brand_guides (
  token text primary key default replace(gen_random_uuid()::text, '-', '') check (token ~ '^[0-9a-f]{32}$'),
  brand_id uuid not null unique references public.brands (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  view_count integer not null default 0 check (view_count >= 0),
  created_at timestamptz not null default now()
);

alter table public.brand_guides enable row level security;
revoke all on public.brand_guides from anon, authenticated;
grant select, delete on public.brand_guides to authenticated;
grant insert (brand_id) on public.brand_guides to authenticated;
create policy "own brand guides" on public.brand_guides for select to authenticated using (user_id = (select auth.uid()));
create policy "share own brands" on public.brand_guides for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.brands b where b.id = brand_id and b.user_id = (select auth.uid()))
);
create policy "revoke own brand guides" on public.brand_guides for delete to authenticated using (user_id = (select auth.uid()));
create policy "require mfa when enrolled" on public.brand_guides as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());

-- The guide's public fields (the owner chose to share them) and a view count.
create or replace function public.brand_guide(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select jsonb_build_object(
           'name', b.name, 'industry', b.industry, 'description', b.description, 'products', b.products,
           'audience', b.target_audience, 'tone', b.tone_of_voice, 'personality', b.brand_personality,
           'language', b.preferred_language, 'colors', to_jsonb(b.brand_colors), 'typography', b.typography,
           'preferred', to_jsonb(b.preferred_phrases), 'forbidden', to_jsonb(b.forbidden_phrases),
           'website', b.website_url, 'updated_at', b.updated_at, 'views', g.view_count + 1
         )
    into result
    from public.brand_guides g
    join public.brands b on b.id = g.brand_id
    join public.profile_cards c on c.id = g.user_id
   where g.token = p_token;
  if result is not null then
    update public.brand_guides set view_count = view_count + 1 where token = p_token;
  end if;
  return result;
end;
$$;
revoke all on function public.brand_guide(text) from public;
grant execute on function public.brand_guide(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Campaign workflow stage (board)
-- ---------------------------------------------------------------------------

alter table public.campaigns add column workflow_stage text not null default 'draft'
  check (workflow_stage in ('draft', 'review', 'approved', 'published'));
grant update (workflow_stage) on public.campaigns to authenticated;
