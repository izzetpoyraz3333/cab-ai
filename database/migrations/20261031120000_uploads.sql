-- Uploaded profile photos and brand logos. Files live on disk (DATA_DIR/uploads); the database
-- stores only the generated file name, so no user input ever becomes part of a path.

alter table public.profiles
  add column avatar_file text check (avatar_file is null or avatar_file ~ '^[0-9a-f]{32}\.webp$');
alter table public.brands
  add column logo_file text check (logo_file is null or logo_file ~ '^[0-9a-f]{32}\.webp$');

-- Uploads are written by the server (asService) after it has processed the image; request roles
-- must not point their row at an arbitrary file (e.g. another user's logo name). profiles already
-- uses explicit column grants. brands had a table-wide grant, which a column-level revoke can't
-- narrow in PostgreSQL — so replace it with explicit content-column grants.
revoke update (avatar_file) on public.profiles from authenticated;
revoke insert, update on public.brands from authenticated;
grant insert (name, description, industry, target_audience, tone_of_voice, brand_personality, preferred_language,
              brand_colors, typography, preferred_phrases, forbidden_phrases, products, website_url)
  on public.brands to authenticated;
grant update (name, description, industry, target_audience, tone_of_voice, brand_personality, preferred_language,
              brand_colors, typography, preferred_phrases, forbidden_phrases, products, website_url)
  on public.brands to authenticated;

-- The public author card prefers an uploaded photo over the Google profile picture.
create or replace view public.profile_cards with (security_barrier = true) as
  select p.id, p.username, p.display_name,
         case when p.avatar_file is not null then '/media/avatars/' || p.avatar_file else p.avatar_url end as avatar_url,
         p.bio, p.follower_count, p.following_count, p.created_at
    from public.profiles p
   where not p.is_suspended;
