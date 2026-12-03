/* Programme actif : analyse + édition des séances et des exercices. */
import { MUSCLES, analyzeProgram, defaultRest, effectiveRests, exerciseMuscles, exerciseType, restAfter, targetRir } from '../engine/science';
import { inferBodyweight } from '../engine/science';
import type { Exercise, MuscleId } from '../engine/types';
import {
  addExercise, editProgram, exerciseNameDone, groupLabels, move, programChanged, restFallback, restFor, setExerciseField, setMuscle,
} from '../state/logic';
import { go, refresh, science, state, ui } from '../state/store';
import { mmssRest } from '../state/format';
import { Field, MuscleBars, Section, TipsList, numTxt } from '../ui/common';
import { Icon } from '../ui/Icon';
import { CycleSection } from '../ui/Cycle';

function ExEditor({ ex, di, xi, label, list }: { ex: Exercise; di: number; xi: number; label: string; list: Exercise[] }) {
  const open = ui.openEx.has(ex.id);
  const muscles = exerciseMuscles(ex);
  const linkedPrev = xi > 0 && list[xi - 1].superset;
  const q = targetRir(ex, state.settings);
  const rest = restFor(ex);
  const inGroup = ex.superset || linkedPrev;
  const eff = effectiveRests(list, restFallback())[xi];
  const summary = `${ex.sets}×${ex.repMin}–${ex.repMax}${science() ? ` · ${q} RIR` : ''} · ${inGroup ? `repos après : ${rest ? mmssRest(rest) : 'enchaîne'}` : mmssRest(rest)}${muscles.length ? ` · ${MUSCLES[muscles[0]] || ''}` : ''}`;
  const mOpts = (
    <><option value="">—</option>{(Object.entries(MUSCLES) as [MuscleId, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</>
  );
  const f = (key: string, labelTxt: string, val: string, mode: 'numeric' | 'decimal', ph = '') => (
    <label className="field"><span>{labelTxt}</span>
      <Field inputMode={mode} data-p={`${di}:${xi}:${key}`} value={val} placeholder={ph}
        onValue={(v) => setExerciseField(di, xi, key, v)} onDone={() => exerciseNameDone(di, xi)} /></label>
  );
  const toggleOpen = () => { open ? ui.openEx.delete(ex.id) : ui.openEx.add(ex.id); refresh(); };
  const setRest = (v: number) => editProgram((p) => { p.days[di].exercises[xi].rest = v; });
  return (
    <div className={`ex-edit ${ex.superset ? 'linked' : ''} ${linkedPrev ? 'linked-prev' : ''}`}>
      <button className="ex-sum" data-a="ex-open" onClick={toggleOpen}>
        <span className="lbl-badge">{label}</span>
        <span className="grow"><b>{ex.name || <span className="muted">Nouvel exercice</span>}</b><br /><span className="muted small">{summary}</span></span>
        <Icon name="chevron" size="sm" className={`muted ex-chev ${open ? 'open' : ''}`} />
      </button>
      {ex.superset && <div className="link-chip">superset avec le suivant</div>}
      {open && (
        <div className="ex-body">
          <label className="field name"><span>Nom</span>
            <Field data-p={`${di}:${xi}:name`} placeholder="ex : Développé couché" value={ex.name} autoFocus={!ex.name}
              onValue={(v) => setExerciseField(di, xi, 'name', v)} onDone={() => exerciseNameDone(di, xi)} /></label>
          <div className="ex-grid">
            <label className="field"><span>Muscle</span><select value={muscles[0] || ''} onChange={(e) => setMuscle(di, xi, 0, e.target.value)}>{mOpts}</select></label>
            <label className="field"><span>Secondaire</span><select value={muscles[1] || ''} onChange={(e) => setMuscle(di, xi, 1, e.target.value)}>{mOpts}</select></label>
            <label className="field"><span>Type</span>
              <select value={exerciseType(ex)} onChange={(e) => editProgram((p) => { const x = p.days[di].exercises[xi]; x.type = e.target.value as Exercise['type']; x.autoMuscles = false; })}>
                <option value="compound">Polyarticulaire</option><option value="isolation">Isolation</option></select></label>
            {f('sets', 'Séries', numTxt(ex.sets), 'numeric')}
            {f('repMin', 'Reps min', numTxt(ex.repMin), 'numeric')}
            {f('repMax', 'Reps max', numTxt(ex.repMax), 'numeric')}
            {f('increment', '+ kg', numTxt(ex.increment, false), 'decimal')}
            {f('startWeight', 'Départ kg', numTxt(ex.startWeight, false), 'decimal')}
            {science() ? f('rir', 'RIR cible', numTxt(ex.rir, false), 'numeric', String(targetRir({ ...ex, rir: null }, state.settings))) : <span />}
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
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="icon-btn" aria-label="Monter" onClick={() => editProgram((p) => move(p.days[di].exercises, xi, -1))}><Icon name="up" size="sm" /></button>
            <button className="icon-btn" aria-label="Descendre" onClick={() => editProgram((p) => move(p.days[di].exercises, xi, 1))}><Icon name="down" size="sm" /></button>
            <button className="icon-btn danger" aria-label="Supprimer l'exercice" onClick={() => {
              if (confirm(`Supprimer « ${ex.name || 'cet exercice'} » ? L'historique est conservé.`)) editProgram((p) => { p.days[di].exercises.splice(xi, 1); });
            }}><Icon name="close" size="sm" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProgramView() {
  const days = state.program.days;
  const an = science() ? analyzeProgram(state.program, state.settings) : null;
  const warn = an ? an.tips.filter((t) => t.level === 'warn').length : 0;
  return (
    <>
      <h1 style={{ marginBottom: 2 }}>{state.program.name}</h1>
      <p className="muted" style={{ margin: '0 0 12px' }}>Programme actif · {days.length} séance{days.length > 1 ? 's' : ''} en rotation</p>
      <div className="row gap" style={{ flexWrap: 'nowrap', marginBottom: 12 }}>
        <button className="btn sm grow" data-v="programs" onClick={() => go('programs')}><Icon name="list" size="sm" /> Programmes</button>
        <button className="btn sm grow" data-a="go-generate" onClick={() => go('generate')}><Icon name="pen" size="sm" /> Générer</button>
      </div>
      {an && (
        <Section id="analysis" icon="chart" className={warn ? 'warn' : ''} title="Équilibre du programme"
          sub={warn ? `${warn} point${warn > 1 ? 's' : ''} à revoir` : 'Volume bien réparti'}>
          <div className="muted small" style={{ margin: '0 0 4px' }}>Volume prévu par muscle (séries/semaine, {state.settings.daysPerWeek} séances/sem.)</div>
          <MuscleBars vol={an.vol} planned />
          <TipsList items={an.tips} />
        </Section>
      )}
      <CycleSection />
      <p className="muted small" style={{ margin: '14px 0 0' }}>Les séances tournent dans l'ordre. Touche un exercice pour le régler.</p>
      {days.map((d, di) => {
        const labels = groupLabels(d.exercises);
        return (
          <section className="card" key={d.id}>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <label className="field day-name grow">
                <Field value={d.name} aria-label="Nom de la séance" onValue={(v) => { d.name = v; programChanged(); }} onDone={() => refresh()} /></label>
              <button className="icon-btn" aria-label="Monter" onClick={() => editProgram((p) => move(p.days, di, -1))}><Icon name="up" size="sm" /></button>
              <button className="icon-btn" aria-label="Descendre" onClick={() => editProgram((p) => move(p.days, di, 1))}><Icon name="down" size="sm" /></button>
              <button className="icon-btn danger" aria-label="Supprimer la séance" onClick={() => {
                if (confirm(`Supprimer « ${d.name} » ? L'historique est conservé.`)) editProgram((p) => { p.days.splice(di, 1); });
              }}><Icon name="close" size="sm" /></button>
            </div>
            {d.exercises.map((ex, xi) => <ExEditor key={ex.id} ex={ex} di={di} xi={xi} label={labels[xi]} list={d.exercises} />)}
            <button className="link" onClick={() => addExercise(di)}>+ Ajouter un exercice</button>
          </section>
        );
      })}
      <button className="btn big" onClick={() => editProgram((p) => { p.days.push({ id: Math.random().toString(36).slice(2, 10), name: `Séance ${String.fromCharCode(65 + p.days.length)}`, exercises: [] }); })}>+ Ajouter une séance</button>
    </>
  );
}
