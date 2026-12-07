/* Profil : compte, réglages (regroupés en blocs repliables), matériel, sauvegarde, aide. */
import { useEffect, useState } from 'react';
import { VOLUME_TARGETS } from '../engine/science';
import type { Settings } from '../engine/types';
import { exportData, importData, platesLabel, programChanged, resetAll, resetCalibration, rirBiasInfo, startDeload, stopDeload } from '../state/logic';
import { DEFAULT_SETTINGS, go, refresh, science, state, toast, ui } from '../state/store';
import { fmt, num, refShort } from '../state/format';
import * as Sync from '../sync/sync';
import { Chips, Field, Section, numTxt } from '../ui/common';
import { Icon } from '../ui/Icon';
import { Glossary, openTour } from '../ui/Tour';

function setOpt<K extends keyof Settings>(k: K, v: Settings[K]) { state.settings[k] = v; programChanged(); refresh(); }

function NumSetting({ k, label }: { k: 'daysPerWeek' | 'rest' | 'deloadAfter' | 'deloadPct' | 'barWeight' | 'bodyWeight'; label: string }) {
  const v = state.settings[k];
  return (
    <label className="field"><span>{label}</span>
      <Field inputMode="decimal" data-s={k} value={numTxt(v as number | null, k === 'bodyWeight')}
        onValue={(raw) => {
          if (k === 'bodyWeight') state.settings.bodyWeight = raw.trim() === '' ? null : Math.max(0, num(raw, 0)) || null;
          else state.settings[k] = Math.max(k === 'daysPerWeek' ? 1 : 0, num(raw, DEFAULT_SETTINGS[k] as number));
          programChanged();
        }} onDone={() => refresh()} /></label>
  );
}

function FailureSettings() {
  const st = state.settings;
  const info = rirBiasInfo();
  const biasTxt = !info.n ? 'Pas encore de mesure.'
    : info.n < 2 ? '1 mesure : il en faut au moins 2 avant de corriger.'
      : Math.abs(info.bias) < 0.5 ? `Tes estimations sont justes (${info.n} mesures) : aucune correction.`
        : `Tu ${info.bias > 0 ? 'sous-estimes' : 'surestimes'} tes reps en réserve d'environ ${fmt(Math.abs(info.bias))} rep (${info.n} mesures) : l'app corrige automatiquement tes RIR.`;
  const help = {
    off: 'Toutes les séries s\'arrêtent à ton RIR cible.',
    isolation: 'Bon compromis : l\'échec apporte un léger plus pour le muscle, et sur l\'isolation il coûte peu en fatigue et en risque.',
    all: 'Possible, mais sur les gros mouvements lourds (squat, soulevé de terre), l\'échec fatigue beaucoup pour aucun gain de force supplémentaire.',
  }[st.failureMode || 'off'];
  return (
    <>
      <div className="lbl">Dernière série à l'échec</div>
      <Chips value={st.failureMode} onPick={(v) => setOpt('failureMode', v)} options={[['off', 'Jamais'], ['isolation', 'Isolation seulement'], ['all', 'Tous les exercices']]} />
      <p className="muted small">{help} La série à l'échec est comptée comme volontaire : elle ne fait pas baisser tes charges. {refShort('robinson2024')} · {refShort('refalo2023')}</p>
      <div className="lbl" style={{ marginTop: 12 }}>Calibration du RIR</div>
      <p className="small" style={{ margin: 0 }}>{biasTxt}</p>
      <p className="muted small">Tout le monde se trompe un peu sur son RIR, surtout loin de l'échec. En estimant ton RIR puis en continuant jusqu'à l'échec, l'app mesure ton écart et corrige ses calculs. {refShort('halperin2022')}</p>
      <label className="row check-row" style={{ marginTop: 4 }}><input type="checkbox" checked={st.autoCalib} onChange={(e) => setOpt('autoCalib', e.target.checked)} /> Calibration automatique toutes les ~2 semaines (sur un exercice d'isolation)</label>
      {info.n > 0 && <button className="link small" onClick={resetCalibration}>Réinitialiser la calibration</button>}
    </>
  );
}

const AUTH_ERRORS: Record<string, string> = {
  'Invalid login credentials': 'Email ou mot de passe incorrect.',
  'Email not confirmed': 'Confirme d\'abord ton email (regarde dans ta boîte mail).',
  'User already registered': 'Un compte existe déjà avec cet email.',
};
const authMsg = (e: unknown) => { const m = (e as { message?: string })?.message || ''; return AUTH_ERRORS[m] || m || 'Erreur, réessaie.'; };

function Account() {
  const user = Sync.getUser();
  if (!Sync.enabled) {
    return <><h2 className="sh">Compte</h2><div className="card"><p className="muted small" style={{ margin: 0 }}>Mode local : tes séances sont enregistrées sur ce téléphone uniquement. Pense à les exporter de temps en temps (Sauvegarde, plus bas).</p></div></>;
  }
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const kind = form.dataset.form;
    const email = (form.elements.namedItem('email') as HTMLInputElement | null)?.value.trim() || '';
    const password = (form.elements.namedItem('password') as HTMLInputElement | null)?.value || '';
    if (!navigator.onLine) { toast('Pas de connexion internet'); return; }
    ui.authBusy = true; refresh();
    try {
      if (kind === 'login') { await Sync.signIn(email, password); toast('Connecté'); }
      else if (kind === 'signup') {
        const needConfirm = await Sync.signUp(email, password);
        if (needConfirm) { ui.authMode = 'login'; toast('Clique sur le lien reçu par email, puis connecte-toi.'); } else toast('Compte créé');
      } else if (kind === 'reset') { await Sync.resetPassword(email); ui.authMode = 'login'; toast('Email envoyé'); }
      else if (kind === 'newpass') { await Sync.updatePassword(password); ui.recovery = false; toast('Mot de passe modifié'); }
    } catch (e) { toast(authMsg(e)); }
    ui.authBusy = false;
    refresh();
  };
  if (ui.recovery && user) {
    return (
      <><h2 className="sh">Nouveau mot de passe</h2>
        <form className="card auth" data-form="newpass" onSubmit={submit}>
          <label className="field"><span>Nouveau mot de passe</span><input type="password" name="password" autoComplete="new-password" minLength={6} required /></label>
          <button className="btn primary big" disabled={ui.authBusy}>Enregistrer</button></form></>
    );
  }
  if (user) {
    const ls = Sync.getLastSync();
    const last = ls ? new Date(ls).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'jamais';
    const err = Sync.getLastError();
    return (
      <><h2 className="sh">Compte</h2><div className="card">
        <div><b>{user.email}</b></div>
        <div className="small" data-sync-status style={{ marginTop: 4 }}>{Sync.statusLabel()}</div>
        <div className="muted small">Dernière synchro : {last}</div>
        {err && <div className="small" style={{ color: 'var(--bad)', marginTop: 4 }}>{err}</div>}
        <div className="row gap" style={{ marginTop: 10 }}>
          <button className="btn sm" onClick={() => Sync.syncNow().then(() => { refresh(); const e = Sync.getLastError(); toast(e ? `${e}` : 'Synchronisé'); })}>Synchroniser</button>
          <button className="btn sm ghost danger" data-a="logout" onClick={() => {
            const n = Sync.pendingCount();
            const msg = n ? `${n} changement(s) pas encore envoyé(s) seront perdus. Se déconnecter quand même ?`
              : 'Se déconnecter ? Tes données restent dans la base et seront retirées de cet appareil.';
            if (confirm(msg)) Sync.signOut().then(() => toast('Déconnecté'));
          }}>Se déconnecter</button></div></div></>
    );
  }
  const signup = ui.authMode === 'signup';
  const reset = ui.authMode === 'reset';
  return (
    <><h2 className="sh">Compte</h2>
      <form className="card auth" data-form={ui.authMode} onSubmit={submit} key={ui.authMode}>
        <p className="muted small" style={{ marginTop: 0 }}>{reset ? 'On t\'envoie un lien par email pour choisir un nouveau mot de passe.'
          : 'Connecte-toi pour sauvegarder tes séances dans la base de données et les retrouver sur tous tes appareils.'}</p>
        <label className="field"><span>Email</span><input type="email" name="email" autoComplete="email" inputMode="email" required /></label>
        {!reset && <label className="field" style={{ marginTop: 8 }}><span>Mot de passe{signup ? ' (6 caractères min.)' : ''}</span>
          <input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={6} required /></label>}
        <button className="btn primary big" disabled={ui.authBusy}>{ui.authBusy ? '…' : reset ? 'Envoyer le lien' : signup ? 'Créer mon compte' : 'Se connecter'}</button>
        <div className="row between" style={{ marginTop: 6 }}>
          <button type="button" className="link" data-a="auth-mode" data-m={signup ? 'login' : 'signup'} onClick={() => { ui.authMode = signup ? 'login' : 'signup'; refresh(); }}>{signup ? 'J\'ai déjà un compte' : 'Créer un compte'}</button>
          {reset
            ? <button type="button" className="link" onClick={() => { ui.authMode = 'login'; refresh(); }}>Retour</button>
            : <button type="button" className="link" onClick={() => { ui.authMode = 'reset'; refresh(); }}>Mot de passe oublié ?</button>}
        </div>
      </form></>
  );
}

const dateShort = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Montre Garmin : association par un jeton à coller dans l'app montre. */
function Watch() {
  const [link, setLink] = useState<Sync.WatchLink | null | undefined>(undefined);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(false);
  useEffect(() => {
    let alive = true;
    Sync.watchLink().then((l) => { if (alive) setLink(l); }).catch(() => { if (alive) setOff(true); });
    return () => { alive = false; };
  }, []);
  if (off || link === undefined) return null; // pas de réseau, ou serveur pas encore prêt
  const act = async (fn: () => Promise<void>) => {
    if (!navigator.onLine) { toast('Pas de connexion internet'); return; }
    setBusy(true);
    try { await fn(); } catch (e) { toast((e as { message?: string })?.message || 'Erreur, réessaie.'); }
    setBusy(false);
  };
  const pair = () => act(async () => {
    if (link && !confirm('Créer un nouveau code ? L\'ancien ne marchera plus sur la montre.')) return;
    const t = await Sync.pairWatch();
    setToken(t);
    setLink(await Sync.watchLink());
  });
  const unpair = () => act(async () => {
    if (!confirm('Dissocier la montre ? Elle ne recevra plus tes séances.')) return;
    await Sync.unpairWatch();
    setToken(''); setLink(null);
    toast('Montre dissociée');
  });
  const copy = () => navigator.clipboard?.writeText(token).then(() => toast('Code copié'), () => toast('Sélectionne le code pour le copier'));
  return (
    <><h2 className="sh">Montre</h2><div className="card" data-watch>
      {!link && !token && <p className="muted small" style={{ marginTop: 0 }}>Fais ta séance depuis ta montre Garmin : elle affiche les charges et les reps prévues, tu valides tes séries, et tout revient ici.</p>}
      {link && !token && <div className="small">Montre associée le {dateShort(link.created)}<div className="muted">{link.lastUsed ? `Dernière connexion : ${dateShort(link.lastUsed)}` : 'Pas encore connectée'}</div></div>}
      {token && <>
        <p className="small" style={{ marginTop: 0 }}><b>Ton code montre</b>, affiché une seule fois :</p>
        <code className="watch-token" data-watch-token onClick={(e) => { const r = document.createRange(); r.selectNodeContents(e.currentTarget); const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(r); }}>{token}</code>
        <button className="btn sm" style={{ marginTop: 8 }} onClick={copy}>Copier le code</button>
        <p className="muted small">Sur ton téléphone, dans l'app Garmin Connect : ta montre › Activités et applications › Muscu › Paramètres, colle ce code dans « Jeton ». Garde-le pour toi : il donne accès à tes séances.</p>
      </>}
      <div className="row gap" style={{ marginTop: 10 }}>
        <button className={`btn sm${link ? '' : ' primary'}`} data-a="watch-pair" disabled={busy} onClick={pair}>{link ? 'Nouveau code' : 'Associer ma montre'}</button>
        {link && <button className="btn sm ghost danger" data-a="watch-unpair" disabled={busy} onClick={unpair}>Dissocier</button>}
      </div>
    </div></>
  );
}

const VOLUME_HELP = {
  efficient: 'Meilleur rapport gains / temps / fatigue : chaque série compte beaucoup, idéal si tu as peu de temps ou récupères mal.',
  optimal: 'Plus de croissance au total : les gains continuent d\'augmenter jusqu\'à ~20 séries, de moins en moins vite.',
  high: 'Pour pratiquants avancés qui récupèrent bien. Surveille la fatigue (l\'app proposera des décharges).',
};
const FAIL_SHORT = { off: 'jamais', isolation: 'isolation seulement', all: 'tous les exercices' };

export function More() {
  const st = state.settings;
  const calcW = num(ui.calcWeight, 0);
  const dl = st.deload;
  const user = Sync.getUser();
  const vt = VOLUME_TARGETS[st.volumeTarget || 'optimal'];
  const trainSub = science()
    ? [st.goal === 'strength' ? 'Force' : 'Muscle', `${st.daysPerWeek} séances/sem.`, `volume ${vt.label.toLowerCase()}`, st.bodyWeight ? `${fmt(st.bodyWeight)} kg` : ''].filter(Boolean).join(' · ')
    : `${st.daysPerWeek} séances/sem.${st.bodyWeight ? ` · ${fmt(st.bodyWeight)} kg` : ''}`;
  return (
    <>
      <h1>Profil</h1>
      <Account />
      {user && <Watch />}
      <h2 className="sh">Réglages</h2>
      <Section id="train" icon="sliders" title="Mon entraînement" sub={trainSub}>
        {science() && <>
          <div className="lbl">Objectif</div>
          <Chips value={st.goal} onPick={(v) => setOpt('goal', v)} options={[['hypertrophy', 'Muscle (hypertrophie)'], ['strength', 'Force']]} />
        </>}
        <div className="ex-grid" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 12 }}>
          <NumSetting k="daysPerWeek" label="Séances / semaine" />
          <NumSetting k="bodyWeight" label="Poids de corps (kg)" />
          {!science() && <NumSetting k="rest" label="Repos par défaut (s)" />}
          {!science() && <NumSetting k="deloadAfter" label="Deload après N échecs" />}
          {!science() && <NumSetting k="deloadPct" label="Deload (%)" />}
        </div>
        <p className="muted small">Le poids de corps sert aux exercices lestés (tractions, dips, pompes).</p>
        {science() && <>
          <div className="lbl" style={{ marginTop: 12 }}>Volume visé (séries dures / muscle / semaine)</div>
          <Chips value={st.volumeTarget || 'optimal'} onPick={(v) => setOpt('volumeTarget', v)}
            options={(Object.entries(VOLUME_TARGETS) as [Settings['volumeTarget'], { label: string; range: string }][]).map(([k, v]) => [k, `${v.label} · ${v.range}`])} />
          <p className="muted small" style={{ marginBottom: 0 }}>{VOLUME_HELP[st.volumeTarget || 'optimal']}</p>
        </>}
      </Section>
      <Section id="effort" icon="flame" title="Effort, échec & décharge"
        sub={science() ? `Échec : ${FAIL_SHORT[st.failureMode || 'off']}${dl && dl.left > 0 ? ' · décharge en cours' : ''}` : `RIR ${st.logRir ? 'noté' : 'non noté'}`}>
        {science() && <FailureSettings />}
        <label className="row check-row"><input type="checkbox" checked={st.logRir} onChange={(e) => setOpt('logRir', e.target.checked)} /> Noter le RIR à chaque série{science() ? ' (recommandé)' : ''}</label>
        {science() && <div style={{ marginTop: 12 }}>{dl && dl.left > 0
          ? <><span className="small">Décharge en cours ({dl.left} séance{dl.left > 1 ? 's' : ''})</span> <button className="link small" onClick={stopDeload}>Arrêter</button></>
          : <><button className="btn sm" onClick={startDeload}>Lancer une décharge maintenant</button>
            <p className="muted small" style={{ marginBottom: 0 }}>L'app te la propose d'elle-même quand la fatigue s'accumule ; ce bouton sert si tu te sens à plat.</p></>}</div>}
      </Section>
      <Section id="engine" icon="gear" title="Moteur de calcul" sub={science() ? 'Scientifique (recommandé)' : 'Classique'}>
        <Chips value={st.engine} onPick={(v) => setOpt('engine', v)} options={[['science', 'Scientifique'], ['classic', 'Classique']]} />
        <p className="muted small" style={{ marginBottom: 0 }}>{science()
          ? 'Charges calculées à partir de ton RIR et de ton 1RM estimé, ajustement pendant la séance, analyse du volume par muscle, détection de la fatigue et des plateaux.'
          : 'Double progression simple : +1 rep par séance, puis + incrément fixe, deload après plusieurs échecs.'}
          {' '}<button className="link small" data-v="science" onClick={() => go('science')}>Comment ça marche ?</button></p>
      </Section>
      <Section id="gear" icon="dumbbell" title="Matériel & minuteur" sub={`Barre ${fmt(st.barWeight)} kg · ${st.plates.length} disques · son ${st.sound ? 'activé' : 'coupé'}`}>
        <div className="ex-grid" style={{ gridTemplateColumns: '1fr 1fr', margin: 0 }}><NumSetting k="barWeight" label="Barre (kg)" /></div>
        <label className="field" style={{ marginTop: 8 }}><span>Disques disponibles (kg, séparés par des espaces)</span>
          <Field style={{ textAlign: 'left' }} value={st.plates.map(fmt).join(' ')}
            onValue={(raw) => { st.plates = raw.split(/[\s;]+/).map((x) => num(x, 0)).filter((x) => x > 0); programChanged(); }} /></label>
        <label className="row check-row"><input type="checkbox" checked={st.sound} onChange={(e) => setOpt('sound', e.target.checked)} /> Son à la fin du repos</label>
        <div className="lbl" style={{ marginTop: 14 }}>Calculateur de disques</div>
        <label className="field"><span>Charge totale (kg)</span>
          <input id="calc" inputMode="decimal" placeholder="ex : 82,5" value={ui.calcWeight} onChange={(e) => { ui.calcWeight = e.target.value; refresh(); }} /></label>
        <p id="calc-out" style={{ margin: '10px 0 0', fontWeight: 600 }}>{calcW ? platesLabel(calcW) : <span className="muted">Barre de {fmt(st.barWeight)} kg</span>}</p>
      </Section>
      <Section id="backup" icon="save" title="Sauvegarde" sub={user ? 'En ligne · export possible' : 'Sur cet appareil uniquement'}>
        <p className="muted small" style={{ marginTop: 0 }}>{user
          ? 'Tes données sont sauvegardées dans la base en ligne. Tu peux aussi exporter un fichier JSON (copie de sécurité, ou pour les analyser ailleurs).'
          : 'Sans compte, tes données restent uniquement sur cet appareil (dans le navigateur). Exporte régulièrement un fichier de sauvegarde.'}</p>
        <div className="row gap">
          <button className="btn sm" onClick={exportData}>Exporter</button>
          <label className="btn sm" style={{ display: 'inline-block' }}>Importer<input type="file" accept="application/json,.json" hidden onChange={(e) => importData(e.target.files?.[0])} /></label>
          {!user && <button className="btn sm ghost danger" onClick={resetAll}>Tout effacer</button>}
        </div>
      </Section>
      <h2 className="sh">Aide</h2>
      <div className="menu">
        <button className="menu-row" data-a="tour-open" onClick={openTour}>
          <span className="grow"><b>Découvrir l'app</b><span className="muted small">L'essentiel en 3 écrans</span></span><Icon name="chevron" size="sm" className="muted" /></button>
        <button className="menu-row" data-v="science" onClick={() => go('science')}>
          <span className="grow"><b>Comment ça marche</b><span className="muted small">Les calculs et les études derrière</span></span><Icon name="chevron" size="sm" className="muted" /></button>
      </div>
      <Section id="glossary" icon="book" title="Lexique" sub="RIR, série dure, 1RM estimé, décharge…"><Glossary /></Section>
      <p className="muted small" style={{ textAlign: 'center' }}>Astuce : ajoute l'app à ton écran d'accueil (Partager → « Sur l'écran d'accueil ») pour l'utiliser comme une vraie app, même hors-ligne.</p>
    </>
  );
}
