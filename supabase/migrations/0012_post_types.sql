-- Post types (Nov 2026): the built-in types, "Other" with the poster's own description,
-- and any new type Pete approves from the admin page. Also lets people give a decade instead of a year.
create table if not exists public.post_types (
  code text primary key check (code ~ '^[a-z0-9_]{1,20}$'),
  label text not null check (char_length(label) between 1 and 40),
  sort int not null default 50,
  created_at timestamptz not null default now()
);
alter table public.post_types enable row level security;
drop policy if exists "anyone reads post types" on public.post_types;
create policy "anyone reads post types" on public.post_types for select using (true);
drop policy if exists "admins manage post types" on public.post_types;
create policy "admins manage post types" on public.post_types for all using (public.is_admin()) with check (public.is_admin());
insert into public.post_types (code, label, sort) values
  ('p','Photo',1),('c','Postcard',2),('i','Illustration or print',3),('m','Map',4),
  ('b','Blueprint or plan',5),('d','Document',6),('f','Film or TV still',7),('o','Other',99)
on conflict (code) do nothing;
-- a post's type must be one of the types in the table
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts drop constraint if exists posts_kind_fk;
alter table public.posts add constraint posts_kind_fk foreign key (kind) references public.post_types (code) on update cascade;
-- "Other" needs a short description from the poster
alter table public.posts add column if not exists kind_other text check (kind_other is null or char_length(kind_other) between 2 and 40);
alter table public.posts drop constraint if exists posts_other_check;
alter table public.posts add constraint posts_other_check check (kind <> 'o' or kind_other is not null) not valid;
-- decade instead of an exact year (year_taken holds the first year of the decade, e.g. 1970)
alter table public.posts add column if not exists year_decade boolean not null default false;
