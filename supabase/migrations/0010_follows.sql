-- Followers: one-way follows between people, like Instagram. Anyone can see who follows whom.
-- You can follow or unfollow people yourself, and remove someone who follows you.
create table if not exists public.follows (
  follower_id uuid not null references public.profiles on delete cascade,
  followee_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on public.follows (followee_id, created_at desc);
create index if not exists follows_follower_idx on public.follows (follower_id, created_at desc);

alter table public.follows enable row level security;
drop policy if exists "follows are public" on public.follows;
create policy "follows are public" on public.follows for select using (true);
drop policy if exists "follow as yourself" on public.follows;
create policy "follow as yourself" on public.follows for insert to authenticated
  with check (follower_id = auth.uid()
              and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.banned));
drop policy if exists "unfollow or remove a follower" on public.follows;
create policy "unfollow or remove a follower" on public.follows for delete to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
