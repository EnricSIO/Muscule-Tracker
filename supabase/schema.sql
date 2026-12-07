-- Muscu Log — schéma Supabase
-- À exécuter une fois dans Supabase : SQL Editor → New query → coller → Run.

-- Programme + réglages : une ligne par utilisateur
create table if not exists public.profiles (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  program    jsonb not null,
  settings   jsonb not null,
  updated_at timestamptz not null default now()
);

-- Séances : une ligne par séance terminée
create table if not exists public.sessions (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null,
  day_id     text,
  day_name   text not null default '',
  started_at timestamptz not null,
  ended_at   timestamptz,
  notes      text not null default '',
  entries    jsonb not null,           -- [{ exId, name, sets: [{ weight, reps }] }]
  prs        jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists sessions_user_started_idx on public.sessions (user_id, started_at);

-- Droits d'accès via l'API : uniquement pour les utilisateurs connectés
-- (les visiteurs anonymes n'ont aucun accès)
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;

-- Sécurité : chaque utilisateur ne voit et ne modifie que ses propres lignes
alter table public.profiles enable row level security;
alter table public.sessions enable row level security;

drop policy if exists "profiles: own rows" on public.profiles;
create policy "profiles: own rows" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "sessions: own rows" on public.sessions;
create policy "sessions: own rows" on public.sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ------------------------------------------------------------
-- Montre (Garmin) : voir supabase/migrations/20261207000000_watch.sql
-- ------------------------------------------------------------

-- Où la séance a été faite, et fréquence cardiaque envoyée par la montre
alter table public.sessions add column if not exists source text not null default 'app';
alter table public.sessions drop constraint if exists sessions_source_check;
alter table public.sessions add constraint sessions_source_check check (source in ('app', 'watch'));
alter table public.sessions add column if not exists hr jsonb;

-- Jeton de la montre : un par utilisateur. Seul le hash SHA-256 est stocké ;
-- le jeton lui-même est généré dans l'app et affiché une seule fois.
create table if not exists public.watch_tokens (
  user_id      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

grant select, insert, update, delete on public.watch_tokens to authenticated;
alter table public.watch_tokens enable row level security;

drop policy if exists "watch_tokens: own rows" on public.watch_tokens;
create policy "watch_tokens: own rows" on public.watch_tokens
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Séance de décharge (n'entre pas dans les calculs de progression).
-- Avant, ce marqueur restait sur l'appareil : il suit maintenant la séance.
alter table public.sessions add column if not exists deload boolean not null default false;
