-- Cloud backup for MathMe: one private copy of each player's progress.
--
-- The browser's localStorage stays the main copy; these tables are the backup
-- it syncs with (src/lib/sync.ts, src/lib/cloud.ts). Every player starts as an
-- anonymous Supabase user, so nothing here ever needs a name or an email.
--
-- Two tables, because the two halves of the save behave differently:
--   progress  one row per player: XP, gems, badges, bests, cards, settings.
--             Small, changes in place, merged on the client, written with a
--             revision number so two devices can't overwrite each other.
--   sessions  one row per finished game. Append-only, never edited, so
--             devices just exchange the rows they haven't seen.

create table public.progress (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state      jsonb not null,
  -- Optimistic concurrency: a write must name the revision it was based on.
  rev        integer not null default 1 check (rev > 0),
  updated_at timestamptz not null default now(),
  -- A save is a few KB; the cap stops one account filling the free 500 MB.
  constraint progress_state_size check (pg_column_size(state) <= 262144)
);

create table public.sessions (
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Client-made key (start time + mode), so re-sending a game is harmless.
  id        text not null check (char_length(id) <= 64),
  -- Which browser sent it, so a device never downloads its own games back.
  device    text not null check (char_length(device) <= 64),
  at        timestamptz not null,
  body      jsonb not null check (pg_column_size(body) <= 4096),
  -- Server clock, used as the "give me what's new" cursor.
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create index sessions_user_synced_idx on public.sessions (user_id, synced_at);

-- Keep updated_at honest without trusting the client.
create function public.touch_updated_at() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger progress_touch before update on public.progress
for each row execute function public.touch_updated_at();

-- Row-level security: every row is visible and writable only by its owner.
-- Anonymous users sign in with the `authenticated` role, like any other user.
alter table public.progress enable row level security;
alter table public.sessions enable row level security;

create policy "Players read their own progress" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Players create their own progress" on public.progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Players update their own progress" on public.progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Players delete their own progress" on public.progress
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Players read their own sessions" on public.sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Players add their own sessions" on public.sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Players delete their own sessions" on public.sessions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Only signed-in players reach these tables; the bare public key gets nothing.
revoke all on public.progress, public.sessions from anon;
grant select, insert, update, delete on public.progress to authenticated;
grant select, insert, delete on public.sessions to authenticated;
