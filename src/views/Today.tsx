/* Écran d'accueil : prochaine séance, cartes du coach, durée estimée. */
import { fitToTime } from '../engine/science';
import { isNum } from '../engine/util';
import type { Day, Exercise, Target } from '../engine/types';
import {
  KIND_LABEL, coachSeen, computeTarget, dayMinutes, deloadStatus, durationFactor, groupLabels, nextDay, restFallback,
  snoozeDeload, startDeload, startSession, stopDeload, undoCoach,
} from '../state/logic';
import { go, refresh, science, state, toast, ui } from '../state/store';
import { DAY, dateLabel, daysAgo, refShort, refsLine, repsLabel, startOfWeek, weightLabel } from '../state/format';
import * as Sync from '../sync/sync';
import { Why } from '../ui/common';
import { Session } from './Session';

export function TargetRow({ ex, t, label, k }: { ex: Exercise; t: Target; label?: string; k: string }) {
  const open = ui.why.has(k);
  const toggle = () => { open ? ui.why.delete(k) : ui.why.add(k); refresh(); };
  return (
    <li className="tap" onClick={toggle} data-k={k}>
      <span>{label && <span className="lbl-badge">{label}</span>}{ex.name}</span>
      <span className="tgt">{weightLabel(t.weight, ex)} · {repsLabel(t.reps)}
        {science() && isNum(t.rir) && <> <span className="muted small">@{t.rir} RIR</span></>}</span>
      <span className="row" style={{ gap: 6 }}>
        <span className={`badge ${t.kind}`}>{KIND_LABEL[t.kind]}</span>
        {t.plateau ? <span className="badge retry">Plateau</span> : null}
        <span className="muted small">{open ? '▲' : 'Pourquoi ?'}</span>
      </span>
      {open && <div className="full" onClick={(e) => e.stopPropagation()}><div className="small">{t.msg}</div><Why t={t} /></div>}
    </li>
  );
}

function CoachCard() {
  const log = (state.settings.coachLog || []).filter((x) => !x.seen);
  if (!log.length) return null;
  return (
    <div className="card coach" style={{ marginTop: 10 }}><b>🤖 J'ai ajusté ton programme</b>
      {log.map((x) => (
        <div className="coach-item" key={x.id}>
          <div className="small"><b>{x.text}</b> <span className="muted">({x.day || ''})</span></div>
          <div className="muted small">{x.why}{x.refs && x.refs.length ? ` 📚 ${refsLine(x.refs)}` : ''}</div>
          {x.prev && <button className="link small" data-a="coach-undo" onClick={() => {
            if (undoCoach(x.id)) { toast('Changement annulé'); refresh(); } else toast('Impossible d\'annuler (exercice déjà modifié)');
          }}>Annuler ce changement</button>}
        </div>
      ))}
      <button className="btn sm" style={{ marginTop: 6 }} onClick={coachSeen}>OK, compris</button>
    </div>
  );
}

function TimeBox({ day }: { day: Day }) {
  const est = dayMinutes(day);
  const factor = durationFactor(day);
  const fit = ui.budget ? fitToTime(day.exercises, ui.budget, restFallback(), factor) : null;
  const opts = [30, 45, 60, 75].filter((m) => m < est);
  return (
    <div className="timebox">
      <div className="small">⏱ Durée estimée : <b>~{est} min</b>{factor !== 1 && <> <span className="muted">(calibrée sur tes séances)</span></>}</div>
      {opts.length > 0 && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}><span className="muted small">Pressé ?</span>
          {opts.map((m) => <button key={m} className={`chip sm ${ui.budget === m ? 'on' : ''}`} data-a="budget" data-v={m}
            onClick={() => { ui.budget = ui.budget === m ? null : m; refresh(); }}>{m} min</button>)}
        </div>
      )}
      {fit && <div className="muted small" style={{ marginTop: 6 }}>{fit.removed
        ? `On garde l'intensité et les polyarticulaires, et on retire ${fit.removed} série${fit.removed > 1 ? 's' : ''} (isolation d'abord) → ~${fit.minutes} min. Réduire le volume en gardant la charge préserve les acquis à court terme. 📚 ${refShort('bickel2011')}`
        : 'Ça tient déjà dans ce temps.'}</div>}
    </div>
  );
}

export function Today() {
  if (state.active) return <Session />;
  const nd = nextDay();
  if (!nd) {
    return <div className="empty">Aucune séance dans ton programme.<br /><br /><button className="btn primary" onClick={() => go('program')}>Créer mon programme</button></div>;
  }
  const weekCount = state.sessions.filter((s) => s.date >= startOfWeek(Date.now())).length;
  const last = state.sessions[state.sessions.length - 1];
  const others = state.program.days.filter((d) => d.id !== nd.id);
  const labels = groupLabels(nd.exercises);
  const dl = state.settings.deload;
  const advice = deloadStatus();
  const user = Sync.getUser();
  const gap = last ? Math.floor((Date.now() - last.date) / DAY) : 0;
  let nudge = false;
  try { nudge = Sync.enabled && !user && !localStorage.getItem('muscu.nudge'); } catch { /* ignore */ }
  return (
    <>
      <div className="row between"><span className="muted small">{dateLabel(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <span className="muted small">{weekCount} séance{weekCount > 1 ? 's' : ''} cette semaine</span></div>
      {user && <div className="muted small" data-sync-status>{Sync.statusLabel()}</div>}
      {nudge && (
        <div className="card nudge" style={{ marginTop: 10 }}>
          <b>☁️ Sauvegarde tes séances en ligne</b>
          <p className="muted small" style={{ margin: '4px 0 8px' }}>Crée un compte pour ne jamais perdre ton historique et le retrouver sur tous tes appareils.</p>
          <div className="row gap"><button className="btn sm primary" onClick={() => go('more')}>Créer un compte</button>
            <button className="link" onClick={() => { try { localStorage.setItem('muscu.nudge', '1'); } catch { /* ignore */ } refresh(); }}>Plus tard</button></div>
        </div>
      )}
      {dl && dl.left > 0 && (
        <div className="card alert deload" style={{ marginTop: 10 }}><b>🧘 Décharge en cours</b>
          <p className="small" style={{ margin: '4px 0' }}>Encore {dl.left} séance{dl.left > 1 ? 's' : ''} allégée{dl.left > 1 ? 's' : ''} : moitié des séries, −10 % de charge.</p>
          <button className="link small" onClick={stopDeload}>Arrêter la décharge</button></div>
      )}
      <CoachCard />
      {gap >= 14 && (
        <div className="card alert" style={{ marginTop: 10, borderColor: 'var(--accent)' }}><b>👋 Bon retour !</b>
          <p className="small" style={{ margin: '4px 0 0' }}>{gap} jours depuis ta dernière séance. J'ai allégé les charges pour reprendre en douceur ; elles remonteront vite selon ton RIR.</p>
          <div className="muted small">📚 {refShort('bosquet2013')}</div></div>
      )}
      {advice && (
        <div className="card alert retry" style={{ marginTop: 10 }}><b>🧪 Décharge conseillée</b>
          <p className="small" style={{ margin: '4px 0' }}>{advice.reason} Une semaine allégée (moitié des séries, −10 % de charge) permet de récupérer puis de repartir plus fort.</p>
          <div className="muted small">📚 {refsLine(advice.refs)}</div>
          <div className="row gap" style={{ marginTop: 8 }}><button className="btn sm primary" onClick={startDeload}>Lancer la décharge</button>
            <button className="link" onClick={snoozeDeload}>Plus tard</button></div></div>
      )}
      <section className="card" style={{ marginTop: 10 }}>
        <div className="muted small">Prochaine séance{science() ? ' · 🧪 recommandations science-based' : ''}</div>
        <h1>{nd.name}</h1>
        <ul className="preview">
          {nd.exercises.length
            ? nd.exercises.map((ex, i) => <TargetRow key={ex.id} ex={ex} t={computeTarget(ex)} label={labels[i]} k={`p-${ex.id}`} />)
            : <li className="muted">Aucun exercice</li>}
        </ul>
        <TimeBox day={nd} />
        <button className="btn primary big" data-a="start" onClick={() => startSession(nd.id, ui.budget)}>Démarrer la séance{ui.budget ? ` (${ui.budget} min)` : ''}</button>
      </section>
      {others.length > 0 && <>
        <h3>Ou faire une autre séance</h3>
        <div className="chips">{others.map((d) => <button key={d.id} className="chip" onClick={() => startSession(d.id, ui.budget)}>{d.name}</button>)}</div>
      </>}
      {last && <>
        <h3>Dernière séance</h3>
        <button className="list-btn" onClick={() => { ui.summaryId = last.id; go('summary'); }}><span>{last.dayName}</span><span className="muted">{dateLabel(last.date)}{daysAgo(last.date)}</span></button>
      </>}
    </>
  );
}
