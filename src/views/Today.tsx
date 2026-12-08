/* Accueil : prochaine séance, indicateurs, messages du coach, durée estimée. */
import { useState } from 'react';
import { fitToTime, volumeByMuscle } from '../engine/science';
import { isNum } from '../engine/util';
import type { Day, Exercise, Target } from '../engine/types';
import {
  KIND_LABEL, coachSeen, computeTarget, cyclePos, planFor, dayMinutes, deloadStatus, durationFactor, entryBest, exHistory, groupLabels, nextDay, restFallback,
  snoozeDeload, startDeload, startSession, stopDeload, undoCoach, findEx, newEmptyProgram, editExerciseSettings,
} from '../state/logic';
import { go, refresh, science, state, toast, ui } from '../state/store';
import { DAY, WEEK, dateLabel, daysAgo, fmt, r1, refShort, refsLine, repsLabel, startOfWeek, weightLabel } from '../state/format';
import * as Sync from '../sync/sync';
import { MuscleBars, Why, useWide } from '../ui/common';
import { Icon } from '../ui/Icon';
import { openTour } from '../ui/Tour';
import { CycleStrip } from '../ui/Cycle';
import { PHASES } from '../engine/cycle';
import { Session } from './Session';

/** La décision du coach, écrite à la main à côté de l'exercice : un verbe ou un écart, dans sa couleur. */
export function verdict(ex: Exercise, t: Target): { cls: string; text: string } | null {
  const last = exHistory(ex)[0];
  const lastW = last ? Math.max(0, ...last.entry.sets.map((s) => s.weight || 0)) : 0;
  const d = lastW && t.weight ? Math.round((t.weight - lastW) * 100) / 100 : 0;
  const nReps = /\+(\d+) rep/.exec(t.msg)?.[1];
  switch (t.kind) {
    case 'up': return { cls: 'v-up', text: d > 0 ? `↑ +${fmt(d)} kg` : '↑ charge en hausse' };
    case 'reps': return { cls: 'v-up', text: nReps ? `+${nReps} rep${+nReps > 1 ? 's' : ''} par série` : '+ reps' };
    case 'max': return { cls: 'v-up', text: 'haut de fourchette atteint' };
    case 'retry': return { cls: 'v-hold', text: 'même charge, on consolide' };
    case 'reset': return { cls: 'v-note', text: 'nouvelle fourchette' };
    case 'start': return { cls: 'v-note', text: 'première fois' };
    case 'down': return { cls: 'v-down', text: d < 0 ? `↓ ${fmt(d).replace('-', '−')} kg` : '↓ on allège' };
    case 'deload': return { cls: 'v-down', text: 'décharge' };
    case 'manual': return { cls: 'v-note', text: 'charge réglée' };
    default: return null; // « phase » : la phase est affichée une fois, dans le bandeau du cycle
  }
}

/** Ligne de la feuille : exercice + décision du coach | charge | séries × reps · RIR ; un toucher affiche le « pourquoi ». */
export function ExRow({ ex, t, label, k, phase, now }: { ex: Exercise; t: Target; label?: string; k: string; phase?: string; now?: boolean }) {
  const open = ui.why.has(k);
  const toggle = () => { open ? ui.why.delete(k) : ui.why.add(k); refresh(); };
  // Lesté : « +15 kg » (le poids du corps est sous-entendu) ; sinon « 80 kg » ; poids du corps seul : « PDC »
  const [w, unit] = ex.bw ? (t.weight > 0 ? [`+${fmt(t.weight)}`, 'kg'] : ['PDC', ''])
    : t.weight > 0 ? [fmt(t.weight), 'kg'] : [weightLabel(t.weight, ex), ''];
  const v = verdict(ex, t);
  return (
    <>
      <button className={`exrow${now ? ' now' : ''}`} onClick={toggle} aria-expanded={open} data-k={k} data-kind={t.kind}>
        <span className="name">{label && label.length > 1 && <span className="lbl-badge">{label}</span>}{ex.name}
          {v && <span className={`verdict ${v.cls}`}>{v.text}</span>}</span>
        <span className="load">{w}{unit && <small>{unit}</small>}</span>
        <span className="presc"><b>{repsLabel(t.reps)}</b><br />{phase && <em className="ph-tag">{phase} · </em>}{science() && isNum(t.rir) ? `RIR ${t.rir}` : ''}</span>
      </button>
      {open && <div className="exrow-why"><div className="small">{t.msg}</div><Why t={t} />{t.plateau ? <div className="small" style={{ color: 'var(--warn)', marginTop: 6 }}>Plateau depuis {t.plateau} semaines</div> : null}
        <button className="link small" style={{ marginTop: 8 }} data-a="ex-settings" onClick={() => editExerciseSettings(ex.id)}>Pas d'accord ? Régler cet exercice</button></div>}
    </>
  );
}

function CoachNotice() {
  const [open, setOpen] = useState(false);
  const log = (state.settings.coachLog || []).filter((x) => !x.seen);
  if (!log.length) return null;
  return (
    <div className="coach">
      <button className="coach-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="pen" size="sm" /><span className="grow small"><b>J'ai ajusté ton programme</b> · {log.length} changement{log.length > 1 ? 's' : ''}</span>
        <Icon name="chevron" size="sm" className={`muted ex-chev ${open ? 'open' : ''}`} />
      </button>
      {open && log.map((x) => (
        <div key={x.id} className="coach-item">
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

/** Ordinateur : les 7 derniers jours à côté de la séance prévue (séances faites, séries par muscle). */
function WeekPanel() {
  const done = state.sessions.filter((s) => s.date >= Date.now() - WEEK).reverse();
  const vol = volumeByMuscle(done.flatMap((s) => s.entries), (e) => findEx(e.exId));
  return (
    <>
      <h2 className="sh">7 derniers jours · {done.length} séance{done.length > 1 ? 's' : ''}</h2>
      {done.length
        ? done.map((s) => (
          <button key={s.id} className="list-btn" onClick={() => { ui.summaryId = s.id; go('summary'); }}>
            <span><b>{s.dayName}</b><br /><span className="muted small">{dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'short' })}</span></span>
            <span className="num" style={{ fontSize: 18 }}>{s.entries.reduce((a, e) => a + e.sets.length, 0)} séries</span>
          </button>
        ))
        : <p className="muted small" style={{ margin: '12px 0' }}>Aucune séance ces 7 derniers jours.</p>}
      <h2 className="sh">Séries par muscle · 7 derniers jours</h2>
      <div className="card"><MuscleBars vol={vol} /></div>
    </>
  );
}

export function Today() {
  const wide = useWide();
  if (state.active) return <Session />;
  const nd = nextDay();
  if (!nd) {
    return <div className="empty">Aucune séance dans ton programme.<br /><br /><button className="btn primary" onClick={() => go('program')}>Créer mon programme</button></div>;
  }
  const ss = state.sessions;
  // Premier lancement : aucune séance et le programme de départ, jamais modifié ni remplacé
  const fresh = !ss.length && !state.program.meta && state.program.name === 'Programme de départ' && !(state.program.library || []).length;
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
  const syncTxt = user ? Sync.statusLabel() : (typeof navigator !== 'undefined' && !navigator.onLine ? 'Hors-ligne · enregistré sur ce téléphone' : '');
  let nudge = false;
  try { nudge = Sync.enabled && !user && !localStorage.getItem('muscu.nudge'); } catch { /* ignore */ }
  return (
    <div className="today">
    <div className="today-main">
      <div className="topline">
        <span>{state.program.name} · {dateLabel(Date.now(), { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><span data-sync-status>{syncTxt}</span>
          <button className="help-btn" aria-label="Découvrir l'app" data-a="tour-open" onClick={openTour}><Icon name="help" size="sm" /></button></span>
      </div>
      {fresh && (
        <section className="start" aria-labelledby="start-h">
          <h1 id="start-h">On commence ?</h1>
          <p className="muted" style={{ margin: '4px 0 14px' }}>L'app calcule tes charges et les fait progresser à chaque séance. Il lui faut juste ton programme.</p>
          <button className="start-choice" data-a="start-own" onClick={newEmptyProgram}>
            <b>J'ai déjà un programme</b><span className="muted small">Ajoute tes exercices : le nom suffit, l'app règle le reste.</span>
            <Icon name="chevron" size="sm" className="muted" /></button>
          <button className="start-choice" data-a="start-generate" onClick={() => go('generate')}>
            <b>Je n'en ai pas</b><span className="muted small">L'app t'en crée un sur mesure en quelques questions.</span>
            <Icon name="chevron" size="sm" className="muted" /></button>
          <p className="muted small" style={{ margin: '14px 0 0' }}>Ou essaie tout de suite avec le programme de départ ci-dessous.</p>
        </section>
      )}
      <div className="hero">
        <h1><span className="sr-only">Prochaine séance : </span>{nd.name}</h1>
        <div className="meta">{nd.exercises.length} exercice{nd.exercises.length > 1 ? 's' : ''} · ~{dayMinutes(nd)} min{science() ? '' : ' · mode classique'}</div>
        {ss.length > 0 && (
          <div className="context">
            {streak > 0 && <><b>{streak} semaine{streak > 1 ? 's' : ''}</b> d'affilée · </>}
            <b>{weekCount}/{state.settings.daysPerWeek}</b> cette semaine
            {trend !== null && <> · force <span className={trend >= 0 ? 'up' : ''}>{trend >= 0 ? '+' : ''}{r1(trend)} %</span> en 4 sem.</>}
            {prs > 0 && <> · {prs} record{prs > 1 ? 's' : ''} ce mois</>}
          </div>
        )}
      </div>
      <CycleStrip />
      {nudge && (
        <div className="notice"><Icon name="cloud" size="sm" /><span className="grow">Crée un compte pour sauvegarder tes séances en ligne.</span>
          <button className="link small" onClick={() => go('more')}>Créer</button>
          <button className="icon-btn" style={{ border: 0 }} aria-label="Plus tard" onClick={() => { try { localStorage.setItem('muscu.nudge', '1'); } catch { /* ignore */ } refresh(); }}><Icon name="close" size="xs" /></button></div>
      )}
      {dl && dl.left > 0 && (
        <div className="notice bad"><Icon name="pause" size="sm" /><span className="grow"><b>Décharge en cours</b> · encore {dl.left} séance{dl.left > 1 ? 's' : ''} allégée{dl.left > 1 ? 's' : ''}</span>
          <button className="link small" onClick={stopDeload}>Arrêter</button></div>
      )}
      <CoachNotice />
      {gap >= 28 && (
        <div className="notice"><Icon name="info" size="sm" /><span className="grow"><b>Bon retour !</b> {gap} jours sans séance : charges allégées pour reprendre en douceur. <span className="muted">{refShort('bosquet2013')}</span></span></div>
      )}
      {advice && (
        <div className="notice warn" style={{ flexWrap: 'wrap' }}><Icon name="pause" size="sm" />
          <span className="grow"><b>Décharge conseillée.</b> {advice.reason} <span className="muted">{refsLine(advice.refs)}</span></span>
          <div className="row" style={{ width: '100%', gap: 12 }}><button className="btn sm primary" onClick={startDeload}>Lancer la décharge</button>
            <button className="link small" onClick={snoozeDeload}>Plus tard</button></div></div>
      )}
      <div className="rx-head" aria-hidden="true"><span>Exercice</span><span>Charge</span><span>Séries</span></div>
      <div className="exlist">
        {nd.exercises.length
          ? nd.exercises.map((ex, i) => {
            const plan = planFor(ex);
            // En ondulatoire, chaque exercice a sa propre intensité du jour
            const phase = plan && dup && !plan.deload ? PHASES[plan.key].label : undefined;
            return <ExRow key={ex.id} ex={ex} t={computeTarget(ex, plan)} label={labels[i]} k={`p-${ex.id}`} phase={phase} now={i === 0} />;
          })
          : <div className="muted">Aucun exercice</div>}
      </div>
      <TimeLine day={nd} />
      <div className="start-bar"><button className="btn primary big" data-a="start" onClick={() => startSession(nd.id, ui.budget)}>Commencer la séance{ui.budget ? ` · ${ui.budget} min` : ''}</button></div>
    </div>
    <aside className="today-side">
      {wide && <WeekPanel />}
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
    </aside>
    </div>
  );
}

/** Compat : ancienne ligne d'objectif (résumé de séance). */
export const TargetRow = ExRow;
