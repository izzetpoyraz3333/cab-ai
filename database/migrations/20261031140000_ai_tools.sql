-- AI tools: brand voice check, campaign localisation, and a content calendar.

alter table public.generated_assets drop constraint generated_assets_asset_type_check;
alter table public.generated_assets add constraint generated_assets_asset_type_check
  check (asset_type in ('campaign', 'visual_prompt', 'assistant_note', 'text', 'scene_3d', 'brand_check'));

insert into public.ai_features (id, name, credit_cost) values
  ('brand_check', 'Brand voice check', 1),
  ('campaign_translate', 'Campaign localisation', 3)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Content calendar
-- ---------------------------------------------------------------------------

create table public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scheduled_on date not null check (scheduled_on between date '2000-01-01' and date '2100-12-31'),
  platform text not null check (char_length(platform) between 1 and 40),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'planned' check (status in ('planned', 'ready', 'published')),
  asset_id uuid references public.generated_assets (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index calendar_entries_user_day_idx on public.calendar_entries (user_id, scheduled_on);
create trigger calendar_entries_updated_at before update on public.calendar_entries
  for each row execute function public.set_updated_at();

create or replace function public.enforce_calendar_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.calendar_entries where user_id = new.user_id) >= 2000 then
    raise exception 'calendar_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger calendar_entries_limit before insert on public.calendar_entries
  for each row execute function public.enforce_calendar_limit();

alter table public.calendar_entries enable row level security;
revoke all on public.calendar_entries from anon, authenticated;
grant select, delete on public.calendar_entries to authenticated;
grant insert (scheduled_on, platform, title, notes, status, asset_id, project_id) on public.calendar_entries to authenticated;
grant update (scheduled_on, platform, title, notes, status, asset_id, project_id) on public.calendar_entries to authenticated;

create policy "own calendar" on public.calendar_entries for select to authenticated using (user_id = (select auth.uid()));
create policy "add to own calendar" on public.calendar_entries for insert to authenticated with check (
  user_id = (select auth.uid())
  and (asset_id is null or exists (select 1 from public.generated_assets a where a.id = asset_id and a.user_id = (select auth.uid())))
  and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
);
create policy "edit own calendar" on public.calendar_entries for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (asset_id is null or exists (select 1 from public.generated_assets a where a.id = asset_id and a.user_id = (select auth.uid())))
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  );
create policy "delete own calendar" on public.calendar_entries for delete to authenticated using (user_id = (select auth.uid()));
create policy "require mfa when enrolled" on public.calendar_entries as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
