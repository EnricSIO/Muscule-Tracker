/* Programme actif : analyse + édition des séances et des exercices. */
import { MUSCLES, analyzeProgram, defaultRest, effectiveRests, exerciseMuscles, exerciseType, restAfter, targetRir } from '../engine/science';
import { inferBodyweight } from '../engine/science';
import type { Exercise, MuscleId } from '../engine/types';
import {
  addExercise, computeTarget, duplicateDay, editProgram, exHistory, exerciseFieldDone, exerciseNameDone, groupLabels, moveDay, moveExercise, programChanged, restFallback, restFor, setExerciseField, setPrimaryMuscle, toggleSecondaryMuscle,
} from '../state/logic';
import { go, refresh, science, state, ui } from '../state/store';
import { mmssRest } from '../state/format';
import { Field, MuscleBars, Section, TipsList, numTxt } from '../ui/common';
import { Icon } from '../ui/Icon';
import { CycleSection } from '../ui/Cycle';
import { EXDB } from '../engine/generator';

/** Noms proposés pendant la saisie : les exercices que l'app connaît. */
const EX_NAMES = [...new Set(Object.values(EXDB).flat().map((e) => e.name))].sort((a, b) => a.localeCompare(b, 'fr'));
import React, { useRef, useState, type PointerEvent as RPointerEvent } from 'react';

function ExEditor({ ex, di, xi, label, list }: { ex: Exercise; di: number; xi: number; label: string; list: Exercise[] }) {
  const open = ui.openEx.has(ex.id);
  const adv = ui.exAdv.has(ex.id);
  // Exercice déjà fait au moins une fois : la charge vient des séances, plus de la charge de départ
  const done = exHistory(ex).length > 0;
  const muscles = exerciseMuscles(ex);
  const linkedPrev = xi > 0 && list[xi - 1].superset;
  const rest = restFor(ex);
  const inGroup = ex.superset || linkedPrev;
  const eff = effectiveRests(list, restFallback())[xi];
  // Résumé lisible par un débutant : séries × reps et muscle principal ; les détails sont dans les réglages
  const summary = `${ex.sets} × ${ex.repMin}–${ex.repMax}${inGroup ? ` · superset${rest === 0 ? ', enchaîné' : ''}` : ''}${muscles.length ? ` · ${MUSCLES[muscles[0]] || ''}${muscles.length > 1 ? ` + ${muscles.slice(1).map((m) => MUSCLES[m]).join(', ')}` : ''}` : ''}`;
  const mOpts = (
    <><option value="">—</option>{(Object.entries(MUSCLES) as [MuscleId, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</>
  );
  const f = (key: string, labelTxt: string, val: string, mode: 'numeric' | 'decimal', ph = '') => (
    <label className="field"><span>{labelTxt}</span>
      <Field inputMode={mode} data-p={`${di}:${xi}:${key}`} value={val} placeholder={ph}
        onValue={(v) => setExerciseField(di, xi, key, v)} onDone={() => exerciseFieldDone(di, xi)} /></label>
  );
  const toggleOpen = () => { open ? ui.openEx.delete(ex.id) : ui.openEx.add(ex.id); refresh(); };
  const setRest = (v: number) => editProgram((p) => { p.days[di].exercises[xi].rest = v; });
  return (
    <div className={`ex-edit ${ex.superset ? 'linked' : ''} ${linkedPrev ? 'linked-prev' : ''}`} data-ex={ex.id}>
      <button className="ex-sum" data-a="ex-open" onClick={toggleOpen}>
        <span className="lbl-badge">{label}</span>
        <span className="grow"><b>{ex.name || <span className="muted">Nouvel exercice</span>}</b><br /><span className="muted small">{summary}</span></span>
        <Icon name="chevron" size="sm" className={`muted ex-chev ${open ? 'open' : ''}`} />
      </button>
      {ex.superset && <div className="link-chip">superset avec le suivant</div>}
      {open && (
        <div className="ex-body">
          <label className="field name"><span>Nom</span>
            <Field data-p={`${di}:${xi}:name`} list="ex-names" placeholder="ex : Développé couché" value={ex.name} autoFocus={!ex.name}
              onValue={(v) => setExerciseField(di, xi, 'name', v)} onDone={() => exerciseNameDone(di, xi)} /></label>
          <div className="ex-grid ex-basic">
            {f('sets', 'Séries', numTxt(ex.sets), 'numeric')}
            {f('repMin', 'Reps min', numTxt(ex.repMin), 'numeric')}
            {f('repMax', 'Reps max', numTxt(ex.repMax), 'numeric')}
            {/* Avant la 1re séance : la charge de départ (facultative). Ensuite, l'app la calcule d'après les séances. */}
            {!done && f('startWeight', ex.bw ? 'Lest (kg)' : 'Charge (kg)', numTxt(ex.startWeight, false), 'decimal', 'facultatif')}
            {/* Ensuite : la charge prévue pour la prochaine séance, modifiable (elle prime une fois) */}
            {done && f('curWeight', ex.bw ? 'Lest actuel (kg)' : 'Charge actuelle (kg)', numTxt(computeTarget(ex).weight, false), 'decimal')}
          </div>
          <p className="muted small ex-auto">{muscles.length
            ? <>Muscles : {muscles.map((m) => MUSCLES[m]).join(', ')}. </>
            : <>Muscles non reconnus d'après le nom : précise-les dans les réglages. </>}
            L'app règle le reste : repos, charges et progression.</p>
          <button className="link small" style={{ textAlign: 'left' }} data-a="ex-adv" aria-expanded={adv} onClick={() => { adv ? ui.exAdv.delete(ex.id) : ui.exAdv.add(ex.id); refresh(); }}>
            {adv ? 'Moins de réglages' : 'Tous les réglages (hausse de charge, repos, muscles…)'}</button>
          {adv && <div className="ex-adv">
          <div className="ex-grid">
            <label className="field"><span>Type</span>
              <select value={exerciseType(ex)} onChange={(e) => editProgram((p) => { const x = p.days[di].exercises[xi]; x.type = e.target.value as Exercise['type']; x.autoMuscles = false; })}>
                <option value="compound">Plusieurs articulations</option><option value="isolation">Isolation</option></select></label>
            {f('increment', 'Hausse de charge (kg)', numTxt(ex.increment, false), 'decimal')}
            {science() ? f('rir', 'Reps en réserve visées', numTxt(ex.rir, false), 'numeric', String(targetRir({ ...ex, rir: null }, state.settings))) : <span />}
          </div>
          <div className="field" style={{ marginTop: 8 }}><span id={`rest-l-${di}-${xi}`}>{inGroup ? 'Repos après cet exercice (avant le suivant du superset), en s' : 'Repos entre séries (s)'}</span>
            <div className="row" style={{ gap: 6 }}>
              <Field inputMode="numeric" aria-labelledby={`rest-l-${di}-${xi}`} data-p={`${di}:${xi}:rest`} value={numTxt(ex.rest, false)} style={{ maxWidth: 96 }}
                placeholder={`${restAfter({ ...ex, rest: null }, restFallback() ?? (science() ? undefined : defaultRest(ex)))} (auto)`}
                onValue={(v) => setExerciseField(di, xi, 'rest', v)} onDone={() => refresh()} />
              {(inGroup ? [0, 60, 75, 90, 120] : [60, 90, 120, 150, 180]).map((v) => (
                <button key={v} className={`chip sm ${ex.rest === v ? 'on' : ''}`} aria-pressed={ex.rest === v} data-a="rest-set" data-v={v} onClick={() => setRest(v)}>{v === 0 ? 'Enchaîner' : mmssRest(v)}</button>
              ))}
            </div>
            {inGroup && <div className="muted small" style={{ marginTop: 4 }}>Repos effectif entre deux séries de cet exercice : ≈ {mmssRest(eff)} (superset compris).</div>}
          </div>
          <label className="row check-row"><input type="checkbox" checked={!!ex.bw}
            onChange={(e) => editProgram((p) => { const x = p.days[di].exercises[xi]; x.bw = e.target.checked; x.bwFactor = inferBodyweight(x.name) || 1; })} /> Poids du corps (lestable) : la charge saisie est le lest</label>
          {ex.bw && !state.settings.bodyWeight && <div className="muted small">Renseigne ton poids de corps dans Profil pour des calculs justes.</div>}
          <label className="field name" style={{ marginTop: 8 }}><span>Consigne / note</span>
            <Field value={ex.note || ''} placeholder="ex : prise serrée, tempo 3-1-1" onValue={(v) => setExerciseField(di, xi, 'note', v)} /></label>
          {xi < list.length - 1 && <>
            <label className="row check-row"><input type="checkbox" data-p={`${di}:${xi}:superset`} checked={ex.superset}
              onChange={(e) => editProgram((p) => { p.days[di].exercises[xi].superset = e.target.checked; })} /> Superset avec « {list[xi + 1].name || 'exercice suivant'} »</label>
            {ex.superset && <div className="muted small">Alterné (A → repos → B → repos) : mets un repos sur chaque exercice. Enchaîné (A → B → repos) : « Enchaîner » sur le premier.</div>}
          </>}
          <div className="ex-muscles" style={{ marginTop: 12 }}>
            <label className="field"><span>Muscle principal</span>
              <select data-p={`${di}:${xi}:muscle`} value={muscles[0] || ''} onChange={(e) => setPrimaryMuscle(di, xi, e.target.value)}>{mOpts}</select></label>
            {muscles.length > 0 && (
              <div className="field" role="group" aria-labelledby={`sec-l-${di}-${xi}`}>
                <span id={`sec-l-${di}-${xi}`}>Travaille aussi (compte ½ série)</span>
                <div className="chips">
                  {(Object.entries(MUSCLES) as [MuscleId, string][]).filter(([k]) => k !== muscles[0]).map(([k, v]) => {
                    const on = muscles.includes(k);
                    return <button key={k} type="button" className={`chip sm ${on ? 'on' : ''}`} aria-pressed={on} data-a="sec-muscle" data-v={k} onClick={() => toggleSecondaryMuscle(di, xi, k)}>{v}</button>;
                  })}
                </div>
              </div>
            )}
          </div>
          </div>}
          <div className="row between" style={{ marginTop: 8 }}>
            {list.length > 1 ? <button className="link" data-a="reorder-open" onClick={() => { ui.reorder = di; refresh(); }}>Changer l'ordre</button> : <span />}
            <button className="icon-btn danger" aria-label="Supprimer l'exercice" onClick={() => {
              if (confirm(`Supprimer « ${ex.name || 'cet exercice'} » ? L'historique est conservé.`)) editProgram((p) => { p.days[di].exercises.splice(xi, 1); });
            }}><Icon name="close" size="sm" /></button>
          </div>
        </div>
      )}
    </div>
  );
}


/**
 * Mode « changer l'ordre » d'une séance : glisser-déposer avec la poignée (doigt ou souris),
 * ou flèches pour le clavier et les petits déplacements. La séance elle-même se déplace dans la rotation.
 */
function ReorderDay({ di }: { di: number }) {
  const d = state.program.days[di];
  const list = d.exercises;
  const labels = groupLabels(list);
  const ref = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; y0: number; h: number } | null>(null);
  const down = (e: RPointerEvent<HTMLElement>, i: number) => {
    const row = ref.current?.children[i] as HTMLElement | undefined;
    if (!row) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: i, to: i, dy: 0, y0: e.clientY, h: row.getBoundingClientRect().height });
  };
  const moveP = (e: RPointerEvent<HTMLElement>) => {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    const to = Math.max(0, Math.min(list.length - 1, drag.from + Math.round(dy / drag.h)));
    setDrag({ ...drag, dy, to });
  };
  const up = () => { if (drag && drag.to !== drag.from) moveExercise(di, drag.from, drag.to); setDrag(null); };
  // Décalage visuel des autres lignes pendant le glissé
  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.h;
    if (drag.from > drag.to && i < drag.from && i >= drag.to) return drag.h;
    return 0;
  };
  return (
    <div className="reorder">
      <p className="muted small" style={{ margin: '4px 0 6px' }}>Fais glisser un exercice par sa poignée, ou utilise les flèches.</p>
      <ol className={`ro-list ${drag ? 'dragging' : ''}`} ref={ref} aria-label={`Ordre des exercices de ${d.name}`}>
        {list.map((ex, i) => (
          <li key={ex.id} className={`ro-row ${drag?.from === i ? 'lifted' : ''} ${ex.superset || (i > 0 && list[i - 1].superset) ? 'in-ss' : ''}`}
            style={{ transform: drag?.from === i ? `translateY(${drag.dy}px)` : shift(i) ? `translateY(${shift(i)}px)` : undefined }}>
            <span className="ro-grip" role="presentation" onPointerDown={(e) => down(e, i)} onPointerMove={moveP} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
              <Icon name="grip" size="sm" /></span>
            <span className="lbl-badge">{labels[i]}</span>
            <span className="grow ro-name">{ex.name || 'Nouvel exercice'}</span>
            <button className="icon-btn" aria-label={`Monter ${ex.name}`} disabled={i === 0} onClick={() => moveExercise(di, i, i - 1)}><Icon name="up" size="sm" /></button>
            <button className="icon-btn" aria-label={`Descendre ${ex.name}`} disabled={i === list.length - 1} onClick={() => moveExercise(di, i, i + 1)}><Icon name="down" size="sm" /></button>
          </li>
        ))}
      </ol>
      {state.program.days.length > 1 && (
        <div className="ro-day">
          <span className="grow"><b>Place dans la rotation</b><br /><span className="muted small">Séance {di + 1} sur {state.program.days.length} : les séances s'enchaînent dans cet ordre.</span></span>
          <button className="icon-btn" aria-label="Séance plus tôt dans la rotation" disabled={di === 0} onClick={() => moveDay(di, di - 1)}><Icon name="up" size="sm" /></button>
          <button className="icon-btn" aria-label="Séance plus tard dans la rotation" disabled={di === state.program.days.length - 1} onClick={() => moveDay(di, di + 1)}><Icon name="down" size="sm" /></button>
        </div>
      )}
      <button className="btn sm" data-a="reorder-done" style={{ marginTop: 10 }} onClick={() => { ui.reorder = null; refresh(); }}><Icon name="check" size="sm" /> Terminé</button>
    </div>
  );
}

export function ProgramView() {
  const days = state.program.days;
  // L'analyse n'a de sens qu'avec un programme un minimum rempli (sinon « à revoir » sur un programme qu'on commence)
  const nEx = days.reduce((n, d) => n + d.exercises.length, 0);
  const an = science() && nEx >= 3 ? analyzeProgram(state.program, state.settings) : null;
  const warn = an ? an.tips.filter((t) => t.level === 'warn').length : 0;
  return (
    <>
      <h1 style={{ marginBottom: 2 }}>{state.program.name}</h1>
      <p className="muted" style={{ margin: '0 0 12px' }}>Programme actif · {days.length} séance{days.length > 1 ? 's' : ''} en rotation</p>
      <div className="row gap prog-actions" style={{ flexWrap: 'nowrap', marginBottom: 12 }}>
        <button className="btn sm grow" data-v="programs" onClick={() => go('programs')}><Icon name="list" size="sm" /> Programmes</button>
        <button className="btn sm grow" data-a="go-generate" onClick={() => go('generate')}><Icon name="pen" size="sm" /> Générer</button>
      </div>
      <p className="muted small" style={{ margin: '14px 0 0' }}>Les séances tournent dans l'ordre. Touche un exercice pour le régler.</p>
      <div className="days" style={{ '--cols': Math.max(1, Math.min(days.length, 3)) } as React.CSSProperties}>
      {days.map((d, di) => {
        const labels = groupLabels(d.exercises);
        return (
          <section className="card" key={d.id} data-day={d.id}>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <label className="field day-name grow">
                <Field value={d.name} aria-label="Nom de la séance" onValue={(v) => { d.name = v; programChanged(); }} onDone={() => refresh()} /></label>
              {ui.reorder !== di && (d.exercises.length > 1 || days.length > 1) && <button className="btn sm" data-a="reorder-open" aria-label={`Changer l'ordre de ${d.name}`} onClick={() => { ui.reorder = di; refresh(); }}><Icon name="grip" size="sm" /> Ordre</button>}
              <button className="icon-btn danger" aria-label="Supprimer la séance" onClick={() => {
                if (confirm(`Supprimer « ${d.name} » ? L'historique est conservé.`)) editProgram((p) => { p.days.splice(di, 1); });
              }}><Icon name="close" size="sm" /></button>
            </div>
            {ui.reorder === di ? <ReorderDay di={di} /> : <>
              {d.exercises.map((ex, xi) => <ExEditor key={ex.id} ex={ex} di={di} xi={xi} label={labels[xi]} list={d.exercises} />)}
              <div className="day-foot">
                <button className={d.exercises.length ? 'link' : 'btn'} data-a="add-ex" onClick={() => addExercise(di)}>+ Ajouter un exercice</button>
                {d.exercises.length > 0 && <button className="link" data-a="dup-day" aria-label={`Dupliquer ${d.name}`} onClick={() => {
                  const id = duplicateDay(di);
                  if (id) requestAnimationFrame(() => document.querySelector(`[data-day="${id}"]`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
                }}>Dupliquer la séance</button>}
              </div>
            </>}
          </section>
        );
      })}
      </div>
      <button className="btn big add-day" onClick={() => editProgram((p) => { p.days.push({ id: Math.random().toString(36).slice(2, 10), name: `Séance ${String.fromCharCode(65 + p.days.length)}`, exercises: [] }); })}>+ Ajouter une séance</button>
      <div className="prog-top" style={{ marginTop: 18 }}>
      {an && (
        <Section id="analysis" icon="chart" className={warn ? 'warn' : ''} title="Équilibre du programme"
          sub={warn ? `${warn} point${warn > 1 ? 's' : ''} à revoir` : 'Volume bien réparti'}>
          <div className="muted small" style={{ margin: '0 0 4px' }}>Volume prévu par muscle (séries/semaine, {state.settings.daysPerWeek} séances/sem.)</div>
          <MuscleBars vol={an.vol} planned />
          <TipsList items={an.tips} />
        </Section>
      )}
      <CycleSection />
      </div>
      <datalist id="ex-names">{EX_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
    </>
  );
}
