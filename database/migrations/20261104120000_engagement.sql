-- Engagement features: weekly digest opt-in, pinned posts on profiles, the remix tree of a
-- shared prompt, and the anonymous aggregates behind the public status page.

-- ---------------------------------------------------------------------------
-- 1. Weekly digest (opt-in; off by default — it's a marketing-style email)
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column digest_opt_in boolean not null default false,
  add column digest_sent_at timestamptz;
grant update (digest_opt_in) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Pinned posts: up to three per author, shown first on the profile
-- ---------------------------------------------------------------------------

alter table public.community_posts add column pinned boolean not null default false;
grant update (pinned) on public.community_posts to authenticated;
create index community_posts_pinned_idx on public.community_posts (user_id) where pinned;

create or replace function public.enforce_pin_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.pinned and not old.pinned
     and (select count(*) from public.community_posts where user_id = new.user_id and pinned and id <> new.id) >= 3 then
    raise exception 'pin_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger community_posts_pin_limit before update of pinned on public.community_posts
  for each row execute function public.enforce_pin_limit();

-- ---------------------------------------------------------------------------
-- 3. Remix tree: ancestors and public descendants of a prompt
-- ---------------------------------------------------------------------------

-- Walks source_template_id both ways (max depth 6, 60 nodes). Only public/system, visible
-- templates by active authors are returned, so private remixes never show up.
create or replace function public.remix_tree(p_template uuid)
returns table (id uuid, parent_id uuid, title text, user_id uuid, like_count integer, depth integer)
language sql
stable
security definer
set search_path = ''
as $$
  with recursive
  visible as (
    select t.id, t.source_template_id, t.title, t.user_id, t.like_count
      from public.prompt_templates t
     where t.visibility in ('public', 'system') and t.hidden_at is null
       and (t.user_id is null or public.is_active_author(t.user_id))
  ),
  up as (
    select v.id, v.source_template_id, 0 as depth from visible v where v.id = p_template
    union all
    select v.id, v.source_template_id, up.depth - 1 from visible v join up on v.id = up.source_template_id where up.depth > -6
  ),
  root as (select up.id from up order by up.depth asc limit 1),
  down as (
    select v.id, v.source_template_id, 0 as depth from visible v where v.id = (select root.id from root)
    union all
    select v.id, v.source_template_id, down.depth + 1 from visible v join down on v.source_template_id = down.id where down.depth < 6
  )
  select d.id, d.source_template_id, v.title, v.user_id, v.like_count, d.depth
    from down d join visible v on v.id = d.id
   order by d.depth, v.like_count desc
   limit 60
$$;
revoke all on function public.remix_tree(uuid) from public;
grant execute on function public.remix_tree(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Public status: anonymous, aggregate-only numbers for /status
-- ---------------------------------------------------------------------------

create or replace function public.public_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'jobs_24h', (select count(*) from public.generation_jobs where created_at > now() - interval '24 hours'),
    'succeeded_24h', (select count(*) from public.generation_jobs where created_at > now() - interval '24 hours' and status = 'succeeded'),
    'failed_24h', (select count(*) from public.generation_jobs where created_at > now() - interval '24 hours' and status = 'failed'),
    'p50_ms_24h', (select coalesce(round(percentile_cont(0.5) within group (order by extract(epoch from completed_at - created_at) * 1000)), 0)
                     from public.generation_jobs where created_at > now() - interval '24 hours' and status = 'succeeded' and completed_at is not null),
    'posts_7d', (select count(*) from public.community_posts where created_at > now() - interval '7 days' and hidden_at is null),
    'members', (select count(*) from public.profiles where not is_suspended)
  )
$$;
revoke all on function public.public_status() from public;
grant execute on function public.public_status() to anon, authenticated;
