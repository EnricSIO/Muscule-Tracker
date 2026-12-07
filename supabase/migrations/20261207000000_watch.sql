-- Montre (Garmin Connect IQ) : voir docs/WATCH_API.md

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
