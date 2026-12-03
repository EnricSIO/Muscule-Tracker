/* Accueil : prochaine séance, indicateurs, messages du coach, durée estimée. */
import { useState } from 'react';
import { fitToTime } from '../engine/science';
import { isNum } from '../engine/util';
import type { Day, Exercise, Target } from '../engine/types';
import {
  KIND_LABEL, coachSeen, computeTarget, cyclePos, planFor, dayMinutes, deloadStatus, durationFactor, entryBest, exHistory, groupLabels, nextDay, restFallback,
  snoozeDeload, startDeload, startSession, stopDeload, undoCoach,
} from '../state/logic';
import { go, refresh, science, state, toast, ui } from '../state/store';
import { DAY, WEEK, dateLabel, daysAgo, fmt, r1, refShort, refsLine, repsLabel, startOfWeek, weightLabel } from '../state/format';
import * as Sync from '../sync/sync';
import { Why } from '../ui/common';
import { Icon, Spark } from '../ui/Icon';
import { openTour } from '../ui/Tour';
import { CycleStrip } from '../ui/Cycle';
import { PHASES } from '../engine/cycle';
import { Session } from './Session';

/** Valeurs de 1RM estimé des dernières séances d'un exercice (pour la mini-courbe). */
function sparkValues(ex: Exercise): number[] {
  return exHistory(ex, { includeDeload: false }).slice(0, 8).map((h) => entryBest(h.entry)).filter((v) => v > 0).reverse();
}

/** Ligne d'exercice : nom, mini-courbe, objectif, badge ; un toucher affiche le « pourquoi ». */
export function ExRow({ ex, t, label, k, phase }: { ex: Exercise; t: Target; label?: string; k: string; phase?: string }) {
  const open = ui.why.has(k);
  const toggle = () => { open ? ui.why.delete(k) : ui.why.add(k); refresh(); };
  // Lesté : « +15 kg » (le poids du corps est sous-entendu) ; sinon « 80 kg » ; poids du corps seul : « PDC »
  const [w, unit] = ex.bw ? (t.weight > 0 ? [`+${fmt(t.weight)}`, 'kg'] : ['PDC', ''])
    : t.weight > 0 ? [fmt(t.weight), 'kg'] : [weightLabel(t.weight, ex), ''];
  return (
    <>
      <button className="exrow" onClick={toggle} aria-expanded={open} data-k={k}>
        <div className="name">{label && label.length > 1 && <span className="lbl-badge">{label}</span>}{ex.name}</div>
        <Spark values={sparkValues(ex)} />
        <div className="val"><b>{w}{unit && <span style={{ fontSize: 15 }}> {unit}</span>}</b>
          <span>{phase && <em className="ph-tag">{phase} · </em>}{repsLabel(t.reps)}{science() && isNum(t.rir) ? ` · ${t.rir} RIR` : ''}</span></div>
        <span className={`badge ${t.kind}`}>{t.kind === 'up' && <Icon name="up" size="xs" />}{t.kind === 'down' && <Icon name="down" size="xs" />}{KIND_LABEL[t.kind].replace(/^[↑↓↻] ?/u, '')}</span>
      </button>
      {open && <div className="exrow-why"><div className="small">{t.msg}</div><Why t={t} />{t.plateau ? <div className="small" style={{ color: 'var(--warn)', marginTop: 6 }}>Plateau depuis {t.plateau} semaines</div> : null}</div>}
    </>
  );
}

function CoachNotice() {
  const [open, setOpen] = useState(false);
  const log = (state.settings.coachLog || []).filter((x) => !x.seen);
  if (!log.length) return null;
  return (
    <div className="card coach" style={{ marginTop: 10, padding: 14 }}>
      <button className="coach-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="spark" size="sm" /><span className="grow small"><b>J'ai ajusté ton programme</b> · {log.length} changement{log.length > 1 ? 's' : ''}</span>
        <Icon name="chevron" size="sm" className={`muted ex-chev ${open ? 'open' : ''}`} />
      </button>
      {open && log.map((x) => (
        <div key={x.id} style={{ borderTop: '1px solid var(--line)', marginTop: 10, paddingTop: 10 }}>
          <div className="small"><b>{x.text}</b> <span className="muted">({x.day || ''})</span></div>
          <div className="muted small">{x.why}{x.refs && x.refs.length ? ` · ${refsLine(x.refs)}` : ''}</div>
          {x.prev && <button className="link small" data-a="coach-undo" onClick={() => {
            if (undoCoach(x.id)) { toast('Changement annulé'); refresh(); } else toast('Impossible d\'annuler (exercice déjà modifié)');
          }}>Annuler ce changement</button>}
        </div>
      ))}
      {open && <button className="btn sm" style={{ marginTop: 8 }} onClick={coachSeen}>OK, compris</button>}
    </div>
  );
}

function TimeLine({ day }: { day: Day }) {
  const est = dayMinutes(day);
  const factor = durationFactor(day);
  const fit = ui.budget ? fitToTime(day.exercises, ui.budget, restFallback(), factor) : null;
  const opts = [30, 45, 60, 75].filter((m) => m < est);
  return (
    <>
      {opts.length > 0 && (
        <div className="timebox"><Icon name="clock" size="sm" /><span>Pressé ?</span>
          {opts.map((m) => <button key={m} className={`chip sm ${ui.budget === m ? 'on' : ''}`} aria-pressed={ui.budget === m} data-a="budget" data-v={m}
            onClick={() => { ui.budget = ui.budget === m ? null : m; refresh(); }}>{m} min</button>)}
        </div>
      )}
      {fit && <div className="muted small" style={{ marginTop: 8 }}>{fit.removed
        ? `On garde les charges et les polyarticulaires, et on retire ${fit.removed} série${fit.removed > 1 ? 's' : ''} (isolation d'abord) → ~${fit.minutes} min. ${refShort('bickel2011')}`
        : 'Ça tient déjà dans ce temps.'}</div>}
    </>
  );
}

/** Variation moyenne du 1RM estimé sur 4 semaines (exercices du programme). */
function strengthTrend(): number | null {
  const now = Date.now();
  const pcts: number[] = [];
  for (const d of state.program.days) for (const ex of d.exercises) {
    const h = exHistory(ex, { includeDeload: false });
    const best = (a: number, b: number) => Math.max(0, ...h.filter((x) => x.session.date >= a && x.session.date < b).map((x) => entryBest(x.entry)));
    const cur = best(now - 4 * WEEK, now + 1);
    const prev = best(now - 8 * WEEK, now - 4 * WEEK);
    if (cur > 0 && prev > 0) pcts.push((cur / prev - 1) * 100);
  }
  return pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null;
}

export function Today() {
  if (state.active) return <Session />;
  const nd = nextDay();
  if (!nd) {
    return <div className="empty">Aucune séance dans ton programme.<br /><br /><button className="btn primary" onClick={() => go('program')}>Créer mon programme</button></div>;
  }
  const ss = state.sessions;
  const weekCount = ss.filter((s) => s.date >= startOfWeek(Date.now())).length;
  const last = ss[ss.length - 1];
  const others = state.program.days.filter((d) => d.id !== nd.id);
  const labels = groupLabels(nd.exercises);
  const dl = state.settings.deload;
  const advice = deloadStatus();
  const user = Sync.getUser();
  const gap = last ? Math.floor((Date.now() - last.date) / DAY) : 0;
  const weeks = new Set(ss.map((s) => startOfWeek(s.date)));
  let streak = 0; let w = startOfWeek(Date.now());
  if (!weeks.has(w)) w -= WEEK;
  while (weeks.has(w)) { streak++; w = startOfWeek(w - 3 * DAY); }
  const trend = strengthTrend();
  const dup = cyclePos()?.def.phase === 'dup';
  const prs = ss.filter((s) => s.date >= Date.now() - 30 * DAY).reduce((n, s) => n + (s.prs || []).length, 0);
  let nudge = false;
  try { nudge = Sync.enabled && !user && !localStorage.getItem('muscu.nudge'); } catch { /* ignore */ }
  return (
    <>
      <div className="topline">
        <span>{dateLabel(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>{user ? <span data-sync-status>{Sync.statusLabel()}</span> : streak ? `${streak} sem. d'affilée` : ''}
          <button className="help-btn" aria-label="Découvrir l'app" data-a="tour-open" onClick={openTour}><Icon name="help" size="sm" /></button></span>
      </div>
      <div className="hero">
        <h1><span className="sr-only">Prochaine séance : </span>{nd.name}</h1>
        <div className="meta">{nd.exercises.length} exercice{nd.exercises.length > 1 ? 's' : ''} · ~{dayMinutes(nd)} min{science() ? '' : ' · mode classique'}</div>
      </div>
      <CycleStrip />
      {ss.length > 0 && (
        <div className="kpis">
          <div className="kpi"><div className="v">{weekCount}<span className="muted" style={{ fontSize: 16 }}>/{state.settings.daysPerWeek}</span></div><div className="k">séances cette sem.</div></div>
          <div className="kpi"><div className="v">{trend === null ? '—' : `${trend >= 0 ? '+' : ''}${r1(trend)} %`}</div><div className="k">force sur 4 sem.</div></div>
          <div className="kpi"><div className="v">{prs}</div><div className="k">records ce mois</div></div>
        </div>
      )}
      {nudge && (
        <div className="notice"><Icon name="cloud" size="sm" /><span className="grow">Crée un compte pour sauvegarder tes séances en ligne.</span>
          <button className="link small" onClick={() => go('more')}>Créer</button>
          <button className="icon-btn" aria-label="Plus tard" onClick={() => { try { localStorage.setItem('muscu.nudge', '1'); } catch { /* ignore */ } refresh(); }}><Icon name="close" size="xs" /></button></div>
      )}
      {dl && dl.left > 0 && (
        <div className="notice bad"><Icon name="pause" size="sm" /><span className="grow"><b>Décharge en cours</b> · encore {dl.left} séance{dl.left > 1 ? 's' : ''} allégée{dl.left > 1 ? 's' : ''}</span>
          <button className="link small" onClick={stopDeload}>Arrêter</button></div>
      )}
      <CoachNotice />
      {gap >= 14 && (
        <div className="notice"><Icon name="info" size="sm" /><span className="grow"><b>Bon retour !</b> {gap} jours sans séance : charges allégées pour reprendre en douceur. <span className="muted">{refShort('bosquet2013')}</span></span></div>
      )}
      {advice && (
        <div className="notice warn" style={{ flexWrap: 'wrap' }}><Icon name="pause" size="sm" />
          <span className="grow"><b>Décharge conseillée.</b> {advice.reason} <span className="muted">{refsLine(advice.refs)}</span></span>
          <div className="row" style={{ width: '100%', gap: 12 }}><button className="btn sm primary" onClick={startDeload}>Lancer la décharge</button>
            <button className="link small" onClick={snoozeDeload}>Plus tard</button></div></div>
      )}
      <div className="exlist">
        {nd.exercises.length
          ? nd.exercises.map((ex, i) => {
            const plan = planFor(ex);
            // En ondulatoire, chaque exercice a sa propre intensité du jour
            const phase = plan && dup && !plan.deload ? PHASES[plan.key].label : undefined;
            return <ExRow key={ex.id} ex={ex} t={computeTarget(ex, plan)} label={labels[i]} k={`p-${ex.id}`} phase={phase} />;
          })
          : <div className="muted">Aucun exercice</div>}
      </div>
      <TimeLine day={nd} />
      <button className="btn primary big" data-a="start" onClick={() => startSession(nd.id, ui.budget)}>Commencer la séance{ui.budget ? ` · ${ui.budget} min` : ''}</button>
      {(others.length > 0 || last) && (
        <div className="others">
          {others.length > 0 && <>
            <h2 className="sh">Autre séance</h2>
            <div className="chips">{others.map((d) => <button key={d.id} className="chip" onClick={() => startSession(d.id, ui.budget)}>{d.name}</button>)}</div>
          </>}
          {last && <>
            <h2 className="sh">Dernière séance</h2>
            <button className="list-btn" onClick={() => { ui.summaryId = last.id; go('summary'); }}>
              <span><b>{last.dayName}</b><br /><span className="muted small">{dateLabel(last.date)}{daysAgo(last.date)}</span></span>
              <span className="num" style={{ fontSize: 18 }}>{fmt(Math.round(last.entries.reduce((a, e) => a + e.sets.length, 0)))} séries</span>
            </button>
          </>}
        </div>
      )}
    </>
  );
}

/** Compat : ancienne ligne d'objectif (résumé de séance). */
export const TargetRow = ExRow;
