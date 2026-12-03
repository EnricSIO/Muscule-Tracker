/* Cycles d'entraînement : frise des semaines, bandeau d'accueil, choix du mode (écran Programme). */
import { PHASES, weekSummary, type CyclePos, type WeekDef } from '../engine/cycle';
import { cyclePos, setCycle } from '../state/logic';
import { refresh, science, state } from '../state/store';
import { dateLabel, refsLine } from '../state/format';
import { Section } from './common';

const phaseOf = (w: WeekDef) => (w.phase === 'dup' ? 'dup' : w.phase);
const LABEL = (w: WeekDef) => (w.phase === 'dup' ? 'Ondulatoire' : PHASES[w.phase].label);

/** Frise du cycle : une case par semaine, colorée par phase ; la semaine en cours est encadrée. */
export function CycleBar({ pos, labels = false }: { pos: CyclePos; labels?: boolean }) {
  // Regroupe les semaines consécutives d'une même phase pour les libellés
  const groups: { phase: string; label: string; n: number }[] = [];
  for (const w of pos.weeks) {
    const last = groups[groups.length - 1];
    if (last && last.phase === phaseOf(w)) last.n++;
    else groups.push({ phase: phaseOf(w), label: LABEL(w), n: 1 });
  }
  return (
    <div className="cycle-bar">
      <div className="cycle-weeks">
        {pos.weeks.map((w, k) => (
          <i key={k} className={`ph-${phaseOf(w)} ${k < pos.week ? 'past' : ''} ${k === pos.week ? 'now' : ''}`} title={`Semaine ${k + 1} · ${LABEL(w)}`} />
        ))}
      </div>
      {labels && (
        <div className="cycle-labels">
          {groups.map((g, k) => <span key={k} style={{ flex: g.n }}>{g.n > 1 || g.phase !== 'deload' ? g.label : 'Déch.'}</span>)}
        </div>
      )}
    </div>
  );
}

/** Bandeau de l'accueil : semaine, phase, consignes. */
export function CycleStrip() {
  const pos = cyclePos();
  if (!pos) return null;
  const s = weekSummary(pos.def);
  return (
    <div className="cycle-strip" data-cycle-week={pos.week + 1}>
      <div className="row between" style={{ flexWrap: 'nowrap', gap: 8 }}>
        <span className="small"><b>Semaine {pos.week + 1}/{pos.total}</b> · <span className="accent">{s.label}</span></span>
        <span className="muted small">Cycle {pos.n}</span>
      </div>
      <CycleBar pos={pos} />
      {pos.def.phase === 'deload'
        ? <div className="muted small">{s.desc}</div>
        : <div className="muted small">{s.compound ? `Polyarticulaires : ${s.compound}` : 'Chaque exercice alterne lourd, moyen et léger : l\'intensité du jour est indiquée sur chaque exercice.'}</div>}
    </div>
  );
}

const MODES = [
  ['none', 'Aucun'],
  ['block', 'Par blocs'],
  ['dup', 'Ondulatoire'],
] as const;

const MODE_HELP = {
  none: 'Progression continue : tes fourchettes de reps restent fixes et l\'app monte les charges dès que possible. Les décharges sont proposées quand la fatigue s\'accumule. Simple et efficace, surtout pour l\'hypertrophie.',
  block: 'Des phases qui s\'enchaînent : volume (8–12 reps) pour construire du muscle, puis force (4–6 reps) pour le rendre plus fort, puis une semaine de décharge. En objectif force, un pic (2–4 reps) s\'ajoute avant la décharge. L\'effort monte de semaine en semaine dans chaque phase.',
  dup: 'Chaque exercice alterne lourd (4–6 reps), moyen (ta fourchette) et léger (12–15 reps) d\'une séance à l\'autre. L\'effort monte sur 4 semaines, puis décharge. Chez les pratiquants entraînés, c\'est la forme de périodisation qui donne le plus de force.',
};

/** Choix du cycle et détail des semaines (écran Programme). */
export function CycleSection() {
  if (!science()) return null;
  const c = state.settings.cycle;
  const mode = c ? c.mode : 'none';
  const pos = cyclePos();
  const s = pos ? weekSummary(pos.def) : null;
  const sub = pos && s ? `${c!.mode === 'block' ? 'Par blocs' : 'Ondulatoire'} · semaine ${pos.week + 1}/${pos.total} · ${s.label}` : 'Aucun · progression continue';
  return (
    <Section id="cycle" icon="clock" title="Cycle d'entraînement" sub={sub}>
      <div className="segmented" role="radiogroup" aria-label="Type de cycle" style={{ marginTop: 0 }}>
        {MODES.map(([k, label]) => (
          <button key={k} role="radio" aria-checked={mode === k} data-a="cycle-mode" data-v={k} className={mode === k ? 'on' : ''}
            onClick={() => { if (k !== mode) setCycle(k === 'none' ? null : k); }}>{label}</button>
        ))}
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>{MODE_HELP[mode]}</p>
      {pos && s && (
        <>
          <CycleBar pos={pos} labels />
          <div className="cycle-week">
            <div className="row between"><b>Semaine {pos.week + 1} · {s.label}</b>
              <span className="muted small">depuis le {dateLabel(pos.cycleStart + pos.week * 7 * 864e5, { day: 'numeric', month: 'short' })}</span></div>
            {s.compound && <div className="small"><span className="muted">Polyarticulaires</span> · {s.compound}</div>}
            {s.isolation && <div className="small"><span className="muted">Isolation</span> · {s.isolation}</div>}
            <div className="muted small" style={{ marginTop: 4 }}>{s.desc}</div>
          </div>
          <p className="muted small">Les % du 1RM sont indicatifs : la charge est calculée depuis ton 1RM estimé puis ajustée par le RIR que tu notes, ce qui suit ta forme du jour mieux qu'un pourcentage figé. Le cycle suivant démarre tout seul après la décharge.</p>
          <p className="muted small">{refsLine(['williams2017', 'moesgaard2022', 'helms2018'])}</p>
          <button className="link small" data-a="cycle-restart" onClick={() => {
            if (confirm('Recommencer le cycle à la semaine 1 cette semaine ?')) { setCycle(c!.mode); refresh(); }
          }}>Recommencer à la semaine 1</button>
        </>
      )}
    </Section>
  );
}
