/* Séance en cours : séries, RIR, supersets, échauffement, remplacement d'exercice. */
import { useState, type ReactElement } from 'react';
import { MUSCLES, SET_SECONDS } from '../engine/science';
import { isNum } from '../engine/util';
import type { ActiveEntry } from '../engine/types';
import {
  addSet, applySuggestion, cancelSession, exHistory, exOfEntry, finishSession, platesLabel, removeSet, sessionAlternatives,
  setNotes, setValue, swapInSession, toggleSet, updateEntry, warmupSets,
} from '../state/logic';
import { refresh, science, state, ui } from '../state/store';
import { fmt, mmssRest, setsLabel } from '../state/format';
import { Field, Why } from '../ui/common';
import { Elapsed } from '../ui/Shell';

function lastLabel(e: ActiveEntry): string {
  const h = exHistory(exOfEntry(e) || e.exId)[0];
  return h ? `Dernière fois : ${setsLabel(h.entry.sets)}` : 'Jamais fait';
}

function RirSelect({ value, onPick, label, empty, id, f }: { value: number | null | undefined; onPick: (v: string) => void; label: string; empty: string; id: string; f: 'rir' | 'est' }) {
  return (
    <select aria-label={label} data-set={id} data-f={f} className={isNum(value) ? 'set' : ''} value={isNum(value) ? String(value) : ''} onChange={(e) => onPick(e.target.value)}>
      <option value="">{empty}</option>
      {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 5 ? '5+' : n}</option>)}
    </select>
  );
}

function SwapPanel({ ei }: { ei: number }) {
  const [custom, setCustom] = useState('');
  const alts = sessionAlternatives(ei);
  const reason = ui.swapReason || 'busy';
  return (
    <div className="swap" style={{ marginBottom: 8 }}>
      <div className="lbl">Pourquoi ?</div>
      <div className="chips">
        {([['busy', '🚧 Machine occupée'], ['pain', '🤕 Douleur'], ['other', '🔄 Envie de changer']] as const).map(([k, v]) => (
          <button key={k} className={`chip sm ${reason === k ? 'on' : ''}`} data-a="sess-swap-reason" data-v={k} onClick={() => { ui.swapReason = k; refresh(); }}>{v}</button>
        ))}
      </div>
      {reason === 'pain' && <p className="muted small" style={{ margin: '6px 0 0' }}>Je note la douleur sur cet exercice. Si elle revient, je le remplace dans ton programme. Douleur vive ou persistante : consulte un professionnel.</p>}
      <div className="lbl">Remplacer par</div>
      {alts.length ? alts.map((x, k) => (
        <button key={x.def.name} className="alt" data-a="sess-swap" data-k={k} onClick={() => swapInSession(ei, x.def, x.slot, null, reason)}>
          <b>{x.def.name}</b>{x.def.trend && <> <span className="badge up">🧪</span></>}
          <span className="muted small">{x.def.muscles.map((m) => MUSCLES[m]).join(', ')}{x.def.equip === 'bw' ? ' · poids du corps' : x.def.equip === 'db' ? ' · haltères' : ''}</span>
        </button>
      )) : <p className="muted small">Pas d'alternative connue.</p>}
      <div className="row" style={{ flexWrap: 'nowrap', gap: 6, marginTop: 4 }}>
        <input id="sess-swap-custom" className="grow" placeholder="Autre exercice…" style={{ minWidth: 0 }} value={custom} onChange={(e) => setCustom(e.target.value)} />
        <button className="btn sm primary" onClick={() => { if (custom.trim()) swapInSession(ei, null, null, custom.trim(), reason); }}>OK</button>
      </div>
      <button className="link" style={{ marginTop: 6 }} onClick={() => { ui.swapEntry = null; refresh(); }}>Annuler</button>
    </div>
  );
}

function EntryCard({ e, ei }: { e: ActiveEntry; ei: number }) {
  const ex = exOfEntry(e);
  const t = e.target;
  const done = e.sets.filter((s) => s.done).length;
  const w = e.sets[0]?.weight || 0;
  const wu = ex && ex.bw ? [] : warmupSets(w, ex?.increment || 2.5);
  const rir = state.settings.logRir;
  const lastSet = e.sets[e.sets.length - 1];
  const onToggle = (si: number) => {
    const to = toggleSet(ei, si);
    if (to !== null) setTimeout(() => document.getElementById(`ex-${to}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  return (
    <section className={`card ex ${done === e.sets.length ? 'complete' : ''}`} id={`ex-${ei}`}>
      <div className="ex-head"><h2><span className="lbl-badge">{e.label || ''}</span>{e.name}</h2>
        <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <span className="muted small num">{done}/{e.sets.length} {done === e.sets.length ? '✅' : ''}</span>
          {done < e.sets.length && <button className="icon-btn" data-a="sess-swap-open" data-ei={ei} aria-label="Remplacer cet exercice"
            onClick={() => { ui.swapEntry = ui.swapEntry === ei ? null : ei; ui.swapReason = 'busy'; refresh(); }}>⇄</button>}
        </span></div>
      {e.swappedFrom && <div className="muted small">⇄ remplace {e.swappedFrom}</div>}
      {ui.swapEntry === ei && <SwapPanel ei={ei} />}
      {e.note && <div className="muted small">💬 {e.note}</div>}
      <div className={`hint ${t.kind}`}>{t.msg} <button className="link small" onClick={() => updateEntry(ei, (x) => { x.showWhy = !x.showWhy; })}>{e.showWhy ? 'Masquer' : 'Pourquoi ?'}</button>
        {e.showWhy && <Why t={t} />}</div>
      {e.suggest && (
        <div className="hint up row between" style={{ flexWrap: 'nowrap' }}><span>💡 {e.suggest.msg}</span>
          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <button className="btn sm primary" data-a="apply-sug" onClick={() => applySuggestion(ei)}>Appliquer</button>
            <button className="icon-btn" aria-label="Ignorer" onClick={() => updateEntry(ei, (x) => { x.suggest = null; })}>✕</button></span></div>
      )}
      <div className="muted small">{ex && `Fourchette ${ex.repMin}–${ex.repMax} reps${science() && isNum(t.rir) ? ` · cible ${t.rir} RIR` : ''} · repos ${e.rest ? mmssRest(e.rest) : 'enchaîne'} · `}{lastLabel(e)}</div>
      <div className="tools">
        {wu.length > 0 && <button className="link" onClick={() => updateEntry(ei, (x) => { x.showWarmup = !x.showWarmup; })}>{e.showWarmup ? 'Masquer' : 'Échauffement'}</button>}
        <span className="plates">{ex && ex.bw
          ? (state.settings.bodyWeight ? `Lesté · poids du corps ${fmt(state.settings.bodyWeight)} kg pris en compte` : '⚠️ Renseigne ton poids de corps (onglet Plus)')
          : platesLabel(w)}</span>
      </div>
      {e.showWarmup && wu.length > 0 && <div className="warmup">{wu.map(([ww, r]) => <div key={ww}><span>{fmt(ww)} kg × {r}</span><span className="muted">{platesLabel(ww)}</span></div>)}</div>}
      <div className={`sets ${rir ? 'with-rir' : ''}`}>
        <div className="set-row head"><span /><span>{ex && ex.bw ? 'lest kg' : 'kg'}</span><span>reps</span>{rir && <span>RIR</span>}<span /></div>
        {e.sets.some((s) => s.fail) && (
          <div className={`hint ${e.calib ? 'reps' : 'retry'} small`}>{e.calib
            ? <>🎯 <b>Calibration du RIR</b> : à la dernière série, arrivé à {lastSet.at} reps, estime combien tu pourrais encore en faire (colonne RIR), puis continue jusqu'à l'échec et note le total. L'app apprend ainsi à corriger tes RIR.</>
            : `🔥 Dernière série à l'échec. Arrivé à ${lastSet.at} reps, estime ton RIR (optionnel, ça calibre l'app), puis continue jusqu'à l'échec et note le total.`}</div>
        )}
        {e.sets.map((s, si) => (
          <div key={si} className={`set-row ${s.done ? 'done' : ''} ${s.fail ? 'fail' : ''} ${ex && s.done && s.reps < ex.repMin && !s.fail ? 'under' : ''}`}>
            <span className="n">{s.fail ? '🔥' : si + 1}</span>
            <Field inputMode="decimal" enterKeyHint="next" aria-label={`Charge série ${si + 1}`} data-set={`${ei}:${si}`} data-f="weight" placeholder="0" selectOnFocus
              value={s.weight ? fmt(s.weight) : ''} onValue={(v) => setValue(ei, si, 'weight', v)} />
            <Field inputMode="numeric" enterKeyHint="done" aria-label={`Reps série ${si + 1}`} data-set={`${ei}:${si}`} data-f="reps" selectOnFocus
              placeholder={s.fail ? 'total' : String(s.target)} value={s.fail && !s.done ? '' : String(s.reps)} onValue={(v) => setValue(ei, si, 'reps', v)} />
            {s.fail
              ? <RirSelect id={`${ei}:${si}`} f="est" label={`RIR estimé à ${s.at} reps`} empty={`à ${s.at} ?`} value={s.est} onPick={(v) => setValue(ei, si, 'est', v)} />
              : rir && <RirSelect id={`${ei}:${si}`} f="rir" label={`Reps en réserve série ${si + 1}`} empty="RIR" value={s.rir} onPick={(v) => setValue(ei, si, 'rir', v)} />}
            <button className="check" data-a="toggle" data-ei={ei} data-si={si} aria-label={`Valider la série ${si + 1}`} onClick={() => onToggle(si)}>✓</button>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 16 }}>
        <button className="link" onClick={() => addSet(ei)}>+ série</button>
        {e.sets.length > 1 && <button className="link" onClick={() => removeSet(ei)}>− série</button>}
        {rir && ei === 0 && !state.sessions.length && <span className="muted small">RIR = reps que tu aurais encore pu faire</span>}
      </div>
    </section>
  );
}

export function Session() {
  const a = state.active!;
  const blocks: ReactElement[] = [];
  for (let i = 0; i < a.entries.length;) {
    const g = a.entries[i].group;
    if (!g) { blocks.push(<EntryCard key={`${i}-${a.entries[i].exId}`} e={a.entries[i]} ei={i} />); i++; continue; }
    let j = i;
    const cards: ReactElement[] = [];
    while (j < a.entries.length && a.entries[j].group === g) { cards.push(<EntryCard key={`${j}-${a.entries[j].exId}`} e={a.entries[j]} ei={j} />); j++; }
    const mem = a.entries.slice(i, j);
    const flow = mem.map((x) => `${x.label} ${x.rest > 0 ? `→ ${mmssRest(x.rest)}` : '→ enchaîne'}`).join(' ');
    const cycle = mem.reduce((t, x) => t + x.rest + SET_SECONDS, 0) - SET_SECONDS;
    blocks.push(
      <div className="superset" key={`g-${i}`}>
        <div className="superset-h">🔗 Superset : {flow}<br /><span className="muted">≈ {mmssRest(cycle)} entre deux séries du même exercice</span></div>
        {cards}
      </div>,
    );
    i = j;
  }
  return (
    <>
      <div className="session-head"><div>
        <div className="muted small">Séance en cours{a.deload ? ' · 🧘 décharge' : ''}{a.budget ? ` · ⏱ ${a.budget.minutes} min (−${a.budget.removed} séries)` : ''}</div>
        <h1>{a.dayName}</h1></div>
        <Elapsed start={a.start} /></div>
      {blocks}
      <div className="card"><label className="lbl" htmlFor="notes">Notes de séance</label>
        <textarea id="notes" rows={3} placeholder="Sensations, sommeil, douleur…" defaultValue={a.notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <div className="row gap">
        <button className="btn ghost danger" onClick={() => cancelSession(false)}>Abandonner</button>
        <button className="btn primary grow" data-a="finish" onClick={finishSession}>Terminer la séance</button>
      </div>
    </>
  );
}

