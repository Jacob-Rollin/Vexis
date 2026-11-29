-- Retro Console OS — Phase 1 core schema
-- Enums, tables, indexes, RLS, ra_api_key protection, profile bootstrap trigger.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.profile_status as enum ('online', 'in_game', 'offline');
create type public.friendship_status as enum ('pending', 'accepted', 'blocked');
create type public.join_method as enum (
  'webrtc_stream',
  'parsec',
  'retroarch_netplay'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- profiles: 1:1 with auth.users
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text,
  avatar_url text,
  status public.profile_status not null default 'offline',
  current_game_title text,
  current_console text,
  ra_username text,
  ra_api_key text,
  is_pro boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (
    char_length(username) >= 3 and char_length(username) <= 32
  ),
  constraint profiles_username_format check (username ~ '^[a-zA-Z0-9_]+$')
);

create unique index profiles_username_unique_idx on public.profiles (lower(username));
create index profiles_status_idx on public.profiles (status);

-- friendships: undirected pair uniqueness via ordered (least, greatest)
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id),
  constraint friendships_pair_unique unique (requester_id, addressee_id)
);

-- Prevent A→B and B→A duplicates as separate rows
create unique index friendships_unordered_pair_idx
  on public.friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  );

create index friendships_requester_idx on public.friendships (requester_id);
create index friendships_addressee_idx on public.friendships (addressee_id);
create index friendships_status_idx on public.friendships (status);

-- games_library: metadata catalog only (no ROM/BIOS blobs)
create table public.games_library (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  console_system text not null,
  cover_art_url text,
  ra_game_id integer,
  created_at timestamptz not null default now(),
  constraint games_library_title_not_blank check (char_length(trim(title)) > 0)
);

create index games_library_console_idx on public.games_library (console_system);
create index games_library_title_idx on public.games_library (lower(title));
create unique index games_library_ra_game_id_uidx
  on public.games_library (ra_game_id)
  where ra_game_id is not null;

-- user_trophies: cached RetroAchievements / platform achievements
create table public.user_trophies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id uuid references public.games_library (id) on delete set null,
  ra_achievement_id integer,
  title text not null,
  description text,
  badge_url text,
  points integer not null default 0,
  unlocked_at timestamptz,
  is_hardcore boolean not null default false,
  created_at timestamptz not null default now(),
  constraint user_trophies_points_nonneg check (points >= 0)
);

create index user_trophies_user_idx on public.user_trophies (user_id);
create index user_trophies_game_idx on public.user_trophies (game_id);
create unique index user_trophies_user_ra_uidx
  on public.user_trophies (user_id, ra_achievement_id)
  where ra_achievement_id is not null;

-- game_sessions: multiplayer lobbies
create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  game_id uuid references public.games_library (id) on delete set null,
  title text not null,
  join_method public.join_method not null default 'webrtc_stream',
  is_active boolean not null default true,
  max_players integer not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint game_sessions_max_players_range check (
    max_players >= 2 and max_players <= 16
  )
);

create index game_sessions_host_idx on public.game_sessions (host_id);
create index game_sessions_active_idx on public.game_sessions (is_active)
  where is_active = true;

-- messages: DMs and lobby chat
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid references public.profiles (id) on delete cascade,
  session_id uuid references public.game_sessions (id) on delete cascade,
  session_invite_id uuid references public.game_sessions (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_not_blank check (char_length(trim(body)) > 0),
  constraint messages_has_target check (
    receiver_id is not null or session_id is not null
  )
);

create index messages_sender_idx on public.messages (sender_id);
create index messages_receiver_idx on public.messages (receiver_id);
create index messages_session_idx on public.messages (session_id);
create index messages_created_idx on public.messages (created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger friendships_set_updated_at
  before update on public.friendships
  for each row execute function public.set_updated_at();

create trigger game_sessions_set_updated_at
  before update on public.game_sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Auto-create profile on auth.users insert
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  candidate text;
  suffix integer := 0;
begin
  base_username := coalesce(
    nullif(regexp_replace(lower(coalesce(new.raw_user_meta_data->>'username', '')), '[^a-z0-9_]', '', 'g'), ''),
    nullif(regexp_replace(lower(split_part(coalesce(new.email, 'player'), '@', 1)), '[^a-z0-9_]', '', 'g'), ''),
    'player'
  );

  if char_length(base_username) < 3 then
    base_username := 'player';
  end if;

  if char_length(base_username) > 24 then
    base_username := left(base_username, 24);
  end if;

  candidate := base_username;

  while exists (
    select 1 from public.profiles p where lower(p.username) = lower(candidate)
  ) loop
    suffix := suffix + 1;
    candidate := base_username || suffix::text;
  end loop;

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    candidate,
    coalesce(new.raw_user_meta_data->>'display_name', candidate)
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- ra_api_key column privilege protection
-- Revoke direct table SELECT of ra_api_key from clients; expose via owner view.
-- ---------------------------------------------------------------------------
revoke all on table public.profiles from anon, authenticated;

-- Public profile columns only — ra_api_key is intentionally omitted from SELECT grants
-- so other users (and anon) cannot read it even when RLS allows the row.
grant select (
  id,
  username,
  display_name,
  avatar_url,
  status,
  current_game_title,
  current_console,
  ra_username,
  is_pro,
  created_at,
  updated_at
) on table public.profiles to authenticated, anon;

grant insert (
  id,
  username,
  display_name,
  avatar_url,
  status,
  current_game_title,
  current_console,
  ra_username,
  ra_api_key,
  is_pro
) on table public.profiles to authenticated;

-- Owners may update ra_api_key on their own row (RLS); nobody gets SELECT on that column.
grant update (
  username,
  display_name,
  avatar_url,
  status,
  current_game_title,
  current_console,
  ra_username,
  ra_api_key,
  is_pro
) on table public.profiles to authenticated;

-- Public-safe view (never includes ra_api_key)
create or replace view public.profiles_public
with (security_invoker = true)
as
select
  id,
  username,
  display_name,
  avatar_url,
  status,
  current_game_title,
  current_console,
  ra_username,
  is_pro,
  created_at,
  updated_at
from public.profiles;

grant select on public.profiles_public to authenticated, anon;

-- Owner-only helper to read own API key (security definer; returns null for others)
create or replace function public.get_own_ra_api_key()
returns text
language sql
security definer
set search_path = public
stable
as $$
  select ra_api_key
  from public.profiles
  where id = auth.uid();
$$;

revoke all on function public.get_own_ra_api_key() from public;
grant execute on function public.get_own_ra_api_key() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.games_library enable row level security;
alter table public.user_trophies enable row level security;
alter table public.game_sessions enable row level security;
alter table public.messages enable row level security;

-- profiles
create policy "Profiles are viewable by everyone"
  on public.profiles
  for select
  using (true);

create policy "Users can insert their own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ra_api_key: no SELECT column privilege for authenticated/anon.
-- Owners read their key only via public.get_own_ra_api_key().

-- friendships: visible to parties involved
create policy "Friendships visible to participants"
  on public.friendships
  for select
  to authenticated
  using (
    auth.uid() = requester_id
    or auth.uid() = addressee_id
  );

create policy "Users can request friendships"
  on public.friendships
  for insert
  to authenticated
  with check (auth.uid() = requester_id);

create policy "Participants can update friendships"
  on public.friendships
  for update
  to authenticated
  using (
    auth.uid() = requester_id
    or auth.uid() = addressee_id
  )
  with check (
    auth.uid() = requester_id
    or auth.uid() = addressee_id
  );

create policy "Participants can delete friendships"
  on public.friendships
  for delete
  to authenticated
  using (
    auth.uid() = requester_id
    or auth.uid() = addressee_id
  );

-- games_library: readable by authenticated; writes reserved for service role
create policy "Games library readable by authenticated"
  on public.games_library
  for select
  to authenticated
  using (true);

-- user_trophies: owners manage own; others can read unlocked trophies (public showcase)
create policy "Trophy owners can manage their trophies"
  on public.user_trophies
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Unlocked trophies are publicly readable"
  on public.user_trophies
  for select
  to authenticated
  using (unlocked_at is not null);

-- game_sessions: readable by authenticated; writable by host
create policy "Sessions readable by authenticated"
  on public.game_sessions
  for select
  to authenticated
  using (true);

create policy "Hosts can create sessions"
  on public.game_sessions
  for insert
  to authenticated
  with check (auth.uid() = host_id);

create policy "Hosts can update their sessions"
  on public.game_sessions
  for update
  to authenticated
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

create policy "Hosts can delete their sessions"
  on public.game_sessions
  for delete
  to authenticated
  using (auth.uid() = host_id);

-- messages: only sender/receiver (or session participants via session_id host/members)
-- Phase 1: DM = sender or receiver; lobby = sender or session host
create policy "Messages visible to sender or receiver"
  on public.messages
  for select
  to authenticated
  using (
    auth.uid() = sender_id
    or auth.uid() = receiver_id
    or (
      session_id is not null
      and exists (
        select 1
        from public.game_sessions s
        where s.id = messages.session_id
          and s.host_id = auth.uid()
      )
    )
  );

create policy "Users can send messages as themselves"
  on public.messages
  for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and (
      receiver_id is not null
      or session_id is not null
    )
  );

create policy "Senders can delete their messages"
  on public.messages
  for delete
  to authenticated
  using (auth.uid() = sender_id);

-- ---------------------------------------------------------------------------
-- Grants for remaining tables
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.friendships to authenticated;
grant select on public.games_library to authenticated;
grant select, insert, update, delete on public.user_trophies to authenticated;
grant select, insert, update, delete on public.game_sessions to authenticated;
grant select, insert, delete on public.messages to authenticated;
