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
