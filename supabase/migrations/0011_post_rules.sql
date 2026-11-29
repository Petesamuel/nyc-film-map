-- Post rules (Nov 2026): old photos only (2010 and earlier, except film and TV stills), no AI images,
-- optional link to the original source and optional photographer or collection name.
alter table public.posts add column if not exists source_url text check (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https?://'));
alter table public.posts add column if not exists photographer text check (photographer is null or char_length(photographer) <= 120);
alter table public.posts add column if not exists not_ai boolean not null default false;
-- new type: f = film or TV still (the only kind allowed after 2010)
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('p','c','i','m','b','d','f'));
-- new posts must have a year, be 2010 or earlier unless a film still, and be confirmed as not AI made
alter table public.posts drop constraint if exists posts_rules_check;
alter table public.posts add constraint posts_rules_check
  check (year_taken is not null and (year_taken <= 2010 or kind = 'f') and not_ai) not valid;
