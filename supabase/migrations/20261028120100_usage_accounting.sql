-- VYRA AI — generation jobs, usage ledger and the credit accounting RPCs.
--
-- Accounting convention
--   * One credit ledger per user per calendar month (UTC), identified by `period`.
--   * `reserve` rows debit credits (units > 0) when a generation starts.
--   * `release` rows refund a reservation (units < 0, same period as the reserve).
--   * Credits used in a period = sum(units) for that user and period.
--   * Idempotency keys are unique, so a job can be charged and refunded at most once.
--
-- Lifecycle (all called by the server with the service role):
--   reserve_generation  -> lock profile, check quota/rate limits, insert job + reserve row
--   complete_generation -> save the asset, mark job succeeded (the charge stands)
--   fail_generation     -> mark job failed, optionally refund

create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null references public.ai_features (id),
  provider text not null check (char_length(provider) <= 40),
  model text not null check (char_length(model) <= 80),
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  input_metadata jsonb not null default '{}'
    check (jsonb_typeof(input_metadata) = 'object' and pg_column_size(input_metadata) < 8000),
  output_asset_id uuid references public.generated_assets (id) on delete set null,
  usage_units integer not null check (usage_units >= 0),
  error_code text check (char_length(error_code) <= 60),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, idempotency_key)
);

create index generation_jobs_user_created_idx on public.generation_jobs (user_id, created_at desc);
create index generation_jobs_running_idx on public.generation_jobs (user_id, created_at) where status = 'running';
create index generation_jobs_created_idx on public.generation_jobs (created_at desc);

create table public.usage_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references public.generation_jobs (id) on delete set null,
  event_type text not null check (event_type in ('reserve', 'release', 'adjustment')),
  units integer not null,
  period date not null,
  idempotency_key text not null unique check (char_length(idempotency_key) <= 120),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  check (
    (event_type = 'reserve' and units >= 0)
    or (event_type = 'release' and units <= 0)
    or event_type = 'adjustment'
  )
);

create index usage_ledger_user_period_idx on public.usage_ledger (user_id, period);

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function public.current_usage_period()
returns date
language sql
stable
set search_path = ''
as $$
  select (date_trunc('month', now() at time zone 'utc'))::date;
$$;

-- Refund a job's reservation exactly once.
create or replace function public._release_reservation(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usage_ledger (user_id, job_id, event_type, units, period, idempotency_key, metadata)
  select l.user_id, l.job_id, 'release', -l.units, l.period, 'release:' || p_job_id::text, l.metadata
    from public.usage_ledger l
   where l.idempotency_key = 'reserve:' || p_job_id::text
     and l.units > 0
  on conflict (idempotency_key) do nothing;
end;
$$;

-- Jobs left "running" by a crashed server are failed and refunded.
create or replace function public._expire_stale_jobs(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    update public.generation_jobs
       set status = 'failed', error_code = 'expired', completed_at = now()
     where user_id = p_user_id
       and status = 'running'
       and created_at < now() - interval '10 minutes'
    returning id
  loop
    perform public._release_reservation(r.id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public RPCs (service role only)
-- ---------------------------------------------------------------------------

create or replace function public.reserve_generation(
  p_user_id uuid,
  p_feature text,
  p_idempotency_key text,
  p_provider text,
  p_model text,
  p_input_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_feature public.ai_features%rowtype;
  v_job public.generation_jobs%rowtype;
  v_limit integer;
  v_used integer;
  v_running integer;
  v_recent integer;
  v_period date := public.current_usage_period();
begin
  -- Locking the profile row serialises concurrent reservations for one user,
  -- so two parallel requests cannot both pass the quota check.
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0001';
  end if;

  -- Idempotent replay: the same logical request returns the original job.
  select * into v_job
    from public.generation_jobs
   where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'job_id', v_job.id, 'status', v_job.status, 'units', v_job.usage_units,
      'replayed', true, 'output_asset_id', v_job.output_asset_id, 'error_code', v_job.error_code
    );
  end if;

  if v_profile.is_suspended then
    raise exception 'account_suspended' using errcode = 'P0001';
  end if;

  select * into v_feature from public.ai_features where id = p_feature;
  if not found or not v_feature.enabled then
    raise exception 'feature_unavailable' using errcode = 'P0001';
  end if;

  perform public._expire_stale_jobs(p_user_id);

  select count(*) into v_running
    from public.generation_jobs
   where user_id = p_user_id and status = 'running';
  if v_running >= 3 then
    raise exception 'too_many_concurrent' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
    from public.generation_jobs
   where user_id = p_user_id and created_at > now() - interval '1 minute';
  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select monthly_credits into v_limit from public.plans where id = v_profile.plan_id;
  select coalesce(sum(units), 0) into v_used
    from public.usage_ledger
   where user_id = p_user_id and period = v_period;
  if v_used + v_feature.credit_cost > coalesce(v_limit, 0) then
    raise exception 'quota_exceeded' using errcode = 'P0001';
  end if;

  insert into public.generation_jobs (user_id, feature, provider, model, idempotency_key, input_metadata, usage_units)
  values (p_user_id, p_feature, p_provider, p_model, p_idempotency_key, coalesce(p_input_metadata, '{}'::jsonb), v_feature.credit_cost)
  returning * into v_job;

  insert into public.usage_ledger (user_id, job_id, event_type, units, period, idempotency_key, metadata)
  values (p_user_id, v_job.id, 'reserve', v_feature.credit_cost, v_period, 'reserve:' || v_job.id::text,
          jsonb_build_object('feature', p_feature));

  return jsonb_build_object(
    'job_id', v_job.id, 'status', v_job.status, 'units', v_job.usage_units,
    'replayed', false, 'output_asset_id', null, 'error_code', null
  );
end;
$$;

create or replace function public.complete_generation(
  p_job_id uuid,
  p_asset_type text,
  p_title text,
  p_content jsonb,
  p_search_text text,
  p_metadata jsonb default '{}'::jsonb,
  p_project_id uuid default null,
  p_brand_id uuid default null,
  p_campaign_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.generation_jobs%rowtype;
  v_asset_id uuid;
begin
  select * into v_job from public.generation_jobs where id = p_job_id for update;
  if not found or v_job.status <> 'running' then
    raise exception 'job_not_running' using errcode = 'P0001';
  end if;

  -- Linked resources must belong to the job owner (defence in depth; the API checks too).
  if p_project_id is not null and not exists (
    select 1 from public.projects where id = p_project_id and user_id = v_job.user_id
  ) then
    raise exception 'invalid_project' using errcode = 'P0001';
  end if;
  if p_brand_id is not null and not exists (
    select 1 from public.brands where id = p_brand_id and user_id = v_job.user_id
  ) then
    raise exception 'invalid_brand' using errcode = 'P0001';
  end if;
  if p_campaign_id is not null and not exists (
    select 1 from public.campaigns where id = p_campaign_id and user_id = v_job.user_id
  ) then
    raise exception 'invalid_campaign' using errcode = 'P0001';
  end if;

  insert into public.generated_assets (
    user_id, project_id, brand_id, campaign_id, asset_type, title, content, search_text, metadata, provider, model
  ) values (
    v_job.user_id, p_project_id, p_brand_id, p_campaign_id, p_asset_type, left(p_title, 160), p_content,
    left(coalesce(p_search_text, ''), 50000), coalesce(p_metadata, '{}'::jsonb), v_job.provider, v_job.model
  )
  returning id into v_asset_id;

  update public.generation_jobs
     set status = 'succeeded', output_asset_id = v_asset_id, completed_at = now()
   where id = p_job_id;

  if p_campaign_id is not null then
    update public.campaigns set status = 'generated' where id = p_campaign_id;
  end if;

  return v_asset_id;
end;
$$;

create or replace function public.fail_generation(
  p_job_id uuid,
  p_error_code text,
  p_refund boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.generation_jobs
     set status = 'failed', error_code = left(p_error_code, 60), completed_at = now()
   where id = p_job_id and status = 'running';
  if found and p_refund then
    perform public._release_reservation(p_job_id);
  end if;
end;
$$;

-- Usage summary for the signed-in user (runs with the caller's RLS).
create or replace function public.get_my_usage()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'plan_id', p.plan_id,
    'plan_name', pl.name,
    'monthly_credits', pl.monthly_credits,
    'used', coalesce((
      select sum(l.units) from public.usage_ledger l
       where l.user_id = p.id and l.period = public.current_usage_period()
    ), 0),
    'period_start', public.current_usage_period(),
    'period_end', (public.current_usage_period() + interval '1 month')::date
  )
  from public.profiles p
  join public.plans pl on pl.id = p.plan_id
  where p.id = (select auth.uid());
$$;

-- Aggregates for the admin dashboard (service role only).
create or replace function public.admin_usage_summary(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with window_jobs as (
    select * from public.generation_jobs
     where created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
  )
  select jsonb_build_object(
    'total_jobs', (select count(*) from window_jobs),
    'succeeded', (select count(*) from window_jobs where status = 'succeeded'),
    'failed', (select count(*) from window_jobs where status = 'failed'),
    'active_users', (select count(distinct user_id) from window_jobs),
    'credits_used', coalesce((
      select sum(units) from public.usage_ledger
       where created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
    ), 0),
    'by_feature', coalesce((
      select jsonb_agg(jsonb_build_object('feature', feature, 'jobs', jobs, 'failed', failed) order by jobs desc)
        from (
          select feature, count(*) as jobs, count(*) filter (where status = 'failed') as failed
            from window_jobs group by feature
        ) f
    ), '[]'::jsonb),
    'by_error', coalesce((
      select jsonb_agg(jsonb_build_object('error_code', error_code, 'count', n) order by n desc)
        from (
          select error_code, count(*) as n from window_jobs
           where status = 'failed' group by error_code
        ) e
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'jobs', jobs) order by day)
        from (
          select (created_at at time zone 'utc')::date as day, count(*) as jobs
            from window_jobs group by 1
        ) d
    ), '[]'::jsonb)
  );
$$;

-- Lock down execution: Supabase grants EXECUTE on new functions to anon/authenticated
-- by default, so revoke and grant explicitly.
revoke execute on function public._release_reservation(uuid) from public, anon, authenticated;
revoke execute on function public._expire_stale_jobs(uuid) from public, anon, authenticated;
revoke execute on function public.reserve_generation(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.complete_generation(uuid, text, text, jsonb, text, jsonb, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.fail_generation(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.admin_usage_summary(integer) from public, anon, authenticated;

grant execute on function public.reserve_generation(uuid, text, text, text, text, jsonb) to service_role;
grant execute on function public.complete_generation(uuid, text, text, jsonb, text, jsonb, uuid, uuid, uuid) to service_role;
grant execute on function public.fail_generation(uuid, text, boolean) to service_role;
grant execute on function public.admin_usage_summary(integer) to service_role;

revoke execute on function public.get_my_usage() from public, anon;
grant execute on function public.get_my_usage() to authenticated;
