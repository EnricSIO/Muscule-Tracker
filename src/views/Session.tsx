/* Séance en cours — mode focus : une série à la fois, le reste replié. */
import { useEffect, useState } from 'react';
import { MUSCLES } from '../engine/science';
import { isNum } from '../engine/util';
import type { Active, ActiveEntry } from '../engine/types';
import {
  addSet, applySuggestion, cancelSession, entryEx, exHistory, exOfEntry, finishSession, platesLabel, removeSet, sessionAlternatives,
  setNotes, setValue, swapInSession, toggleSet, upcoming, updateEntry, warmupSets,
} from '../state/logic';
import { refresh, science, state, ui } from '../state/store';
import { fmt, mmss, mmssRest, setsLabel } from '../state/format';
import { Field, Why } from '../ui/common';
import { PHASES } from '../engine/cycle';
import { Icon } from '../ui/Icon';

/** Exercice affiché en grand : celui choisi, sinon le premier qui a encore des séries à faire. */
function focusIndex(a: Active): number {
  const f = ui.focusEi;
  if (f !== null && a.entries[f] && a.entries[f].sets.some((s) => !s.done)) return f;
  const i = a.entries.findIndex((e) => e.sets.some((s) => !s.done));
  return i;
}

function lastLabel(e: ActiveEntry): string {
  const h = exHistory(exOfEntry(e) || e.exId)[0];
  return h ? `dernière fois ${setsLabel(h.entry.sets)}` : 'jamais fait';
}

/** Charge affichée : lest pour les exercices au poids du corps. */
/** Remonte en haut de l'écran (sans animation si l'utilisateur limite les mouvements). */
const scrollTop = () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

const loadTxt = (w: number, bw?: boolean) => (bw ? (w > 0 ? `+${fmt(w)}` : 'PDC') : `${fmt(w)}`);

function Clock({ start }: { start: number }) {
  const [, set] = useState(0);
  useEffect(() => { const id = setInterval(() => set((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  return <div className="clock" id="elapsed">{mmss(Date.now() - start)}</div>;
}

function SwapPanel({ ei }: { ei: number }) {
  const [custom, setCustom] = useState('');
  const alts = sessionAlternatives(ei);
  const reason = ui.swapReason || 'busy';
  return (
    <div className="swap">
      <div className="lbl">Pourquoi changer ?</div>
      <div className="chips">
        {([['busy', 'Machine occupée'], ['pain', 'Douleur'], ['other', 'Envie de changer']] as const).map(([k, v]) => (
          <button key={k} className={`chip sm ${reason === k ? 'on' : ''}`} aria-pressed={reason === k} data-a="sess-swap-reason" data-v={k} onClick={() => { ui.swapReason = k; refresh(); }}>{v}</button>
        ))}
      </div>
      {reason === 'pain' && <p className="muted small" style={{ margin: '8px 0 0' }}>Je note la douleur. Si elle revient, je remplace l'exercice dans ton programme. Douleur vive ou persistante : consulte un professionnel.</p>}
      <div className="lbl">Remplacer par</div>
      {alts.length ? alts.map((x, k) => (
        <button key={x.def.name} className="alt" data-a="sess-swap" data-k={k} onClick={() => swapInSession(ei, x.def, x.slot, null, reason)}>
          <b>{x.def.name}</b>
          <span className="muted small">{x.def.muscles.map((m) => MUSCLES[m]).join(', ')}{x.def.equip === 'bw' ? ' · poids du corps' : x.def.equip === 'db' ? ' · haltères' : ''}{x.def.trend ? ' · science-based' : ''}</span>
        </button>
      )) : <p className="muted small">Pas d'alternative connue.</p>}
      <div className="row" style={{ flexWrap: 'nowrap', gap: 6, marginTop: 4 }}>
        <input id="sess-swap-custom" className="grow" placeholder="Autre exercice…" value={custom} onChange={(e) => setCustom(e.target.value)} />
        <button className="btn sm primary" onClick={() => { if (custom.trim()) swapInSession(ei, null, null, custom.trim(), reason); }}>OK</button>
      </div>
      <button className="link" style={{ marginTop: 6 }} onClick={() => { ui.swapEntry = null; refresh(); }}>Annuler</button>
    </div>
  );
}

function Stepper({ value, unit, onSet, step, id, f, placeholder }:
  { value: string; unit: string; onSet: (v: string) => void; step: number; id: string; f: 'weight' | 'reps'; placeholder?: string }) {
  const n = parseFloat(value.replace(',', '.')) || 0;
  return (
    <div className="st">
      <button className="sb" aria-label={`moins ${unit}`} onClick={() => onSet(String(Math.max(0, Math.round((n - step) * 100) / 100)))}><Icon name="minus" size="sm" /></button>
      <div className="sv">
        <Field inputMode={f === 'weight' ? 'decimal' : 'numeric'} aria-label={unit} data-set={id} data-f={f} value={value} placeholder={placeholder} selectOnFocus onValue={onSet} />
        <span>{unit}</span>
      </div>
      <button className="sb" aria-label={`plus ${unit}`} onClick={() => onSet(String(Math.round((n + step) * 100) / 100))}><Icon name="plus" size="sm" /></button>
    </div>
  );
}

function RirChips({ value, onPick, id, f }: { value: number | null | undefined; onPick: (v: string) => void; id: string; f: 'rir' | 'est' }) {
  return (
    <div className="rir" role="group" aria-labelledby={`rirl-${f}`} data-set={id} data-f={f}>
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={`rc ${value === n ? 'on' : ''}`} aria-pressed={value === n} data-rir={n} onClick={() => onPick(value === n ? '' : String(n))}>{n === 5 ? '5+' : n}</button>
      ))}
    </div>
  );
}

function FocusCard({ a, ei }: { a: Active; ei: number }) {
  const [showWhy, setShowWhy] = useState(false);
  const e = a.entries[ei];
  const ex = entryEx(e); // avec les paramètres du cycle du jour
  const t = e.target;
  const si = e.sets.findIndex((s) => !s.done);
  const s = e.sets[si];
  const bw = !!ex?.bw;
  const step = ex?.increment && ex.increment > 0 ? ex.increment : 2.5;
  const wu = bw ? [] : warmupSets(e.sets[0]?.weight || 0, step);
  const id = `${ei}:${si}`;
  const groupMates = e.group ? a.entries.filter((x) => x.group === e.group && x !== e) : [];
  return (
    <div className="focus" id={`ex-${ei}`}>
      <div className="focus-h">
        <div className="grow">
          <div className="eyebrow">Exercice {ei + 1} / {a.entries.length}{e.group ? ` · superset ${e.label}` : ''}{e.ph && e.plan ? <span className="accent"> · {PHASES[e.ph].label} {e.plan.repMin}–{e.plan.repMax}</span> : null}</div>
          <h2>{e.name}</h2>
        </div>
        <button className="icon-btn" data-a="sess-swap-open" data-ei={ei} aria-label="Remplacer cet exercice"
          onClick={() => { ui.swapEntry = ui.swapEntry === ei ? null : ei; ui.swapReason = 'busy'; refresh(); }}><Icon name="swap" size="sm" /></button>
      </div>
      {e.swappedFrom && <div className="muted small">remplace {e.swappedFrom}</div>}
      {e.note && <div className="muted small" style={{ marginTop: 4 }}>{e.note}</div>}
      {groupMates.length > 0 && <div className="small" style={{ color: 'var(--accent)', marginTop: 6 }}><Icon name="link" size="xs" /> avec {groupMates.map((x) => x.name).join(', ')}</div>}
      {ui.swapEntry === ei && <SwapPanel ei={ei} />}
      {e.suggest && (
        <div className="hint up row" style={{ flexWrap: 'nowrap' }}><span className="grow">{e.suggest.msg}</span>
          <button className="btn sm primary" data-a="apply-sug" onClick={() => applySuggestion(ei)}>Appliquer</button>
          <button className="icon-btn" aria-label="Ignorer" onClick={() => updateEntry(ei, (x) => { x.suggest = null; })}><Icon name="close" size="xs" /></button></div>
      )}
      {e.sets.map((x, k) => x.done && (
        <button key={k} className="done-set" onClick={() => toggleSet(ei, k)} aria-label={`Série ${k + 1} validée, toucher pour corriger`}>
          <Icon name="check" size="xs" /> Série {k + 1} · {loadTxt(x.weight, bw)}{bw || x.weight ? ' kg' : ''} × {x.reps}{isNum(x.rir) ? ` · RIR ${x.rir}` : ''}{x.fail ? ' · échec' : ''}
        </button>
      ))}
      {s && <>
        <div className="setlabel">Série {si + 1} sur {e.sets.length}{s.fail ? ' · jusqu\'à l\'échec' : ''}</div>
        <div className="steppers">
          <Stepper id={id} f="weight" unit={bw ? 'kg de lest' : 'kg'} step={step} value={s.weight ? fmt(s.weight) : bw ? '0' : ''} placeholder="0"
            onSet={(v) => setValue(ei, si, 'weight', v)} />
          <Stepper id={id} f="reps" unit={s.fail ? 'reps au total' : 'reps'} step={1} value={String(s.reps)}
            placeholder={s.fail ? String(s.target) : '0'} onSet={(v) => setValue(ei, si, 'reps', v)} />
        </div>
        {s.fail ? <>
          <div className="rirl" id="rirl-est">{e.calib ? 'Calibration : ' : ''}RIR estimé en arrivant à {s.at} reps</div>
          <RirChips id={id} f="est" value={s.est} onPick={(v) => setValue(ei, si, 'est', v)} />
          <div className="muted small" style={{ marginTop: 6 }}>Estime ton RIR à {s.at} reps, puis continue jusqu'à l'échec et note le total. Ça calibre l'app.</div>
        </> : state.settings.logRir && <>
          <div className="rirl"><span id="rirl-rir">Reps en réserve</span> <button className="info-btn" aria-label="C'est quoi le RIR ?" aria-expanded={showWhy} onClick={() => setShowWhy(!showWhy)}><Icon name="info" size="sm" /></button></div>
          <RirChips id={id} f="rir" value={s.rir} onPick={(v) => setValue(ei, si, 'rir', v)} />
        </>}
        <button className="btn primary big" data-a="toggle" data-ei={ei} data-si={si} onClick={() => { toggleSet(ei, si); scrollTop(); }}>Valider la série</button>
      </>}
      <div className="focus-foot">
        <span>{ex ? `${ex.repMin}–${ex.repMax} reps${science() && isNum(t.rir) ? ` · ${t.rir} RIR` : ''} · ` : ''}{lastLabel(e)}</span>
      </div>
      <div className="focus-foot">
        <button className="link" onClick={() => setShowWhy(!showWhy)}>{showWhy ? 'Masquer' : 'Pourquoi ?'}</button>
        {wu.length > 0 && <button className="link" onClick={() => updateEntry(ei, (x) => { x.showWarmup = !x.showWarmup; })}>Échauffement</button>}
        <button className="link" onClick={() => addSet(ei)}>+ série</button>
        {e.sets.length > 1 && <button className="link" onClick={() => removeSet(ei)}>− série</button>}
      </div>
      {showWhy && <div className="hint"><b>{t.msg}</b><Why t={t} />
        {state.settings.logRir && <div className="muted small" style={{ marginTop: 8 }}>RIR = nombre de reps que tu aurais encore pu faire. 0 = échec.</div>}</div>}
      {e.showWarmup && wu.length > 0 && <div className="warmup">{wu.map(([ww, r]) => <div key={ww}><span>{fmt(ww)} kg × {r}</span><span className="muted">{platesLabel(ww)}</span></div>)}</div>}
      {!bw && s && platesLabel(s.weight) && <div className="muted small" style={{ textAlign: 'center', marginTop: 6 }}>{platesLabel(s.weight)}</div>}
      {bw && !state.settings.bodyWeight && <div className="small" style={{ color: 'var(--warn)', textAlign: 'center', marginTop: 6 }}>Renseigne ton poids de corps (Profil) pour des calculs justes.</div>}
    </div>
  );
}

export function Session() {
  const a = state.active!;
  const [notes, setNotesOpen] = useState(!!a.notes);
  const fi = focusIndex(a);
  const allDone = fi < 0;
  const next = !allDone ? (() => {
    const e = a.entries[fi]; const si = e.sets.findIndex((s) => !s.done);
    const up = upcoming({ ...a, entries: a.entries.map((x, i) => (i === fi ? { ...x, sets: x.sets.map((s, k) => (k === si ? { ...s, done: true } : s)) } : x)) }, fi, si);
    return up ? { e: a.entries[up.ei], si: up.si, rest: e.rest } : null;
  })() : null;
  return (
    <>
      <div className="stop">
        <div>
          <div className="eyebrow">{a.dayName}{a.deload ? ' · décharge' : ''}{a.budget ? ` · ${a.budget.minutes} min` : ''}</div>
          <Clock start={a.start} />
        </div>
        <div className="segs">{a.entries.map((e, i) => <i key={i} className={e.sets.every((s) => s.done) ? 'done' : i === fi ? 'now' : ''} />)}</div>
      </div>
      {allDone
        ? <div className="focus" style={{ textAlign: 'center' }}><h2>Séance terminée</h2><p className="muted">Toutes les séries sont validées.</p>
            <button className="btn primary big" data-a="finish" onClick={finishSession}>Enregistrer la séance</button></div>
        : <FocusCard a={a} ei={fi} />}
      {next && (
        <div className="nextup"><span className="eyebrow">Ensuite</span>
          <span>{next.e.name} · série {next.si + 1}{next.rest ? ` · repos ${mmssRest(next.rest)}` : ' · enchaîne'}</span></div>
      )}
      <div>
        {a.entries.map((e, i) => {
          if (i === fi) return null;
          const done = e.sets.filter((s) => s.done).length;
          const complete = done === e.sets.length;
          const t = e.target;
          const bw = !!exOfEntry(e)?.bw;
          return (
            <button key={`${i}-${e.exId}`} className={`mini ${complete ? 'done' : ''}`} data-ei={i} onClick={() => { ui.focusEi = i; refresh(); scrollTop(); }}>
              {complete ? <Icon name="check" size="sm" /> : <span className="lbl-badge" style={{ marginRight: 0 }}>{e.label}</span>}
              <span className="grow">{e.name}</span>
              <span className="mv">{done ? `${done}/${e.sets.length}` : `${loadTxt(t.weight, bw)}${bw && !t.weight ? '' : ' kg'} · ${e.sets.length}×${t.reps[0] ?? ''}`}</span>
            </button>
          );
        })}
      </div>
      {notes
        ? <div className="card" style={{ marginTop: 14 }}><label className="lbl" htmlFor="notes">Notes de séance</label>
            <textarea id="notes" rows={3} placeholder="Sensations, sommeil, douleur…" defaultValue={a.notes} onChange={(ev) => setNotes(ev.target.value)} /></div>
        : <button className="link" style={{ marginTop: 10 }} onClick={() => setNotesOpen(true)}>+ Ajouter une note</button>}
      <div className="session-actions">
        <button className="btn ghost danger" onClick={() => cancelSession(false)}>Abandonner</button>
        <button className="btn grow" data-a="finish" onClick={finishSession}>Terminer la séance</button>
      </div>
    </>
  );
}
