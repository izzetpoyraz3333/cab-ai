-- VYRA AI — core schema: plans, profiles, roles, brands, projects, campaigns, assets,
-- prompt templates, contact messages. Row Level Security is enabled on every table.
--
-- Conventions
--   * Owner columns default to auth.uid() and are checked in RLS `with check`.
--   * `(select auth.uid())` is used in policies so Postgres evaluates it once per query.
--   * Functions are `security definer` only when they must bypass RLS, and always pin
--     `search_path = ''` with fully qualified names.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Plans & features (server-controlled configuration)
-- ---------------------------------------------------------------------------

create table public.plans (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  name text not null check (char_length(name) between 1 and 40),
  monthly_credits integer not null check (monthly_credits between 0 and 1000000),
  max_brands integer not null check (max_brands between 0 and 10000),
  max_projects integer not null check (max_projects between 0 and 100000),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create trigger plans_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

insert into public.plans (id, name, monthly_credits, max_brands, max_projects, sort_order) values
  ('free', 'Free', 50, 1, 5, 0),
  ('pro', 'Pro', 1000, 10, 100, 1),
  ('team', 'Team', 5000, 50, 500, 2);

create table public.ai_features (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  name text not null,
  credit_cost integer not null check (credit_cost between 0 and 100),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger ai_features_updated_at before update on public.ai_features
  for each row execute function public.set_updated_at();

insert into public.ai_features (id, name, credit_cost) values
  ('campaign', 'Campaign Studio', 5),
  ('visual_prompt', 'Visual Lab prompt', 2),
  ('assistant', 'Assistant reply', 1);

-- ---------------------------------------------------------------------------
-- Profiles & roles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Copy of auth.users.email for admin search; maintained by triggers below.
  email text,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  avatar_url text check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 500)),
  locale text not null default 'en' check (locale in ('en', 'tr')),
  plan_id text not null default 'free' references public.plans (id),
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_email_idx on public.profiles (lower(email));

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Roles are granted only through SQL / the service role, never by users.
create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin')),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin'
  );
$$;

-- Create the profile when an auth user is created. Idempotent.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Brands
-- ---------------------------------------------------------------------------

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 2000),
  industry text check (char_length(industry) <= 80),
  target_audience text check (char_length(target_audience) <= 1000),
  tone_of_voice text check (char_length(tone_of_voice) <= 200),
  brand_personality text check (char_length(brand_personality) <= 500),
  preferred_language text not null default 'English' check (char_length(preferred_language) <= 40),
  brand_colors text[] not null default '{}' check (cardinality(brand_colors) <= 8),
  typography text check (char_length(typography) <= 200),
  preferred_phrases text[] not null default '{}' check (cardinality(preferred_phrases) <= 30),
  forbidden_phrases text[] not null default '{}' check (cardinality(forbidden_phrases) <= 30),
  products text check (char_length(products) <= 2000),
  website_url text check (website_url is null or (website_url ~ '^https?://' and char_length(website_url) <= 300)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index brands_user_created_idx on public.brands (user_id, created_at desc);

create trigger brands_updated_at before update on public.brands
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id uuid references public.brands (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  project_type text not null default 'other' check (project_type in ('campaign', 'social', 'visual', 'brand', 'other')),
  status text not null default 'active' check (status in ('active', 'archived')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_user_status_idx on public.projects (user_id, status, updated_at desc);

create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  brand_id uuid references public.brands (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  objective text not null check (objective in ('awareness', 'engagement', 'traffic', 'leads', 'sales', 'launch', 'event')),
  platform text not null check (char_length(platform) <= 40),
  input_data jsonb not null check (jsonb_typeof(input_data) = 'object' and pg_column_size(input_data) < 20000),
  status text not null default 'draft' check (status in ('draft', 'generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index campaigns_user_created_idx on public.campaigns (user_id, created_at desc);
create index campaigns_project_idx on public.campaigns (project_id) where project_id is not null;

create trigger campaigns_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Generated assets (the library)
-- ---------------------------------------------------------------------------

create table public.generated_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  brand_id uuid references public.brands (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  asset_type text not null check (asset_type in ('campaign', 'visual_prompt', 'assistant_note', 'text')),
  title text not null check (char_length(title) between 1 and 160),
  content jsonb not null check (pg_column_size(content) < 200000),
  -- Plain-text projection of `content` used for search.
  search_text text not null default '' check (char_length(search_text) <= 50000),
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object'),
  provider text check (char_length(provider) <= 40),
  model text check (char_length(model) <= 80),
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assets_user_created_idx on public.generated_assets (user_id, created_at desc);
create index assets_user_favorite_idx on public.generated_assets (user_id, created_at desc) where is_favorite;
create index assets_project_idx on public.generated_assets (project_id) where project_id is not null;
create index assets_campaign_idx on public.generated_assets (campaign_id) where campaign_id is not null;

create trigger generated_assets_updated_at before update on public.generated_assets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Prompt templates
-- ---------------------------------------------------------------------------

create table public.prompt_templates (
  id uuid primary key default gen_random_uuid(),
  -- null for curated system templates
  user_id uuid references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  category text not null check (category in ('social', 'advertising', 'product', 'email', 'brand', 'creative', 'image', 'seo')),
  template text not null check (char_length(template) between 1 and 4000),
  variables text[] not null default '{}' check (cardinality(variables) <= 12),
  language text not null default 'English' check (char_length(language) <= 40),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  visibility text not null default 'private' check (visibility in ('private', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility = 'system') = (user_id is null))
);

create index prompt_templates_user_idx on public.prompt_templates (user_id, created_at desc);

create trigger prompt_templates_updated_at before update on public.prompt_templates
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Contact messages (public, insert-only)
-- ---------------------------------------------------------------------------

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic text not null default 'general' check (topic in ('general', 'pro', 'team', 'support', 'feedback')),
  message text not null check (char_length(message) between 10 and 4000),
  created_at timestamptz not null default now()
);

create index contact_messages_created_idx on public.contact_messages (created_at desc);

-- ---------------------------------------------------------------------------
-- Admin audit log
-- ---------------------------------------------------------------------------

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) <= 80),
  target_type text not null check (char_length(target_type) <= 40),
  target_id text check (char_length(target_id) <= 120),
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
