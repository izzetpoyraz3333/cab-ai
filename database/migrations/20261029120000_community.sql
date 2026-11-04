-- Community: public profiles, shared prompts with likes and forks, a showcase of published
-- work, comments, follows, notifications and reports — plus the 3D scene asset type.
--
-- Security model
--   * Public content is readable by everyone (anon included) unless it is hidden by a
--     moderator or its author is suspended.
--   * Users write only their own rows (RLS). Counters and notifications are maintained by
--     SECURITY DEFINER triggers; request roles cannot write them directly (column grants).
--   * Emails never leave `profiles`: public author data comes from the `profile_cards` view.

-- ---------------------------------------------------------------------------
-- 0. Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_active_author(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = p_user_id and not p.is_suspended)
$$;
revoke all on function public.is_active_author(uuid) from public;
grant execute on function public.is_active_author(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Public profiles
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column username text,
  add column bio text check (bio is null or char_length(bio) <= 280),
  add column follower_count integer not null default 0 check (follower_count >= 0),
  add column following_count integer not null default 0 check (following_count >= 0);

create or replace function public.generate_username(p_seed text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_base text := left(regexp_replace(lower(coalesce(p_seed, '')), '[^a-z0-9_]', '', 'g'), 16);
  v_candidate text;
begin
  if char_length(v_base) < 3 then v_base := 'creator'; end if;
  loop
    v_candidate := v_base || '_' || substr(md5(gen_random_uuid()::text), 1, 4);
    exit when not exists (select 1 from public.profiles where username = v_candidate);
  end loop;
  return v_candidate;
end;
$$;
revoke all on function public.generate_username(text) from public, anon, authenticated;

update public.profiles set username = public.generate_username(coalesce(display_name, split_part(email, '@', 1))) where username is null;

alter table public.profiles
  alter column username set not null,
  add constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$');
create unique index profiles_username_key on public.profiles (username);

create or replace function public.set_default_username()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.username is null then
    new.username := public.generate_username(coalesce(new.display_name, split_part(new.email, '@', 1)));
  end if;
  return new;
end;
$$;
create trigger profiles_default_username before insert on public.profiles
  for each row execute function public.set_default_username();

grant update (username, bio) on public.profiles to authenticated;
-- Visitors read public author data only through profile_cards, never the table itself.
revoke all on public.profiles from anon;

-- Public author card: no email, plan or suspension data; suspended users disappear.
create view public.profile_cards with (security_barrier = true) as
  select p.id, p.username, p.display_name, p.avatar_url, p.bio, p.follower_count, p.following_count, p.created_at
    from public.profiles p
   where not p.is_suspended;
revoke all on public.profile_cards from public;
grant select on public.profile_cards to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Shared prompt templates
-- ---------------------------------------------------------------------------

alter table public.prompt_templates drop constraint prompt_templates_visibility_check;
alter table public.prompt_templates add constraint prompt_templates_visibility_check check (visibility in ('private', 'public', 'system'));
alter table public.prompt_templates drop constraint prompt_templates_category_check;
alter table public.prompt_templates add constraint prompt_templates_category_check
  check (category in ('social', 'advertising', 'product', 'email', 'brand', 'creative', 'image', 'seo', '3d', 'video'));

alter table public.prompt_templates
  add column like_count integer not null default 0 check (like_count >= 0),
  add column fork_count integer not null default 0 check (fork_count >= 0),
  add column comment_count integer not null default 0 check (comment_count >= 0),
  add column source_template_id uuid references public.prompt_templates (id) on delete set null,
  add column published_at timestamptz,
  add column hidden_at timestamptz;

create index prompt_templates_public_idx on public.prompt_templates (visibility, like_count desc) where hidden_at is null;
create index prompt_templates_published_idx on public.prompt_templates (published_at desc) where visibility = 'public';

-- Request roles may only write the content columns; counters and moderation are server-side.
revoke insert, update on public.prompt_templates from anon, authenticated;
grant insert (title, description, category, template, variables, language, tags, visibility, user_id, source_template_id)
  on public.prompt_templates to authenticated;
grant update (title, description, category, template, variables, language, tags, visibility)
  on public.prompt_templates to authenticated;

drop policy "read system and own templates" on public.prompt_templates;
drop policy "insert own templates" on public.prompt_templates;
drop policy "update own templates" on public.prompt_templates;
drop policy "delete own templates" on public.prompt_templates;

create policy "read visible templates" on public.prompt_templates
  for select to anon, authenticated using (
    user_id = (select auth.uid())
    or (hidden_at is null and (visibility = 'system' or (visibility = 'public' and public.is_active_author(user_id))))
  );
create policy "insert own templates" on public.prompt_templates
  for insert to authenticated with check (user_id = (select auth.uid()) and visibility in ('private', 'public'));
create policy "update own templates" on public.prompt_templates
  for update to authenticated
  using (user_id = (select auth.uid()) and visibility in ('private', 'public'))
  with check (user_id = (select auth.uid()) and visibility in ('private', 'public'));
create policy "delete own templates" on public.prompt_templates
  for delete to authenticated using (user_id = (select auth.uid()) and visibility in ('private', 'public'));

-- First publication time; kept when a template is made private and public again.
create or replace function public.stamp_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visibility = 'public' and new.published_at is null then new.published_at := now(); end if;
  return new;
end;
$$;
create trigger prompt_templates_published_at before insert or update of visibility on public.prompt_templates
  for each row execute function public.stamp_published_at();

-- ---------------------------------------------------------------------------
-- 3. Showcase posts (snapshots of a user's own generated work)
-- ---------------------------------------------------------------------------

alter table public.generated_assets drop constraint generated_assets_asset_type_check;
alter table public.generated_assets add constraint generated_assets_asset_type_check
  check (asset_type in ('campaign', 'visual_prompt', 'assistant_note', 'text', 'scene_3d'));

insert into public.ai_features (id, name, credit_cost) values ('scene_3d', '3D Lab scene', 3)
on conflict (id) do nothing;

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_asset_id uuid references public.generated_assets (id) on delete set null,
  kind text not null check (kind in ('campaign', 'visual_prompt', 'scene_3d')),
  title text not null check (char_length(title) between 1 and 160),
  caption text check (caption is null or char_length(caption) <= 500),
  -- A copy taken at publish time: later edits to the private asset never leak.
  content jsonb not null check (pg_column_size(content) < 200000),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  like_count integer not null default 0 check (like_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index community_posts_created_idx on public.community_posts (created_at desc) where hidden_at is null;
create index community_posts_user_idx on public.community_posts (user_id, created_at desc);
create unique index community_posts_one_per_asset on public.community_posts (source_asset_id) where source_asset_id is not null;

alter table public.community_posts enable row level security;
revoke all on public.community_posts from anon, authenticated;
grant select on public.community_posts to anon, authenticated;
grant insert (source_asset_id, kind, title, caption, content, tags) on public.community_posts to authenticated;
grant update (title, caption, tags) on public.community_posts to authenticated;
grant delete on public.community_posts to authenticated;

create policy "read visible posts" on public.community_posts
  for select to anon, authenticated using (
    user_id = (select auth.uid()) or (hidden_at is null and public.is_active_author(user_id))
  );
create policy "publish own assets" on public.community_posts
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and source_asset_id is not null
    and exists (select 1 from public.generated_assets a where a.id = source_asset_id and a.user_id = (select auth.uid()))
  );
create policy "edit own posts" on public.community_posts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own posts" on public.community_posts
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. Likes, comments, follows
-- ---------------------------------------------------------------------------

create table public.prompt_likes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template_id uuid not null references public.prompt_templates (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, template_id)
);
create index prompt_likes_recent_idx on public.prompt_likes (template_id, created_at desc);

create table public.post_likes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references public.community_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index post_likes_recent_idx on public.post_likes (post_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('post', 'prompt')),
  target_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index comments_target_idx on public.comments (target_type, target_id, created_at);

create table public.follows (
  follower_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

alter table public.prompt_likes enable row level security;
alter table public.post_likes enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;

revoke all on public.prompt_likes, public.post_likes, public.comments, public.follows from anon, authenticated;
grant select, delete on public.prompt_likes, public.post_likes, public.follows to authenticated;
grant insert (template_id) on public.prompt_likes to authenticated;
grant insert (post_id) on public.post_likes to authenticated;
grant insert (followee_id) on public.follows to authenticated;
grant select on public.follows to anon;
grant select on public.comments to anon, authenticated;
grant insert (target_type, target_id, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;

-- Likes: each user sees their own (to render "liked"); totals are the counters.
create policy "own prompt likes" on public.prompt_likes for select to authenticated using (user_id = (select auth.uid()));
create policy "like visible prompts" on public.prompt_likes for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.prompt_templates t where t.id = template_id and t.visibility in ('public', 'system') and t.hidden_at is null)
);
create policy "unlike own" on public.prompt_likes for delete to authenticated using (user_id = (select auth.uid()));

create policy "own post likes" on public.post_likes for select to authenticated using (user_id = (select auth.uid()));
create policy "like visible posts" on public.post_likes for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.community_posts p where p.id = post_id and p.hidden_at is null)
);
create policy "unlike own post" on public.post_likes for delete to authenticated using (user_id = (select auth.uid()));

create policy "read visible comments" on public.comments for select to anon, authenticated using (
  user_id = (select auth.uid()) or (hidden_at is null and public.is_active_author(user_id))
);
create policy "comment on visible content" on public.comments for insert to authenticated with check (
  user_id = (select auth.uid())
  and case target_type
    when 'post' then exists (select 1 from public.community_posts p where p.id = target_id and p.hidden_at is null)
    when 'prompt' then exists (
      select 1 from public.prompt_templates t where t.id = target_id and t.visibility in ('public', 'system') and t.hidden_at is null
    )
  end
);
create policy "delete own comments" on public.comments for delete to authenticated using (user_id = (select auth.uid()));

create policy "read follows" on public.follows for select to anon, authenticated using (true);
create policy "follow active users" on public.follows for insert to authenticated with check (
  follower_id = (select auth.uid()) and public.is_active_author(followee_id)
);
create policy "unfollow" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. Notifications and reports
-- ---------------------------------------------------------------------------

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete cascade,
  type text not null check (type in ('prompt_like', 'post_like', 'prompt_comment', 'post_comment', 'follow', 'prompt_fork')),
  target_type text check (target_type in ('prompt', 'post', 'user')),
  target_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('prompt', 'post', 'comment', 'user')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'abuse', 'sexual', 'copyright', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index reports_open_idx on public.reports (status, created_at desc);

alter table public.notifications enable row level security;
alter table public.reports enable row level security;
revoke all on public.notifications, public.reports from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (target_type, target_id, reason, details) on public.reports to authenticated;

create policy "own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "file reports" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));

create or replace function public.notify(p_user uuid, p_actor uuid, p_type text, p_target_type text, p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  insert into public.notifications (user_id, actor_id, type, target_type, target_id) values (p_user, p_actor, p_type, p_target_type, p_target);
end;
$$;
revoke all on function public.notify(uuid, uuid, text, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Counter + notification triggers
-- ---------------------------------------------------------------------------

create or replace function public.on_prompt_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if tg_op = 'INSERT' then
    update public.prompt_templates set like_count = like_count + 1 where id = new.template_id returning user_id into v_owner;
    perform public.notify(v_owner, new.user_id, 'prompt_like', 'prompt', new.template_id);
    return new;
  end if;
  update public.prompt_templates set like_count = greatest(like_count - 1, 0) where id = old.template_id;
  return old;
end;
$$;
create trigger prompt_likes_count after insert or delete on public.prompt_likes
  for each row execute function public.on_prompt_like();

create or replace function public.on_post_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if tg_op = 'INSERT' then
    update public.community_posts set like_count = like_count + 1 where id = new.post_id returning user_id into v_owner;
    perform public.notify(v_owner, new.user_id, 'post_like', 'post', new.post_id);
    return new;
  end if;
  update public.community_posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  return old;
end;
$$;
create trigger post_likes_count after insert or delete on public.post_likes
  for each row execute function public.on_post_like();

create or replace function public.on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_row public.comments := coalesce(new, old);
  v_delta integer := case when tg_op = 'INSERT' then 1 else -1 end;
begin
  if v_row.target_type = 'post' then
    update public.community_posts set comment_count = greatest(comment_count + v_delta, 0) where id = v_row.target_id returning user_id into v_owner;
  else
    update public.prompt_templates set comment_count = greatest(comment_count + v_delta, 0) where id = v_row.target_id returning user_id into v_owner;
  end if;
  if tg_op = 'INSERT' then
    perform public.notify(v_owner, new.user_id, v_row.target_type || '_comment', v_row.target_type, v_row.target_id);
  end if;
  return v_row;
end;
$$;
create trigger comments_count after insert or delete on public.comments
  for each row execute function public.on_comment();

create or replace function public.on_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set follower_count = follower_count + 1 where id = new.followee_id;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    perform public.notify(new.followee_id, new.follower_id, 'follow', 'user', new.follower_id);
    return new;
  end if;
  update public.profiles set follower_count = greatest(follower_count - 1, 0) where id = old.followee_id;
  update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
  return old;
end;
$$;
create trigger follows_count after insert or delete on public.follows
  for each row execute function public.on_follow();

create or replace function public.on_prompt_fork()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if new.source_template_id is not null then
    update public.prompt_templates set fork_count = fork_count + 1 where id = new.source_template_id returning user_id into v_owner;
    perform public.notify(v_owner, new.user_id, 'prompt_fork', 'prompt', new.source_template_id);
  end if;
  return new;
end;
$$;
create trigger prompt_templates_fork after insert on public.prompt_templates
  for each row execute function public.on_prompt_fork();

-- Likes in the last N days per target, for "trending" sorts. Likes themselves are private
-- (each user reads only their own), so this returns ids and counts only. Private templates
-- can't be liked, so no private content is revealed.
create or replace function public.recent_like_counts(p_target text, p_days integer)
returns table (target_id uuid, likes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select template_id, count(*)::integer from public.prompt_likes
   where p_target = 'prompt' and created_at > now() - make_interval(days => least(greatest(p_days, 1), 90))
   group by template_id
  union all
  select post_id, count(*)::integer from public.post_likes
   where p_target = 'post' and created_at > now() - make_interval(days => least(greatest(p_days, 1), 90))
   group by post_id
$$;
revoke all on function public.recent_like_counts(text, integer) from public;
grant execute on function public.recent_like_counts(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. MFA enforcement on the new user-data tables (same pattern as the hardening migration)
-- ---------------------------------------------------------------------------

create policy "require mfa when enrolled" on public.community_posts as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.prompt_likes as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.post_likes as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.comments as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.follows as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.notifications as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.reports as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
