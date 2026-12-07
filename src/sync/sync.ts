/* ============================================================
   Synchronisation avec Supabase (PostgreSQL hébergé).
   Principe "offline-first" :
   - tout est d'abord enregistré localement (l'app marche sans réseau) ;
   - les changements sont mis en file d'attente puis envoyés à la base
     dès que le réseau est là ;
   - la base fait foi pour l'historique : un appareil récupère les séances
     faites sur un autre.
   ============================================================ */
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';
import type { Session, SyncMeta } from '../engine/types';
import type { Ctx } from '../engine/coach';
import { catchUp, sessionFromRow, sessionToRow, unapplied, type SessionRow } from '../engine/watch';
import { DEFAULT_SETTINGS, defaultProgram, migrateProgram, refresh, save, state, ui } from '../state/store';

// Tests : window.__MUSCU_SUPABASE__ = null (sans base) ou { url, key } (fausse base), défini avant le chargement.
const g = globalThis as unknown as { __MUSCU_SUPABASE__?: { url: string; key: string } | null };
const overridden = '__MUSCU_SUPABASE__' in g;
const URL_ = overridden ? g.__MUSCU_SUPABASE__?.url || '' : SUPABASE_URL;
const KEY_ = overridden ? g.__MUSCU_SUPABASE__?.key || '' : SUPABASE_KEY;

export const enabled = !!(URL_ && KEY_);
// La librairie Supabase est chargée à part, après le premier affichage (l'app démarre plus vite, même hors-ligne).
let sb: SupabaseClient | null = null;
let loading: Promise<SupabaseClient> | null = null;
function client(): Promise<SupabaseClient> {
  loading ??= import('@supabase/supabase-js').then(({ createClient }) =>
    (sb = createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'muscu.auth' } })));
  return loading;
}

let user: User | null = null;
let status: 'idle' | 'syncing' | 'ok' | 'offline' | 'error' = 'idle';
let lastError = '';
let running = false;
let again = false;
let firstSync = false;
let debounceT: ReturnType<typeof setTimeout> | undefined;

const DEFAULT_META: SyncMeta = { pending: [], deleted: [], profileDirty: false, profileRev: 0, profileUpdatedAt: 0, lastSync: 0, userId: null };

/** Métadonnées de synchro. Toujours le MÊME objet (modifié en place) : une synchro en cours
 *  continue d'écrire dedans même si l'écran est redessiné entre-temps. */
function meta(): SyncMeta {
  if (!state.sync) state.sync = { ...DEFAULT_META, pending: [], deleted: [] };
  const m = state.sync as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(DEFAULT_META)) if (m[k] === undefined) m[k] = Array.isArray(v) ? [] : v;
  return state.sync;
}

/* ---------- File d'attente ---------- */

export function sessionChanged(id: string): void {
  const m = meta();
  if (!m.pending.includes(id)) m.pending.push(id);
  m.deleted = m.deleted.filter((x) => x !== id);
  save();
  schedule(300);
}
export function sessionDeleted(id: string): void {
  const m = meta();
  m.pending = m.pending.filter((x) => x !== id);
  if (user && !m.deleted.includes(id)) m.deleted.push(id);
  save();
  schedule(300);
}
export function profileChanged(): void {
  const m = meta();
  m.profileDirty = true;
  m.profileRev++;
  save();
  schedule(2500);
}
export function allChanged(): void {
  const m = meta();
  m.pending = state.sessions.map((s) => s.id);
  m.profileDirty = true;
  m.profileRev++;
  save();
  schedule(300);
}
function schedule(ms: number) {
  if (!user) return;
  clearTimeout(debounceT);
  debounceT = setTimeout(syncNow, ms);
}

/* ---------- Conversion local <-> base ---------- */

type Row = SessionRow;
const toRow = (s: Session): Row => sessionToRow(s, user!.id);
const fromRow = sessionFromRow;

/* ---------- Synchronisation ---------- */

export async function syncNow(): Promise<void> {
  if (!sb || !user) return;
  if (running) { again = true; return; }
  if (!navigator.onLine) { setStatus('offline'); return; }
  running = true;
  setStatus('syncing');
  const before = JSON.stringify([state.sessions.map((s) => s.id), state.program, state.settings]);
  try {
    const m = meta();
    const uidv = user.id;

    // 1. Suppressions
    if (m.deleted.length) {
      const ids = [...m.deleted];
      const { error } = await sb.from('sessions').delete().eq('user_id', uidv).in('id', ids);
      if (error) throw error;
      m.deleted = m.deleted.filter((i) => !ids.includes(i));
    }

    // 2. Séances nouvelles / modifiées
    if (m.pending.length) {
      const ids = [...m.pending];
      const rows = state.sessions.filter((s) => ids.includes(s.id)).map(toRow);
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        let { error } = await sb.from('sessions').upsert(chunk, { onConflict: 'user_id,id' });
        // Base pas encore migrée (colonnes deload / source / hr absentes) : on envoie sans elles
        if (error && error.code === 'PGRST204') {
          ({ error } = await sb.from('sessions').upsert(chunk.map(({ deload: _d, source: _s, hr: _h, ...r }) => r), { onConflict: 'user_id,id' }));
        }
        if (error) throw error;
      }
      m.pending = m.pending.filter((i) => !ids.includes(i));
    }

    // 3. Programme + réglages (le plus récent gagne)
    const { data: prof, error: pe } = await sb.from('profiles').select('program,settings,updated_at').eq('user_id', uidv).maybeSingle();
    if (pe) throw pe;
    const remoteT = prof ? Date.parse(prof.updated_at) : 0;
    if (prof && (firstSync || (!m.profileDirty && remoteT > m.profileUpdatedAt))) {
      if (prof.program && Array.isArray(prof.program.days)) state.program = prof.program;
      migrateProgram(state.program);
      state.settings = { ...DEFAULT_SETTINGS, ...(prof.settings || {}) };
      m.profileUpdatedAt = remoteT;
      m.profileDirty = false;
    } else if (!prof || m.profileDirty) {
      const rev = m.profileRev;
      const now = new Date().toISOString();
      const { error } = await sb.from('profiles').upsert({ user_id: uidv, program: state.program, settings: state.settings, updated_at: now });
      if (error) throw error;
      m.profileUpdatedAt = Date.parse(now);
      if (m.profileRev === rev) m.profileDirty = false;
    }
    firstSync = false;

    // 4. Récupère tout l'historique (la base fait foi)
    const remote: Session[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('sessions').select('*').eq('user_id', uidv)
        .order('started_at', { ascending: true }).range(from, from + 999);
      if (error) throw error;
      remote.push(...(data as Row[]).map(fromRow));
      if (data.length < 1000) break;
    }
    const remoteIds = new Set(remote.map((s) => s.id));
    const localOnly = state.sessions.filter((s) => m.pending.includes(s.id) && !remoteIds.has(s.id));
    state.sessions = [...remote.filter((s) => !m.deleted.includes(s.id)), ...localOnly].sort((a, b) => a.date - b.date);
    applyWatchSessions();

    m.lastSync = Date.now();
    lastError = '';
    save();
    setStatus(pendingCount() ? 'syncing' : 'ok');
    const after = JSON.stringify([state.sessions.map((s) => s.id), state.program, state.settings]);
    if (after !== before) refresh();
  } catch (e) {
    const err = e as { message?: string; error_description?: string };
    lastError = err?.message || err?.error_description || String(e);
    setStatus(navigator.onLine ? 'error' : 'offline');
    console.warn('Sync error', e);
  } finally {
    running = false;
    if (again) { again = false; setTimeout(syncNow, 50); }
  }
}

/** Séances faites sur la montre : décharge et plateaux, comme une séance de l'app (une seule fois). */
function applyWatchSessions(): void {
  if (state.active) return; // on attend la fin de la séance en cours
  const c: Ctx = { program: state.program, sessions: state.sessions, settings: state.settings, now: Date.now() };
  if (!unapplied(c).length) return;
  catchUp(c);
  state.sessions = c.sessions;
  profileChanged();
}

export function pendingCount(): number {
  const m = meta();
  return m.pending.length + m.deleted.length + (m.profileDirty ? 1 : 0);
}

function setStatus(s: typeof status) {
  status = s;
  refresh();
}

export function statusLabel(): string {
  if (!user) return '';
  const n = pendingCount();
  switch (status) {
    case 'syncing': return 'Synchronisation…';
    case 'offline': return `Hors-ligne${n ? ` · ${n} en attente` : ''}`;
    case 'error': return `Synchro en échec${n ? ` · ${n} en attente` : ''}`;
    case 'ok': return 'Synchronisé';
    default: return n ? `${n} en attente` : 'Connecté';
  }
}

/* ---------- Compte ---------- */

function resetLocal(keepActive: boolean) {
  const active = keepActive ? state.active : null;
  state.program = defaultProgram();
  state.sessions = [];
  state.active = active;
  state.settings = { ...DEFAULT_SETTINGS };
  state.sync = { ...DEFAULT_META, pending: [], deleted: [] };
}

async function onLogin() {
  if (!user) return;
  const m = meta();
  // Données locales d'un autre compte : on repart de zéro sur cet appareil
  if (m.userId && m.userId !== user.id) resetLocal(true);
  const m2 = meta();
  m2.userId = user.id;
  m2.pending = state.sessions.map((s) => s.id); // envoie ce qui a été fait avant connexion
  m2.deleted = [];
  firstSync = true;
  save();
  refresh();
  await syncNow();
}

const redirectTo = () => location.origin + location.pathname;

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await (await client()).auth.signInWithPassword({ email, password });
  if (error) throw error;
}
/** Renvoie true si un email de confirmation doit être validé. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await (await client()).auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) throw error;
  return !data.session;
}
export async function resetPassword(email: string): Promise<void> {
  const { error } = await (await client()).auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
  if (error) throw error;
}
export async function updatePassword(password: string): Promise<void> {
  const { error } = await (await client()).auth.updateUser({ password });
  if (error) throw error;
}
export async function signOut(): Promise<void> {
  await (await client()).auth.signOut({ scope: 'local' });
  user = null;
  resetLocal(false);
  save();
  refresh();
}

export async function init(): Promise<void> {
  if (!enabled) return;
  const sb = await client();
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  if (user) {
    if (meta().userId !== user.id) onLogin();
    else syncNow();
  }
  sb.auth.onAuthStateChange((event, session) => {
    const prev = user?.id;
    user = session?.user || null;
    // Ne pas appeler Supabase directement dans ce callback (recommandation de la librairie)
    if (event === 'PASSWORD_RECOVERY') setTimeout(() => { ui.view = 'more'; ui.recovery = true; refresh(); }, 0);
    if (user && user.id !== prev) setTimeout(onLogin, 0);
    else if (!user && prev) setTimeout(refresh, 0);
  });
  window.addEventListener('online', () => { syncNow(); });
  window.addEventListener('offline', () => setStatus('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  setInterval(() => { if (pendingCount()) syncNow(); }, 60000);
  refresh();
}

export const getUser = (): User | null => user;
export const getLastError = (): string => lastError;
export const getLastSync = (): number => meta().lastSync;

/* ---------- Montre (Garmin) ---------- */

/** Adresse de l'API montre (Edge Function `watch`) et clé publique, à régler dans l'app montre. */
export const watchApiUrl = (): string => (URL_ ? `${URL_.replace(/\/+$/, '')}/functions/v1/watch` : '');
export const publicKey = (): string => KEY_;

export interface WatchLink { created: number; lastUsed: number | null }

/** Montre associée au compte (null : aucune). */
export async function watchLink(): Promise<WatchLink | null> {
  if (!sb || !user) return null;
  const { data, error } = await sb.from('watch_tokens').select('created_at,last_used_at').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return data ? { created: Date.parse(data.created_at), lastUsed: data.last_used_at ? Date.parse(data.last_used_at) : null } : null;
}

const b64url = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Crée (ou remplace) le jeton de la montre. Le jeton n'est renvoyé qu'ici : seul son hash est enregistré. */
export async function pairWatch(): Promise<string> {
  if (!sb || !user) throw new Error('Connecte-toi d\'abord');
  const token = `mt_${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const { error } = await sb.from('watch_tokens').upsert(
    { user_id: user.id, token_hash: await sha256Hex(token), created_at: new Date().toISOString(), last_used_at: null },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
  return token;
}

/** Dissocie la montre : son jeton ne marche plus. */
export async function unpairWatch(): Promise<void> {
  if (!sb || !user) return;
  const { error } = await sb.from('watch_tokens').delete().eq('user_id', user.id);
  if (error) throw error;
}
