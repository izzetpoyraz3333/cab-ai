-- Collections: named boards of community prompts and posts. Private by default; public ones
-- appear on the owner's profile. Items only reference content that is visible to the saver.

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (description is null or char_length(description) <= 300),
  is_public boolean not null default false,
  item_count integer not null default 0 check (item_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collections_user_idx on public.collections (user_id, updated_at desc);
create trigger collections_updated_at before update on public.collections
  for each row execute function public.set_updated_at();

create table public.collection_items (
  collection_id uuid not null references public.collections (id) on delete cascade,
  target_type text not null check (target_type in ('prompt', 'post')),
  target_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (collection_id, target_type, target_id)
);

alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
revoke all on public.collections, public.collection_items from anon, authenticated;
grant select on public.collections, public.collection_items to anon, authenticated;
grant insert (title, description, is_public) on public.collections to authenticated;
grant update (title, description, is_public) on public.collections to authenticated;
grant delete on public.collections to authenticated;
grant insert (collection_id, target_type, target_id) on public.collection_items to authenticated;
grant delete on public.collection_items to authenticated;

-- Collections can't exceed a sane size per user.
create or replace function public.enforce_collection_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.collections where user_id = new.user_id) >= 50 then
    raise exception 'collection_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger collections_limit before insert on public.collections
  for each row execute function public.enforce_collection_limit();

create policy "read own or public collections" on public.collections for select to anon, authenticated using (
  user_id = (select auth.uid()) or (is_public and public.is_active_author(user_id))
);
create policy "create own collections" on public.collections for insert to authenticated with check (user_id = (select auth.uid()));
create policy "edit own collections" on public.collections for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own collections" on public.collections for delete to authenticated using (user_id = (select auth.uid()));

-- Items follow their collection's visibility (the subquery runs under the collections policy).
create policy "read items of visible collections" on public.collection_items for select to anon, authenticated using (
  exists (select 1 from public.collections c where c.id = collection_id)
);
create policy "add visible content to own collections" on public.collection_items for insert to authenticated with check (
  exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  and case target_type
    when 'post' then exists (select 1 from public.community_posts p where p.id = target_id and p.hidden_at is null)
    when 'prompt' then exists (
      select 1 from public.prompt_templates t where t.id = target_id and t.visibility in ('public', 'system') and t.hidden_at is null
    )
  end
);
create policy "remove from own collections" on public.collection_items for delete to authenticated using (
  exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid()))
);

create or replace function public.on_collection_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select item_count from public.collections where id = new.collection_id) >= 500 then
      raise exception 'collection_full' using errcode = 'P0001';
    end if;
    update public.collections set item_count = item_count + 1, updated_at = now() where id = new.collection_id;
    return new;
  end if;
  update public.collections set item_count = greatest(item_count - 1, 0), updated_at = now() where id = old.collection_id;
  return old;
end;
$$;
create trigger collection_items_count before insert or delete on public.collection_items
  for each row execute function public.on_collection_item();

create policy "require mfa when enrolled" on public.collections as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
create policy "require mfa when enrolled" on public.collection_items as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
