-- VYRA AI — Row Level Security, column privileges and plan-limit triggers.
-- Every table in `public` has RLS enabled. Tables without a policy for a role are
-- inaccessible to that role (the service role bypasses RLS and is only used server-side).

alter table public.plans enable row level security;
alter table public.ai_features enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.brands enable row level security;
alter table public.projects enable row level security;
alter table public.campaigns enable row level security;
alter table public.generated_assets enable row level security;
alter table public.prompt_templates enable row level security;
alter table public.contact_messages enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.usage_ledger enable row level security;

-- ---------------------------------------------------------------------------
-- Public configuration: readable, never writable by clients
-- ---------------------------------------------------------------------------

create policy "plans are readable" on public.plans
  for select to anon, authenticated using (true);

create policy "features are readable" on public.ai_features
  for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Profiles: owner can read and edit a safe subset of columns
-- ---------------------------------------------------------------------------

create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- plan_id, is_suspended and email are not user-editable.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, locale) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Roles: a user may see their own roles (to render admin navigation), nothing else
-- ---------------------------------------------------------------------------

create policy "read own roles" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

revoke insert, update, delete on public.user_roles from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Brands
-- ---------------------------------------------------------------------------

create policy "read own brands" on public.brands
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own brands" on public.brands
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own brands" on public.brands
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "delete own brands" on public.brands
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Projects (linked brand must also be owned)
-- ---------------------------------------------------------------------------

create policy "read own projects" on public.projects
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own projects" on public.projects
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and (brand_id is null or exists (
      select 1 from public.brands b where b.id = brand_id and b.user_id = (select auth.uid())
    ))
  );
create policy "update own projects" on public.projects
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (brand_id is null or exists (
      select 1 from public.brands b where b.id = brand_id and b.user_id = (select auth.uid())
    ))
  );
create policy "delete own projects" on public.projects
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Campaigns (linked project and brand must also be owned)
-- ---------------------------------------------------------------------------

create policy "read own campaigns" on public.campaigns
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own campaigns" on public.campaigns
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())
    ))
    and (brand_id is null or exists (
      select 1 from public.brands b where b.id = brand_id and b.user_id = (select auth.uid())
    ))
  );
create policy "update own campaigns" on public.campaigns
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())
    ))
  );
create policy "delete own campaigns" on public.campaigns
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Generated assets: created only by complete_generation(); owner may edit/organise/delete
-- ---------------------------------------------------------------------------

create policy "read own assets" on public.generated_assets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "update own assets" on public.generated_assets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())
    ))
  );
create policy "delete own assets" on public.generated_assets
  for delete to authenticated using (user_id = (select auth.uid()));

revoke insert, update on public.generated_assets from anon, authenticated;
grant update (title, content, search_text, project_id, is_favorite) on public.generated_assets to authenticated;

-- ---------------------------------------------------------------------------
-- Prompt templates: system templates are readable by everyone signed in
-- ---------------------------------------------------------------------------

create policy "read system and own templates" on public.prompt_templates
  for select to authenticated using (visibility = 'system' or user_id = (select auth.uid()));
create policy "insert own templates" on public.prompt_templates
  for insert to authenticated with check (user_id = (select auth.uid()) and visibility = 'private');
create policy "update own templates" on public.prompt_templates
  for update to authenticated
  using (user_id = (select auth.uid()) and visibility = 'private')
  with check (user_id = (select auth.uid()) and visibility = 'private');
create policy "delete own templates" on public.prompt_templates
  for delete to authenticated using (user_id = (select auth.uid()) and visibility = 'private');

-- ---------------------------------------------------------------------------
-- Contact messages: anyone may submit, nobody may read through the API
-- ---------------------------------------------------------------------------

create policy "submit contact message" on public.contact_messages
  for insert to anon, authenticated with check (true);
revoke select, update, delete on public.contact_messages from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Usage: owner may read their own jobs and ledger; writes only via RPCs
-- ---------------------------------------------------------------------------

create policy "read own jobs" on public.generation_jobs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "read own ledger" on public.usage_ledger
  for select to authenticated using (user_id = (select auth.uid()));

revoke insert, update, delete on public.generation_jobs from anon, authenticated;
revoke insert, update, delete on public.usage_ledger from anon, authenticated;

-- Audit log: no policies at all — service role only.
revoke all on public.admin_audit_logs from anon, authenticated;
revoke all on public.plans from anon, authenticated;
grant select on public.plans to anon, authenticated;
revoke all on public.ai_features from anon, authenticated;
grant select on public.ai_features to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Plan limits for brands and projects
-- ---------------------------------------------------------------------------

create or replace function public.enforce_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
begin
  if tg_table_name = 'brands' then
    select pl.max_brands into v_limit
      from public.profiles p join public.plans pl on pl.id = p.plan_id
     where p.id = new.user_id;
    select count(*) into v_count from public.brands where user_id = new.user_id;
  else
    select pl.max_projects into v_limit
      from public.profiles p join public.plans pl on pl.id = p.plan_id
     where p.id = new.user_id;
    select count(*) into v_count from public.projects where user_id = new.user_id;
  end if;

  if v_limit is not null and v_count >= v_limit then
    raise exception 'plan_limit_%', tg_table_name using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger brands_plan_limit before insert on public.brands
  for each row execute function public.enforce_plan_limit();
create trigger projects_plan_limit before insert on public.projects
  for each row execute function public.enforce_plan_limit();
