-- VYRA AI — security hardening.
--   1. Profiles from Google sign-in pick up name and avatar from provider metadata.
--   2. MFA is enforced in the database: once a user has a verified factor, every table
--      requires an aal2 session (password alone is not enough, even via the raw API).
--   3. Admin roles record who granted them, and the last admin can never be removed.
--   4. The admin audit log is append-only.

-- ---------------------------------------------------------------------------
-- 1. Provider metadata (Google sends full_name/name and avatar_url/picture)
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_locale text := coalesce(v_meta ->> 'locale', 'en');
  v_name text := nullif(left(trim(coalesce(v_meta ->> 'display_name', v_meta ->> 'full_name', v_meta ->> 'name', '')), 80), '');
  v_avatar text := coalesce(v_meta ->> 'avatar_url', v_meta ->> 'picture');
begin
  if v_avatar is not null and (v_avatar !~ '^https://' or char_length(v_avatar) > 500) then
    v_avatar := null;
  end if;
  insert into public.profiles (id, email, display_name, avatar_url, locale)
  values (new.id, new.email, v_name, v_avatar, case when v_locale in ('en', 'tr') then v_locale else 'en' end)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. MFA enforcement (restrictive policy pattern)
-- ---------------------------------------------------------------------------

create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
         where f.user_id = (select auth.uid()) and f.status = 'verified'
      );
$$;

revoke execute on function public.mfa_satisfied() from public, anon;
grant execute on function public.mfa_satisfied() to authenticated;

-- Restrictive policies are AND-ed with the existing permissive ownership policies.
create policy "require mfa when enrolled" on public.profiles as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.brands as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.projects as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.campaigns as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.generated_assets as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.prompt_templates as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.generation_jobs as restrictive for all to authenticated
  using (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.usage_ledger as restrictive for all to authenticated
  using (public.mfa_satisfied());

-- ---------------------------------------------------------------------------
-- 3. Admin roles
-- ---------------------------------------------------------------------------

alter table public.user_roles add column granted_by uuid references auth.users (id) on delete set null;

create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and not exists (
    select 1 from public.user_roles r where r.role = 'admin' and r.user_id <> old.user_id
  ) then
    raise exception 'last_admin' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger user_roles_protect_last_admin
  before delete on public.user_roles
  for each row execute function public.protect_last_admin();

-- ---------------------------------------------------------------------------
-- 4. Append-only audit log
-- ---------------------------------------------------------------------------

create or replace function public.audit_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The only permitted change: the FK nulling actor_id when that user account is deleted.
  -- (Nested IFs: OLD/NEW don't exist for the statement-level TRUNCATE trigger.)
  if tg_op = 'UPDATE' then
    if old.actor_id is not null and new.actor_id is null
       and (new.id, new.action, new.target_type, new.target_id, new.details, new.created_at)
           is not distinct from (old.id, old.action, old.target_type, old.target_id, old.details, old.created_at) then
      return new;
    end if;
  end if;
  raise exception 'audit_log_append_only' using errcode = 'P0001';
end;
$$;

create trigger admin_audit_logs_append_only
  before update or delete on public.admin_audit_logs
  for each row execute function public.audit_log_append_only();

create trigger admin_audit_logs_no_truncate
  before truncate on public.admin_audit_logs
  for each statement execute function public.audit_log_append_only();
