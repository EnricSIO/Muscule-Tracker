/* Présentation de l'app (affichée à la première visite, puis depuis Profil) et lexique. */
import { useEffect, useRef } from 'react';
import { refresh, state, ui } from '../state/store';
import { Icon, type IconName } from './Icon';

const SEEN_KEY = 'muscu.tour.v1';

type Step = { icon: IconName; title: string; body: string; points?: string[]; demo?: 'sheet' | 'rir' };

/** Trois écrans, chacun montre le vrai élément de l'app. */
const STEPS: Step[] = [
  {
    icon: 'list', title: 'Ta feuille du jour', demo: 'sheet',
    body: 'Tu t\'entraînes, l\'app décide : pour chaque exercice, la charge, les séries et l\'effort à viser. À côté, écrit à la main, ce que le coach a changé depuis la dernière fois.',
    points: ['Touche un exercice pour savoir pourquoi', 'Pressé ? Choisis une durée : la séance est raccourcie intelligemment'],
  },
  {
    icon: 'check', title: 'Pendant la séance', demo: 'rir',
    body: 'Une série à la fois : ajuste la charge et les reps, puis indique combien de reps tu avais encore en réserve (le RIR). La cible est déjà cochée : ne touche que si c\'est différent.',
    points: ['Le repos démarre tout seul, dans la carte de l\'exercice', 'Les charges suivantes s\'ajustent en direct', 'Douleur ou machine prise ? Remplace l\'exercice'],
  },
  {
    icon: 'pen', title: 'Un coach qui s\'adapte',
    body: 'L\'app suit tes séances et ajuste ton programme : chaque changement est expliqué, avec ses sources, et annulable.',
    points: ['Plateau : nouvelle fourchette de reps, puis une variante', 'Fatigue : une semaine de décharge', 'Cycles au choix, objectifs de force, records', 'Compte pour synchroniser tes appareils ; marche hors-ligne', 'Ce guide et un lexique restent dans Profil › Aide'],
  },
];

function Demo({ kind }: { kind: Step['demo'] }) {
  if (kind === 'sheet') {
    return (
      <div className="tour-demo" aria-hidden="true">
        <div className="exrow"><span className="name">Développé couché<span className="verdict v-up">↑ +2,5 kg</span></span><span className="load">72,5<small>kg</small></span><span className="presc"><b>3×6–10</b><br />RIR 2</span></div>
        <div className="exrow"><span className="name">Rowing barre<span className="verdict v-note">nouvelle fourchette</span></span><span className="load">55<small>kg</small></span><span className="presc"><b>3×12–17</b><br />RIR 2</span></div>
      </div>
    );
  }
  if (kind === 'rir') {
    return (
      <div className="tour-demo" aria-hidden="true" style={{ paddingTop: 10 }}>
        <div className="small muted" style={{ fontWeight: 700 }}>Reps en réserve</div>
        <div className="rir has-target">{[0, 1, 2, 3, 4, 5].map((n) => <span key={n} className={`rc ${n === 2 ? 'on' : ''}`} style={{ display: 'grid', placeItems: 'center' }}>{n === 5 ? '5+' : n}{n === 2 && <span className="cible">cible</span>}</span>)}</div>
      </div>
    );
  }
  return null;
}

export function openTour() { ui.tour = 0; refresh(); }

function close() {
  ui.tour = null;
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
  refresh();
}

/** Ouvre la présentation à la première visite (pas pendant une séance). */
export function useFirstVisitTour() {
  useEffect(() => {
    let seen = true;
    try { seen = !!localStorage.getItem(SEEN_KEY); } catch { /* ignore */ }
    if (!seen && !state.active) openTour();
  }, []);
}

/** Garde le focus dans la présentation, Échap pour fermer, et rend le focus à l'élément d'origine. */
function useDialogFocus(ref: React.RefObject<HTMLDivElement | null>, step: number) {
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
      if (ev.key !== 'Tab' || !ref.current) return;
      const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, [ref]);
  // À chaque étape, le titre prend le focus : le lecteur d'écran lit la nouvelle étape
  useEffect(() => { ref.current?.querySelector<HTMLElement>('#tour-title')?.focus(); }, [ref, step]);
}

export function Tour() {
  if (ui.tour === null) return null;
  return <TourDialog step={ui.tour} />;
}

function TourDialog({ step }: { step: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, step);
  const i = Math.min(step, STEPS.length - 1);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  const goTo = (n: number) => { ui.tour = n; refresh(); };
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="tour-title" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet tour" data-step={i} ref={ref}>
        <button className="link small tour-skip" data-a="tour-close" onClick={close}>{last ? 'Fermer' : 'Passer'}</button>
        <div className="tour-step">{i + 1} / {STEPS.length}</div>
        <h2 id="tour-title" tabIndex={-1}>{s.title}</h2>
        <p>{s.body}</p>
        <Demo kind={s.demo} />
        {s.points && <ul className="tour-pts">{s.points.map((x) => <li key={x}><Icon name="check" size="xs" />{x}</li>)}</ul>}
        <div className="tour-dots">{STEPS.map((_, k) => <button key={k} className={k === i ? 'on' : ''} aria-label={`Étape ${k + 1} : ${STEPS[k].title}`} aria-current={k === i ? 'step' : undefined} onClick={() => goTo(k)}><i /></button>)}</div>
        <div className="row gap" style={{ flexWrap: 'nowrap' }}>
          {i > 0 && <button className="btn" onClick={() => goTo(i - 1)}>Retour</button>}
          <button className="btn primary grow" data-a="tour-next" onClick={() => (last ? close() : goTo(i + 1))}>{last ? 'C\'est parti' : 'Suivant'}</button>
        </div>
      </div>
    </div>
  );
}

export const GLOSSARY: [string, string][] = [
  ['RIR', 'Reps in reserve : le nombre de répétitions que tu aurais encore pu faire à la fin de la série. 0 = échec, 2 = tu t\'arrêtes 2 reps avant.'],
  ['Série dure', 'Une série finie à 4 RIR ou moins. C\'est elle qui compte pour le volume : les séries trop faciles stimulent peu le muscle.'],
  ['1RM estimé', 'La charge maximale que tu pourrais soulever une fois, calculée à partir de tes séries (charge, reps et RIR). Sert à suivre ta force sans test max.'],
  ['Volume', 'Le nombre de séries dures par muscle et par semaine. Un muscle travaillé en secondaire compte pour ½ série.'],
  ['Double progression', 'On ajoute des reps jusqu\'au haut de la fourchette, puis on monte la charge et on repart du bas.'],
  ['Décharge', 'Une semaine plus légère (moins de séries, charges réduites) pour évacuer la fatigue accumulée. On revient ensuite plus fort.'],
  ['Plateau', 'Plusieurs semaines sans progrès sur un exercice. L\'app réagit en changeant la fourchette de reps, puis si besoin en passant à une variante de l\'exercice.'],
  ['Superset', 'Deux exercices alternés (A puis B), souvent de muscles différents, pour gagner du temps. Le repos se règle après chaque exercice.'],
  ['Calibration', 'De temps en temps, l\'app te demande d\'aller à l\'échec sur une série d\'isolation pour mesurer si tu estimes bien ton RIR, puis corrige ses calculs.'],
  ['Cycle / périodisation', 'Organiser l\'entraînement en périodes aux objectifs différents. Par blocs : volume, puis force, puis décharge. Ondulatoire : lourd, moyen et léger en alternance. Optionnel : sans cycle, la progression est continue.'],
  ['% du 1RM', 'L\'intensité d\'une charge par rapport à ton 1RM estimé. 80 % ≈ 6 reps avec 2 en réserve. Affiché pour info : la charge exacte suit ton RIR.'],
  ['Polyarticulaire', 'Un exercice qui fait bouger plusieurs articulations (squat, développé, rowing). À l\'inverse, l\'isolation n\'en sollicite qu\'une (curl, élévations).'],
  ['PDC / lest', 'PDC = poids du corps. Sur les tractions, dips ou pompes, la charge saisie est le lest ajouté ; ton poids de corps est pris en compte dans les calculs.'],
];

export function Glossary() {
  return (
    <dl className="glossary">
      {GLOSSARY.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
    </dl>
  );
}
