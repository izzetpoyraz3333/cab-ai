-- Presentation links: an owner can publish one of their campaigns as a read-only page at
-- /share/<token>. The token is random (122 bits), revocable (delete the row) and is the only
-- way in: the page reads through a SECURITY DEFINER function that returns just the campaign,
-- the brand's name and colours, and the author's public card. Nothing else about the brand
-- (voice, forbidden phrases, audience) or the account is exposed.

create table public.share_links (
  token text primary key default replace(gen_random_uuid()::text, '-', '') check (token ~ '^[0-9a-f]{32}$'),
  asset_id uuid not null unique references public.generated_assets (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  view_count integer not null default 0 check (view_count >= 0),
  created_at timestamptz not null default now()
);
create index share_links_user_idx on public.share_links (user_id);

alter table public.share_links enable row level security;
revoke all on public.share_links from anon, authenticated;
grant select, delete on public.share_links to authenticated;
grant insert (asset_id) on public.share_links to authenticated;

create policy "read own share links" on public.share_links for select to authenticated using (user_id = (select auth.uid()));
create policy "share own campaigns" on public.share_links for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.generated_assets a
     where a.id = asset_id and a.user_id = (select auth.uid()) and a.asset_type = 'campaign'
  )
);
create policy "revoke own share links" on public.share_links for delete to authenticated using (user_id = (select auth.uid()));
create policy "require mfa when enrolled" on public.share_links as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());

-- Read a shared campaign by token and count the view. Suspended authors' links stop working
-- (profile_cards excludes them).
create or replace function public.shared_campaign(p_token text)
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
           'title', a.title,
           'content', a.content,
           'created_at', a.created_at,
           'views', s.view_count + 1,
           'brand', case when b.id is null then null
                         else jsonb_build_object('name', b.name, 'colors', to_jsonb(b.brand_colors)) end,
           'author', jsonb_build_object('username', c.username, 'display_name', c.display_name)
         )
    into result
    from public.share_links s
    join public.generated_assets a on a.id = s.asset_id and a.asset_type = 'campaign'
    join public.profile_cards c on c.id = s.user_id
    left join public.brands b on b.id = a.brand_id and b.user_id = a.user_id
   where s.token = p_token;
  if result is not null then
    update public.share_links set view_count = view_count + 1 where token = p_token;
  end if;
  return result;
end;
$$;
revoke all on function public.shared_campaign(text) from public;
grant execute on function public.shared_campaign(text) to anon, authenticated;
