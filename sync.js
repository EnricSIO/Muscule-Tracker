'use strict';

/* ============================================================
   Synchronisation avec Supabase (PostgreSQL hébergé).
   Principe "offline-first" :
   - tout est d'abord enregistré localement (l'app marche sans réseau) ;
   - les changements sont mis en file d'attente puis envoyés à la base
     dès que le réseau est là ;
   - la base fait foi pour l'historique : un appareil récupère les séances
     faites sur un autre.
   Dépend des globales de app.js (state, save, render, toast, DEFAULT_SETTINGS),
   utilisées uniquement à l'exécution.
   ============================================================ */

const Sync = (() => {
  const cfg = window.MUSCU_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = enabled
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'muscu.auth' },
      })
    : null;

  let user = null;
  let status = 'idle'; // idle | syncing | ok | offline | error
  let lastError = '';
  let running = false;
  let again = false;
  let firstSync = false;
  let debounceT = null;

  const DEFAULT_META = { pending: [], deleted: [], profileDirty: false, profileRev: 0, profileUpdatedAt: 0, lastSync: 0, userId: null };

  function meta() {
    state.sync = { ...DEFAULT_META, ...(state.sync || {}) };
    return state.sync;
  }

  /* ---------- File d'attente (appelée par app.js) ---------- */

  function sessionChanged(id) {
    const m = meta();
    if (!m.pending.includes(id)) m.pending.push(id);
    m.deleted = m.deleted.filter((x) => x !== id);
    save();
    schedule(300);
  }
  function sessionDeleted(id) {
    const m = meta();
    m.pending = m.pending.filter((x) => x !== id);
    if (user && !m.deleted.includes(id)) m.deleted.push(id);
    save();
    schedule(300);
  }
  function profileChanged() {
    const m = meta();
    m.profileDirty = true;
    m.profileRev++;
    save();
    schedule(2500);
  }
  function allChanged() {
    const m = meta();
    m.pending = state.sessions.map((s) => s.id);
    m.profileDirty = true;
    m.profileRev++;
    save();
    schedule(300);
  }
  function schedule(ms) {
    if (!user) return;
    clearTimeout(debounceT);
    debounceT = setTimeout(syncNow, ms);
  }

  /* ---------- Conversion local <-> base ---------- */

  const toRow = (s) => ({
    user_id: user.id,
    id: s.id,
    day_id: s.dayId ?? null,
    day_name: s.dayName || '',
    started_at: new Date(s.date).toISOString(),
    ended_at: s.end ? new Date(s.end).toISOString() : null,
    notes: s.notes || '',
    entries: s.entries || [],
    prs: s.prs || [],
    updated_at: new Date().toISOString(),
  });
  const fromRow = (r) => ({
    id: r.id,
    dayId: r.day_id,
    dayName: r.day_name,
    date: Date.parse(r.started_at),
    end: r.ended_at ? Date.parse(r.ended_at) : Date.parse(r.started_at),
    notes: r.notes || '',
    entries: r.entries || [],
    prs: r.prs || [],
  });

  /* ---------- Synchronisation ---------- */

  async function syncNow() {
    if (!sb || !user) return;
    if (running) { again = true; return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    running = true;
    setStatus('syncing');
    const before = JSON.stringify([state.sessions.map((s) => s.id), state.program, state.settings]);
    try {
      const m = meta();

      // 1. Suppressions
      if (m.deleted.length) {
        const ids = [...m.deleted];
        const { error } = await sb.from('sessions').delete().eq('user_id', user.id).in('id', ids);
        if (error) throw error;
        m.deleted = m.deleted.filter((i) => !ids.includes(i));
      }

      // 2. Séances nouvelles / modifiées
      if (m.pending.length) {
        const ids = [...m.pending];
        const rows = state.sessions.filter((s) => ids.includes(s.id)).map(toRow);
        for (let i = 0; i < rows.length; i += 200) {
          const { error } = await sb.from('sessions').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,id' });
          if (error) throw error;
        }
        m.pending = m.pending.filter((i) => !ids.includes(i));
      }

      // 3. Programme + réglages (le plus récent gagne)
      const { data: prof, error: pe } = await sb.from('profiles').select('program,settings,updated_at').eq('user_id', user.id).maybeSingle();
      if (pe) throw pe;
      const remoteT = prof ? Date.parse(prof.updated_at) : 0;
      if (prof && (firstSync || (!m.profileDirty && remoteT > m.profileUpdatedAt))) {
        state.program = prof.program && Array.isArray(prof.program.days) ? prof.program : state.program;
        if (typeof migrateProgram === 'function') migrateProgram(state.program);
        state.settings = { ...DEFAULT_SETTINGS, ...(prof.settings || {}) };
        m.profileUpdatedAt = remoteT;
        m.profileDirty = false;
      } else if (!prof || m.profileDirty) {
        const rev = m.profileRev;
        const now = new Date().toISOString();
        const { error } = await sb.from('profiles').upsert({ user_id: user.id, program: state.program, settings: state.settings, updated_at: now });
        if (error) throw error;
        m.profileUpdatedAt = Date.parse(now);
        if (m.profileRev === rev) m.profileDirty = false;
      }
      firstSync = false;

      // 4. Récupère tout l'historique (la base fait foi)
      const remote = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('sessions').select('*').eq('user_id', user.id)
          .order('started_at', { ascending: true }).range(from, from + 999);
        if (error) throw error;
        remote.push(...data.map(fromRow));
        if (data.length < 1000) break;
      }
      const remoteIds = new Set(remote.map((s) => s.id));
      const localOnly = state.sessions.filter((s) => m.pending.includes(s.id) && !remoteIds.has(s.id));
      state.sessions = [...remote.filter((s) => !m.deleted.includes(s.id)), ...localOnly].sort((a, b) => a.date - b.date);

      m.lastSync = Date.now();
      lastError = '';
      save();
      setStatus(pendingCount() ? 'syncing' : 'ok');
      const after = JSON.stringify([state.sessions.map((s) => s.id), state.program, state.settings]);
      if (after !== before) safeRender();
    } catch (e) {
      lastError = (e && (e.message || e.error_description)) || String(e);
      setStatus(navigator.onLine ? 'error' : 'offline');
      console.warn('Sync error', e);
    } finally {
      running = false;
      if (again) { again = false; setTimeout(syncNow, 50); }
    }
  }

  // Ne pas redessiner sous les doigts de l'utilisateur pendant qu'il tape
  function safeRender() {
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    render();
  }

  function pendingCount() {
    const m = meta();
    return m.pending.length + m.deleted.length + (m.profileDirty ? 1 : 0);
  }

  function setStatus(s) {
    status = s;
    document.querySelectorAll('[data-sync-status]').forEach((el) => { el.textContent = statusLabel(); });
  }

  function statusLabel() {
    if (!user) return '';
    const n = pendingCount();
    switch (status) {
      case 'syncing': return '⏳ Synchronisation…';
      case 'offline': return `📴 Hors-ligne${n ? ` · ${n} en attente` : ''}`;
      case 'error': return `⚠️ Synchro en échec${n ? ` · ${n} en attente` : ''}`;
      case 'ok': return '☁️ Synchronisé';
      default: return n ? `⏳ ${n} en attente` : '☁️ Connecté';
    }
  }

  /* ---------- Compte ---------- */

  async function onLogin() {
    const m = meta();
    if (m.userId && m.userId !== user.id) {
      // Données locales d'un autre compte : on repart de zéro sur cet appareil
      Object.assign(state, freshState());
    }
    const m2 = meta();
    m2.userId = user.id;
    m2.pending = state.sessions.map((s) => s.id); // envoie ce qui a été fait avant connexion
    m2.deleted = [];
    firstSync = true;
    save();
    render();
    await syncNow();
  }
  function freshState() {
    return { program: defaultProgram(), sessions: [], active: state.active, settings: { ...DEFAULT_SETTINGS }, sync: { ...DEFAULT_META } };
  }

  const redirectTo = () => location.origin + location.pathname;

  async function signIn(email, password) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }
  async function signUp(email, password) {
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
    if (error) throw error;
    return !data.session; // true = email de confirmation à valider
  }
  async function resetPassword(email) {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
    if (error) throw error;
  }
  async function updatePassword(password) {
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
  }
  async function signOut() {
    await sb.auth.signOut({ scope: 'local' });
    user = null;
    const fresh = freshState();
    fresh.active = null;
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, fresh);
    save();
    render();
  }

  async function init() {
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    user = data.session?.user || null;
    if (user) {
      if (meta().userId !== user.id) onLogin();
      else syncNow();
    }
    sb.auth.onAuthStateChange((event, session) => {
      const prev = user?.id;
      user = session?.user || null;
      // Ne pas appeler Supabase directement dans ce callback (recommandation de la lib)
      if (event === 'PASSWORD_RECOVERY') setTimeout(() => { ui.view = 'more'; ui.recovery = true; render(); }, 0);
      if (user && user.id !== prev) setTimeout(onLogin, 0);
      else if (!user && prev) setTimeout(render, 0);
    });
    window.addEventListener('online', () => syncNow());
    window.addEventListener('offline', () => setStatus('offline'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
    setInterval(() => { if (pendingCount()) syncNow(); }, 60000);
    render();
  }

  return {
    get enabled() { return enabled; },
    get user() { return user; },
    get lastError() { return lastError; },
    get lastSync() { return meta().lastSync; },
    pendingCount, statusLabel,
    init, syncNow, signIn, signUp, signOut, resetPassword, updatePassword,
    sessionChanged, sessionDeleted, profileChanged, allChanged,
  };
})();
