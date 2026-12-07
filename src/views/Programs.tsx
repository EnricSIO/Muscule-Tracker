/* Bibliothèque de programmes et générateur. */
import { Icon } from '../ui/Icon';
import { useState } from 'react';
import { MUSCLES, VOLUME_TARGETS, analyzeProgram, estimateMinutes } from '../engine/science';
import { EQUIP, GOALS, LEVELS, VARIATIONS, alternativesFor, findDef } from '../engine/generator';
import type { Day, Exercise, GenParams, MuscleId, Program } from '../engine/types';
import {
  activateProgram, cloneProgram, findProgram, genParams, genSwap, groupLabels, newEmptyProgram, programChanged, runGenerator, saveGenerated,
} from '../state/logic';
import { go, refresh, state, toast, ui } from '../state/store';
import { mmssRest } from '../state/format';
import { Chips, MuscleBars, TipsList } from '../ui/common';

function programSummary(p: Program): string {
  const n = p.days.reduce((a, d) => a + d.exercises.length, 0);
  const m = p.meta && p.meta.generated ? ` · ${GOALS[p.meta.goal]?.short || ''} · ~${p.meta.duration} min` : '';
  return `${p.days.length} séance${p.days.length > 1 ? 's' : ''} · ${n} exercices${m}`;
}

function rename(id: string) {
  const tgt = findProgram(id);
  const name = tgt && prompt('Nom du programme', tgt.name);
  if (tgt && name && name.trim()) { tgt.name = name.trim(); programChanged(); refresh(); }
}
function duplicate(id: string) {
  const src = findProgram(id);
  if (!src) return;
  state.program.library = [...(state.program.library || []), cloneProgram(src)];
  programChanged(); refresh(); toast('Programme dupliqué');
}

export function Programs() {
  const cur = state.program;
  const lib = cur.library || [];
  return (
    <>
      <button className="link" onClick={() => go('program')}><Icon name="chevron" size="xs" className="back-chev" /> Programme actif</button>
      <h1>Mes programmes</h1>
      <div className="row gap" style={{ marginBottom: 12 }}>
        <button className="btn primary grow" data-v="generate" onClick={() => go('generate')}>L'app me crée un programme</button>
        <button className="btn grow" data-a="new-own" onClick={newEmptyProgram}>Je crée le mien</button>
      </div>
      <section className="card prog active-prog"><div className="row between"><b>{cur.name}</b><span className="badge">Actif</span></div>
        <div className="muted small">{programSummary(cur)}</div>
        <div className="muted small" style={{ marginTop: 4 }}>{cur.days.map((d) => d.name).join(' · ')}</div>
        <div className="row" style={{ gap: 14, marginTop: 6 }}><button className="link" onClick={() => go('program')}>Modifier</button>
          <button className="link" onClick={() => rename(cur.id)}>Renommer</button><button className="link" onClick={() => duplicate(cur.id)}>Dupliquer</button></div></section>
      {lib.map((p) => (
        <section className="card prog" key={p.id}><b>{p.name}</b>
          <div className="muted small">{programSummary(p)}</div>
          <div className="muted small" style={{ marginTop: 4 }}>{p.days.map((d) => d.name).join(' · ')}</div>
          <div className="row" style={{ gap: 14, marginTop: 6 }}>
            <button className="btn sm primary" data-a="prog-use" onClick={() => { if (activateProgram(p.id)) { toast('Programme activé'); go('program'); } }}>Utiliser</button>
            <button className="link" onClick={() => rename(p.id)}>Renommer</button><button className="link" onClick={() => duplicate(p.id)}>Dupliquer</button>
            <button className="link danger" onClick={() => {
              if (confirm(`Supprimer le programme « ${p.name} » ? L'historique des séances est conservé.`)) {
                state.program.library = lib.filter((x) => x.id !== p.id); programChanged(); refresh();
              }
            }}>Supprimer</button></div></section>
      ))}
      <p className="muted small">Ton historique est conservé quand tu changes de programme : un exercice du même nom reprend sa progression là où elle en était.</p>
    </>
  );
}

function GenSwapPanel({ e, d }: { e: Exercise; d: Day }) {
  const [custom, setCustom] = useState('');
  const alts = alternativesFor(e, genParams().p, d.exercises);
  const indexed = alts.map((a, k) => ({ ...a, k }));
  const same = indexed.filter((a) => a.sameMove);
  const other = indexed.filter((a) => !a.sameMove);
  const item = (a: (typeof indexed)[number]) => (
    <button key={a.def.name} className="alt" data-a="gen-swap" data-k={a.k} onClick={() => genSwap('alt', a.k)}>
      <b>{a.def.name}</b>{a.def.trend && <> <span className="badge">scientifique</span></>}
      <span className="muted small">{a.def.muscles.map((m) => MUSCLES[m]).join(', ')}{a.def.equip === 'bw' ? ' · poids du corps' : a.def.equip === 'db' ? ' · haltères' : ''}</span>
      {a.def.note && <span className="muted small">{a.def.note}</span>}
    </button>
  );
  return (
    <div className="swap">
      {same.length > 0 && <><div className="lbl">Même mouvement</div>{same.map(item)}</>}
      {other.length > 0 && <><div className="lbl">Autres exercices pour {MUSCLES[e.muscles[0]] || 'ce muscle'}</div>{other.map(item)}</>}
      {!alts.length && <p className="muted small">Pas d'alternative dans la base avec ton matériel.</p>}
      <div className="lbl">Ou un exercice de ton choix</div>
      <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
        <input id="swap-custom" className="grow" placeholder="ex : Développé Larsen" style={{ minWidth: 0 }} value={custom} onChange={(ev) => setCustom(ev.target.value)} />
        <button className="btn sm primary" data-a="gen-swap-custom" onClick={() => genSwap('custom', undefined, custom)}>OK</button>
      </div>
      <div className="row" style={{ gap: 14, marginTop: 8 }}>
        <button className="link" onClick={() => { ui.genSwap = null; refresh(); }}>Annuler</button>
        <button className="link danger" data-a="gen-remove" onClick={() => genSwap('remove')}>Retirer cet exercice</button>
      </div>
    </div>
  );
}

const VARIATION_HELP = {
  core: 'Le squat, le développé couché, etc. reviennent sous la même forme : plus de pratique sur chaque geste, et des charges recalculées plus souvent. Les accessoires changent.',
  same: 'Séances identiques : fréquence maximale sur chaque exercice, idéal pour progresser vite sur les grands mouvements.',
  varied: 'Chaque séance a ses propres variantes : plus d\'angles différents, mais chaque geste revient moins souvent.',
};

export function Generate() {
  const g = genParams();
  const p = g.p;
  const more = ui.sections.has('gen-more');
  const set = <K extends keyof GenParams>(k: K) => (v: GenParams[K]) => { p[k] = v; refresh(); };
  const togglePrio = (m: MuscleId) => {
    p.priorities = p.priorities.includes(m) ? p.priorities.filter((x) => x !== m) : [...p.priorities, m].slice(-3);
    refresh();
  };
  let preview = null;
  if (g.result) {
    const { program, notes } = g.result;
    const an = analyzeProgram(program, { daysPerWeek: p.days, goal: p.goal === 'strength' ? 'strength' : 'hypertrophy', volumeTarget: p.volume });
    preview = (
      <>
        <h2 id="gen-result" style={{ margin: '18px 0 8px' }}>{program.name}</h2>
        {program.days.map((d, di) => {
          const labels = groupLabels(d.exercises);
          return (
            <section className="card" key={d.id}><div className="row between"><b>{d.name}</b><span className="muted small">~{estimateMinutes(d.exercises)} min</span></div>
              <ul className="gen-list">{d.exercises.map((e, i) => {
                const open = !!ui.genSwap && ui.genSwap.di === di && ui.genSwap.xi === i;
                const def = findDef(e.name);
                return (
                  <li key={e.id} className={open ? 'open' : ''}><span className="lbl-badge">{labels[i]}</span>
                    <span className="grow"><b>{e.name}</b>
                      <span className="muted small"> {e.sets}×{e.repMin}–{e.repMax} · {e.superset ? `superset avec ${labels[i + 1]} · ${mmssRest(e.rest || 0)} de repos après chaque exercice` : i > 0 && d.exercises[i - 1].superset ? `superset avec ${labels[i - 1]} · ${mmssRest(e.rest || 0)}` : mmssRest(e.rest || 0)}</span>
                      <br /><span className="muted small">{e.note}</span>
                      {open && <GenSwapPanel e={e} d={d} />}</span>
                    {!open && <button className="btn sm" data-a="gen-swap-open" data-di={di} data-xi={i} onClick={() => { ui.genSwap = { di, xi: i }; refresh(); }}>Changer</button>}
                  </li>
                );
              })}</ul></section>
          );
        })}
        <div className="card"><div className="muted small" style={{ marginBottom: 6 }}>Volume prévu par muscle (séries/semaine)</div><MuscleBars vol={an.vol} planned volumeTarget={p.volume} /></div>
        <h2 className="sh">Pourquoi ce programme</h2>
        <div className="card"><TipsList items={notes.map((n) => ({ level: n.level || 'info', text: n.text, refs: n.refs }))} /></div>
        <div className="row gap" style={{ marginBottom: 8 }}><button className="btn primary grow" data-a="gen-save" data-use="1" onClick={() => saveGenerated(true)}>Utiliser ce programme</button></div>
        <div className="row gap"><button className="btn grow" onClick={() => saveGenerated(false)}>Enregistrer sans l'activer</button>
          <button className="btn grow" data-a="gen-again" onClick={() => runGenerator(true)}>Autre variante</button></div>
      </>
    );
  }
  return (
    <>
      <button className="link" onClick={() => go('programs')}><Icon name="chevron" size="xs" className="back-chev" /> Mes programmes</button>
      <h1>Crée mon programme</h1>
      <p className="muted small" style={{ marginTop: -6 }}>5 questions, et l'app construit ton programme d'après la recherche. Tu pourras changer n'importe quel exercice ensuite.</p>
      <div className="card gen">
        <div className="lbl">Objectif</div><Chips small value={p.goal} onPick={set('goal')} options={(Object.entries(GOALS) as [GenParams['goal'], { label: string }][]).map(([k, v]) => [k, v.label])} />
        <div className="lbl">Séances par semaine</div><Chips small value={p.days} onPick={set('days')} options={[2, 3, 4, 5, 6].map((n) => [n, String(n)])} />
        <div className="lbl">Durée max par séance</div><Chips small value={p.duration} onPick={set('duration')} options={[[45, '45 min'], [60, '1 h'], [75, '1 h 15'], [90, '1 h 30']]} />
        <div className="lbl">Niveau</div><Chips small value={p.level} onPick={set('level')} options={Object.entries(LEVELS) as [GenParams['level'], string][]} />
        <div className="lbl">Matériel</div><Chips small value={p.equipment} onPick={set('equipment')} options={Object.entries(EQUIP) as [GenParams['equipment'], string][]} />
        <button className="link small" style={{ marginTop: 14 }} data-a="gen-more" aria-expanded={more}
          onClick={() => { more ? ui.sections.delete('gen-more') : ui.sections.add('gen-more'); refresh(); }}>{more ? 'Moins d\'options' : 'Plus d\'options (volume, variation, muscles à prioriser)'}</button>
        {more && <>
        <div className="lbl">Volume par muscle / semaine</div>
        <Chips small value={p.volume} onPick={set('volume')} options={(Object.entries(VOLUME_TARGETS) as [GenParams['volume'], { label: string; range: string }][]).map(([k, v]) => [k, `${v.label} (${v.range})`])} />
        <div className="lbl">Variation entre les séances</div>
        <Chips small value={p.variation || 'core'} onPick={set('variation')} options={Object.entries(VARIATIONS) as [NonNullable<GenParams['variation']>, string][]} />
        <p className="muted small" style={{ margin: '4px 0 0' }}>{VARIATION_HELP[p.variation || 'core']}</p>
        <div className="lbl">Muscles prioritaires <span className="muted">(optionnel)</span></div>
        <div className="chips">{(Object.entries(MUSCLES) as [MuscleId, string][]).filter(([k]) => k !== 'frontdelts').map(([k, v]) => (
          <button key={k} className={`chip sm ${p.priorities.includes(k) ? 'on' : ''}`} aria-pressed={p.priorities.includes(k)} data-a="gen-prio" data-v={k} onClick={() => togglePrio(k)}>{v}</button>
        ))}</div>
        <label className="row check-row"><input type="checkbox" id="gen-trend" checked={p.trend} onChange={(e) => { p.trend = e.target.checked; refresh(); }} /> Privilégier les exercices qui chargent le muscle étiré (au moins aussi efficaces)</label>
        </>}
        <button className="btn primary big" data-a="gen-run" onClick={() => runGenerator(false)}>Créer le programme</button>
      </div>
      {preview}
    </>
  );
}
