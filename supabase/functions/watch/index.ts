// Edge Function « watch » : API de la montre Garmin (contrat : docs/WATCH_API.md).
//   GET  /watch/plan     → prochaine séance (WatchPlan)
//   POST /watch/session  → enregistre une séance faite sur la montre, renvoie { ok, next }
// Authentification : Authorization: Bearer <jeton montre>, comparé à son hash SHA-256
// (table watch_tokens). La clé service_role reste ici, côté serveur : la montre ne la voit jamais.
// Déployer avec verify_jwt = false (supabase/config.toml) : le jeton montre n'est pas un JWT.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildWatchPlan, fromWatch, serverCtx, sessionToRow, validateWatchSession } from './engine.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const fail = (status: number, error: string) => json(status, { error });

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Utilisateur du jeton, ou null. */
async function userOf(req: Request): Promise<string | null> {
  const m = /^Bearer\s+(mt_[A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization') || '');
  if (!m) return null;
  const { data } = await db.from('watch_tokens').select('user_id').eq('token_hash', await sha256(m[1])).maybeSingle();
  if (!data) return null;
  await db.from('watch_tokens').update({ last_used_at: new Date().toISOString() }).eq('user_id', data.user_id);
  return data.user_id as string;
}

/** Programme, réglages et historique de l'utilisateur. */
async function loadCtx(userId: string) {
  const { data: prof, error } = await db.from('profiles').select('program,settings').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!prof?.program?.days) return null;
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await db.from('sessions').select('*').eq('user_id', userId)
      .order('started_at', { ascending: true }).range(from, from + 999);
    if (e) throw e;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return serverCtx(prof, rows, Date.now());
}

Deno.serve(async (req) => {
  try {
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    const route = path.slice(path.lastIndexOf('/') + 1);
    const userId = await userOf(req);
    if (!userId) return fail(401, 'token');

    if (req.method === 'GET' && route === 'plan') {
      const c = await loadCtx(userId);
      const plan = c && buildWatchPlan(c);
      return plan ? json(200, plan) : fail(404, 'no_program');
    }

    if (req.method === 'POST' && route === 'session') {
      let body: unknown;
      try { body = await req.json(); } catch { return fail(422, 'json'); }
      const bad = validateWatchSession(body);
      if (bad) return fail(422, bad);
      const c = await loadCtx(userId);
      if (!c) return fail(404, 'no_program');
      const ws = body as { id: string };
      // Idempotent : la même séance renvoyée après une coupure ne crée rien de plus
      if (!c.sessions.some((s: { id: string }) => s.id === ws.id)) {
        const session = fromWatch(c, body);
        const { error } = await db.from('sessions').upsert(sessionToRow(session, userId), { onConflict: 'user_id,id', ignoreDuplicates: true });
        if (error) throw error;
        c.sessions.push(session);
        c.sessions.sort((a: { date: number }, b: { date: number }) => a.date - b.date);
      }
      return json(200, { ok: true, next: buildWatchPlan(c) });
    }

    return fail(404, 'route');
  } catch (e) {
    console.error(e);
    return fail(500, 'server');
  }
});
