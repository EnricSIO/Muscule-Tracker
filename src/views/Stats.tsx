/* Stats : bilan de la semaine, objectifs, chiffres clés, volume, assiduité. */
import { Icon } from '../ui/Icon';
import { useState } from 'react';
import { MAJOR_MUSCLES, MUSCLES, plannedVolume, projectGoal, setRir, targetRir, volTarget, volumeByMuscle } from '../engine/science';
import { isNum } from '../engine/util';
import type { Note } from '../engine/types';
import { addGoal, deleteGoal, entryBest, exHistory, findEx, volume } from '../state/logic';
import { refresh, science, state, ui } from '../state/store';
import { DAY, WEEK, dateLabel, dayKey, fmt, norm, num, r1, refShort, startOfWeek } from '../state/format';
import { More, MuscleBars, TipsList } from '../ui/common';

/** Bilan automatique des 7 derniers jours. */
export function weeklyReport(): Note[] {
  const now = Date.now();
  const st = state.settings;
  if (!state.sessions.length) return [];
  const week = state.sessions.filter((s) => s.date >= now - WEEK && !s.deload);
  const items: Note[] = [];
  const target = st.daysPerWeek || 3;
  items.push({ level: week.length >= target ? 'good' : week.length ? 'info' : 'warn', refs: [],
    text: `${week.length} séance${week.length > 1 ? 's' : ''} sur ${target} prévue${target > 1 ? 's' : ''} ces 7 derniers jours.${week.length >= target ? ' Régularité au top' : ''}` });

  if (science() && week.length) {
    const vol = volumeByMuscle(week.flatMap((s) => s.entries), (e) => findEx(e.exId));
    const planned = plannedVolume(state.program, target).vol;
    const relevant = MAJOR_MUSCLES.filter((m) => planned[m] > 0);
    const T = volTarget(st);
    const low = relevant.filter((m) => vol[m] < T.min);
    const high = relevant.filter((m) => vol[m] > T.max + 2);
    if (relevant.length) {
      items.push({ level: low.length ? 'warn' : 'good', refs: st.volumeTarget === 'efficient' ? ['iversen2021', 'pelland2024'] : ['schoenfeld2017vol', 'pelland2024'],
        text: low.length ? `Sous ta cible (${T.range} séries dures) cette semaine : ${low.map((m) => `${MUSCLES[m]} ${r1(vol[m])}`).join(' · ')}.`
          : `Tous les muscles de ton programme sont dans ta cible de ${T.range} séries dures.${high.length ? ` (${high.map((m) => MUSCLES[m]).join(', ')} au-dessus : gains marginaux.)` : ''}` });
    }
    let total = 0; let logged = 0; const diffs: number[] = [];
    for (const s of week) for (const e of s.entries) {
      const ex = findEx(e.exId);
      for (const set of e.sets) {
        if (set.fail) continue; // échec volontaire : pas une erreur de calibrage
        total++;
        if (isNum(set.rir)) { logged++; if (ex) diffs.push(setRir(set, 0) - (isNum(e.q) ? e.q : targetRir(ex, st))); }
      }
    }
    if (total && logged / total < 0.5) {
      items.push({ level: 'info', refs: ['zourdos2016'], text: `RIR noté sur ${Math.round((logged / total) * 100)} % des séries seulement. Plus tu le notes, plus les charges proposées sont justes.` });
    } else if (diffs.length) {
      const d = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      if (d < -0.75) items.push({ level: 'warn', refs: ['robinson2024'], text: `Tu finis en moyenne ${r1(-d)} rep plus près de l'échec que la cible. Ça augmente la fatigue sans gain de force supplémentaire : garde un peu de marge.` });
      else if (d > 1) items.push({ level: 'warn', refs: ['refalo2023'], text: `Tu gardes en moyenne ${r1(d)} rep de marge de plus que la cible. Rapproche-toi de l'échec : c'est là que se fait le stimulus.` });
      else items.push({ level: 'good', refs: ['refalo2023'], text: `Effort bien calibré : en moyenne ${d >= 0 ? '+' : ''}${r1(d)} rep par rapport au RIR cible.` });
    }
  }

  // Progression sur 4 semaines (1RM estimé, meilleure séance de chaque période)
  const changes: { name: string; pct: number }[] = [];
  for (const d of state.program.days) for (const ex of d.exercises) {
    const h = exHistory(ex, { includeDeload: false });
    const best = (a: number, b: number) => Math.max(0, ...h.filter((x) => x.session.date >= a && x.session.date < b).map((x) => entryBest(x.entry)));
    const cur = best(now - 4 * WEEK, now + 1);
    const prev = best(now - 8 * WEEK, now - 4 * WEEK);
    if (cur > 0 && prev > 0) changes.push({ name: ex.name, pct: (cur / prev - 1) * 100 });
  }
  if (changes.length) {
    changes.sort((a, b) => b.pct - a.pct);
    const ups = changes.filter((c) => c.pct >= 1).slice(0, 3);
    const downs = changes.filter((c) => c.pct <= -3);
    if (ups.length) items.push({ level: 'good', refs: [], text: `Sur 4 semaines : ${ups.map((c) => `${c.name} +${r1(c.pct)} %`).join(' · ')} (1RM estimé).` });
    if (downs.length) items.push({ level: 'warn', text: `En baisse sur 4 semaines : ${downs.map((c) => `${c.name} ${r1(c.pct)} %`).join(' · ')}. Sommeil, récupération, ou décharge à prévoir ?`, refs: ['bell2023'] });
    if (!ups.length && !downs.length) items.push({ level: 'info', refs: [], text: 'Performances stables sur 4 semaines.' });
  }
  const prs = week.reduce((n, s) => n + (s.prs || []).length, 0);
  if (prs) items.push({ level: 'good', refs: [], text: `${prs} record${prs > 1 ? 's' : ''} battu${prs > 1 ? 's' : ''} cette semaine.` });
  return items;
}

function goalPoints(name: string) {
  const pts: { t: number; v: number }[] = [];
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name) && !s.deload) {
    const v = entryBest(e); if (v > 0) pts.push({ t: s.date, v });
  }
  return pts;
}

function Goals() {
  const goals = state.settings.goals || [];
  const names = [...new Set(state.program.days.flatMap((d) => d.exercises).filter((ex) => ex.increment > 0 && ex.name).map((ex) => ex.name))];
  const [exName, setExName] = useState(names[0] || '');
  const [target, setTarget] = useState('');
  return (
    <>
      <h2 className="sh">Objectifs</h2>
      <div className="card">
        {!goals.length && <p className="muted small" style={{ marginTop: 0 }}>Fixe un objectif de force (ex. développé couché à 100 kg de 1RM estimé) : l'app projette la date d'atteinte d'après ta progression réelle.</p>}
        {goals.map((g) => {
          const pr = projectGoal(goalPoints(g.name), g.target);
          const pct = Math.min(100, (pr.current / g.target) * 100 || 0);
          let txt: string;
          if (pr.reached) txt = 'Objectif atteint ! Fixe-toi le suivant.';
          else if (pr.notEnough) txt = 'Projection disponible après 3 séances sur au moins 10 jours.';
          else if (pr.stalled) txt = 'Pas de progression sur les 8 dernières semaines : change de variante ou de fourchette de reps pour relancer.';
          else txt = (pr.days || 0) > 365 ? `Plus d'un an au rythme actuel (+${r1(pr.slopePerWeek || 0)} kg/sem.).`
            : `≈ ${dateLabel(pr.eta || 0, { day: 'numeric', month: 'long', year: (pr.days || 0) > 300 ? 'numeric' : undefined })} (dans ${Math.max(1, Math.round((pr.days || 0) / 7))} sem.) · +${r1(pr.slopePerWeek || 0)} kg/sem.`;
          return (
            <div className="goal" key={g.id}>
              <div className="row between"><b>{g.name} → {fmt(g.target)} kg</b>
                <button className="icon-btn danger" aria-label="Supprimer l'objectif" onClick={() => deleteGoal(g.id)}><Icon name="close" size="sm" /></button></div>
              <div className="mbar" style={{ margin: '6px 0' }}><div className="mbar-fill good" style={{ width: `${pct}%` }} /></div>
              <div className="small"><span className="num">{pr.current ? `${r1(pr.current)} kg` : '—'}</span> / {fmt(g.target)} kg (1RM estimé)</div>
              <div className="muted small">{txt}</div>
            </div>
          );
        })}
        {names.length > 0 && (ui.goalForm ? (
          <div className="goal-form">
            <div className="ex-grid" style={{ gridTemplateColumns: '2fr 1fr' }}>
              <label className="field"><span>Exercice</span><select id="goal-ex" value={exName} onChange={(e) => setExName(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
              <label className="field"><span>1RM visé (kg)</span><input id="goal-target" inputMode="decimal" placeholder="ex : 100" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
            </div>
            <div className="row gap" style={{ marginTop: 8 }}>
              <button className="btn sm primary" data-a="goal-add" onClick={() => { if (addGoal(exName || names[0], num(target, 0))) setTarget(''); }}>Ajouter</button>
              <button className="link" onClick={() => { ui.goalForm = false; refresh(); }}>Annuler</button></div>
          </div>
        ) : <button className="link" data-a="goal-form" onClick={() => { ui.goalForm = true; refresh(); }}>+ Ajouter un objectif</button>)}
        {goals.length > 0 && <p className="muted small" style={{ marginBottom: 0 }}>Projection linéaire sur tes 8 dernières semaines. Elle est souvent optimiste à long terme, car la progression ralentit avec l'expérience.</p>}
      </div>
    </>
  );
}

export function StatsBody() {
  const ss = state.sessions;
  const now = Date.now();
  const wk = startOfWeek(now);
  const thisWeek = ss.filter((s) => s.date >= wk).length;
  const weeks = new Set(ss.map((s) => startOfWeek(s.date)));
  let streak = 0; let w = wk;
  if (!weeks.has(w)) w -= WEEK; // la semaine en cours ne casse pas la série
  while (weeks.has(w)) { streak++; w = startOfWeek(w - 3 * DAY); }
  const totalVol = volume(ss.flatMap((s) => s.entries));
  const prCount = ss.reduce((n, s) => n + (s.prs || []).length, 0);
  const vol7 = volumeByMuscle(ss.filter((s) => s.date >= now - WEEK).flatMap((s) => s.entries), (e) => findEx(e.exId));

  const done = new Set(ss.map((s) => dayKey(s.date)));
  const startHeat = wk - 11 * WEEK;
  const bars = [];
  for (let i = 7; i >= 0; i--) {
    const a = wk - i * WEEK, b = a + WEEK;
    bars.push({ t: a, v: volume(ss.filter((s) => s.date >= a && s.date < b).flatMap((s) => s.entries)) });
  }
  const maxV = Math.max(1, ...bars.map((b) => b.v));
  const W = 320, H = 130, bw = W / bars.length;
  const report = weeklyReport();
  return (
    <>
      <p className="context" style={{ margin: '12px 0 0' }}>
        <b>{thisWeek}/{state.settings.daysPerWeek}</b> cette semaine · <b>{streak} semaine{streak > 1 ? 's' : ''}</b> d'affilée · <b>{ss.length}</b> séance{ss.length > 1 ? 's' : ''}{ss.length ? ` depuis le ${dateLabel(ss[0].date, { day: 'numeric', month: 'short' })}` : ''} · <b>{prCount}</b> record{prCount > 1 ? 's' : ''}
      </p>
      {report.length > 0 && <><h2 className="sh">Bilan de la semaine</h2><TipsList items={report} /></>}
      <Goals />
      <h2 className="sh">Séries par muscle · 7 derniers jours</h2>
      <div className="card"><MuscleBars vol={vol7} />
        <div style={{ marginTop: 8 }}><More id="why-vol" label="Pourquoi ces cibles ?">Chaque série en plus rapporte un peu moins que la précédente : ~5 séries par muscle donnent déjà une bonne partie des gains (meilleur rapport efficacité/temps), 10 à 20 donnent plus de croissance au total. Change ta cible dans Profil.
          <br />{refShort('schoenfeld2017vol')} · {refShort('pelland2024')} · {refShort('iversen2021')}</More></div></div>
      <h2 className="sh">Assiduité (12 semaines)</h2>
      <div className="card"><div className="heat">
        {Array.from({ length: 12 }, (_, c) => (
          <div className="heat-col" key={c}>
            {Array.from({ length: 7 }, (_, r) => {
              const t = startHeat + (c * 7 + r) * DAY + 12 * 3600000;
              return <div key={r} className={`heat-cell ${done.has(dayKey(t)) ? 'on' : ''} ${dayKey(t) === dayKey(now) ? 'today' : ''}`}
                style={t > now + DAY ? { opacity: 0.3 } : undefined} title={dateLabel(t)} />;
            })}
          </div>
        ))}
      </div><div className="legend"><span>Lun → Dim, de haut en bas</span></div></div>
      <h2 className="sh">Volume par semaine (kg soulevés)</h2>
      <div className="card"><svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Volume par semaine">
        {bars.map((b, i) => {
          const h = (b.v / maxV) * (H - 34);
          return (
            <g key={i}>
              <rect className={`bar ${i === bars.length - 1 ? 'now' : ''}`} x={i * bw + 4} y={H - 18 - h} width={bw - 8} height={Math.max(h, b.v ? 2 : 0)} rx={1} />
              {b.v > 0 && <text className="axis" x={i * bw + bw / 2} y={H - 22 - h} textAnchor="middle">{b.v >= 1000 ? `${fmt(Math.round(b.v / 100) / 10)}t` : Math.round(b.v)}</text>}
              <text className="axis" x={i * bw + bw / 2} y={H - 5} textAnchor="middle">{dateLabel(b.t, { day: 'numeric', month: 'numeric' })}</text>
            </g>
          );
        })}
      </svg></div>
      <p className="muted small">Volume total : {fmt(Math.round(totalVol))} kg</p>
    </>
  );
}
