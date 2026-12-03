/* Historique des séances et progression par exercice. */
import { Icon } from '../ui/Icon';
import { exerciseTrend, targetRir, withOffset } from '../engine/science';
import type { Exercise, SetLog } from '../engine/types';
import { bwOffset, deleteSession, entryBest, exHistory, loadLabel, nameOffset, topWeight, volume } from '../state/logic';
import { refresh, state, ui } from '../state/store';
import { dateLabel, duration, fmt, norm, setsLabel } from '../state/format';
import { LineChart } from '../ui/common';

function ExerciseList() {
  const map = new Map<string, { name: string; count: number; best: number; last: number }>();
  for (const s of state.sessions) for (const e of s.entries) {
    const k = norm(e.name);
    const cur = map.get(k) || { name: e.name, count: 0, best: 0, last: 0 };
    cur.count++; cur.best = Math.max(cur.best, entryBest(e)); cur.last = Math.max(cur.last, s.date); cur.name = e.name;
    map.set(k, cur);
  }
  const list = [...map.values()].sort((a, b) => b.last - a.last);
  if (!list.length) return <div className="empty">Pas encore de données.</div>;
  return <>{list.map((x) => (
    <button key={x.name} className="list-btn" onClick={() => { ui.exName = x.name; refresh(); window.scrollTo(0, 0); }}>
      <span>{x.name}<br /><span className="muted small">{x.count} séance{x.count > 1 ? 's' : ''}</span></span>
      <span className="muted small num" style={{ textAlign: 'right' }}>{x.best ? <>1RM est.<br /><b>{loadLabel(x.best, nameOffset(x.name), 0)}</b></> : ''}</span>
    </button>
  ))}</>;
}

function ExerciseDetail({ name }: { name: string }) {
  const pts: { t: number; top: number; rm: number; sets: SetLog[]; deload?: boolean }[] = [];
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) {
    pts.push({ t: s.date, top: topWeight(e), rm: entryBest(e), sets: e.sets, deload: s.deload });
  }
  const best = Math.max(0, ...pts.map((p) => p.rm));
  const bestW = Math.max(0, ...pts.map((p) => p.top));
  const off = nameOffset(name);
  let ex: Exercise | null = null;
  for (const d of state.program.days) for (const x of d.exercises) if (norm(x.name) === norm(name)) ex = ex || x;
  const tr = ex ? exerciseTrend(withOffset(exHistory(ex, { includeDeload: false }), bwOffset(ex)), targetRir(ex, state.settings)) : null;
  const trTxt = tr ? (tr.plateauWeeks ? `Plateau depuis ${tr.plateauWeeks} semaines` : tr.trend === 'up' ? 'En progression' : tr.trend === 'down' ? 'En baisse (fatigue ?)' : 'Stable') : '';
  return (
    <>
      <button className="link" onClick={() => { ui.exName = null; refresh(); }}><Icon name="chevron" size="xs" className="back-chev" /> Tous les exercices</button>
      <h2 style={{ margin: '8px 0 4px', fontSize: 28 }}>{name}</h2>
      <p className="context" style={{ margin: '0 0 6px' }}>{trTxt && <><b>{trTxt}</b> · </>}record 1RM estimé <b>{best ? loadLabel(best, off) : '—'}</b> · charge max <b>{bestW ? (off > 0 ? `PDC + ${fmt(bestW)} kg` : `${fmt(bestW)} kg`) : '—'}</b></p>
      {pts.length >= 2
        ? <div className="card"><LineChart data={pts.map((p) => ({ x: p.t, y1: p.rm - off, y2: p.top }))} />
          <div className="legend"><span><i style={{ color: 'var(--text)' }} />1RM estimé ({off > 0 ? 'kg de lest' : 'kg'})</span><span><i className="dash" style={{ color: 'var(--note)' }} />{off > 0 ? 'Lest le plus lourd de la séance (kg)' : 'Charge la plus lourde de la séance (kg)'}</span></div></div>
        : <p className="muted small">Le graphique apparaît à partir de 2 séances.</p>}
      <div className="card"><ul className="hist-sets" style={{ margin: 0 }}>
        {[...pts].reverse().map((p, i) => <li key={i} style={{ border: 0, padding: '4px 0' }}><span className="muted small">{dateLabel(p.t)}{p.deload ? ' (décharge)' : ''}</span> — <span className="num">{setsLabel(p.sets)}</span></li>)}
      </ul></div>
    </>
  );
}

/** Séances ou exercices (selon ui.histTab), sans titre : affiché dans l'onglet Progrès. */
export function HistoryBody() {
  if (ui.histTab === 'exercises') return ui.exName ? <ExerciseDetail name={ui.exName} /> : <ExerciseList />;
  if (!state.sessions.length) return <div className="empty">Pas encore de séance enregistrée.</div>;
  const list = [...state.sessions].reverse();
  return (
    <>
      {list.map((s) => (
        <details className="card hist-item" key={s.id}>
          <summary><span><b>{s.dayName}</b>{s.deload && <> <span className="badge deload">décharge</span></>}<br />
            <span className="muted small">{dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></span>
            <span className="muted small" style={{ textAlign: 'right' }}><span className="num" style={{ fontSize: 18, color: 'var(--text)' }}>{duration(s.end - s.date)}</span><br />{fmt(Math.round(volume(s.entries)))} kg{(s.prs || []).length ? ' · record' : ''}</span></summary>
          <ul className="hist-sets">{s.entries.map((e, i) => <li key={i}><b>{e.name}</b><span className="muted num">{setsLabel(e.sets)}</span></li>)}</ul>
          {s.notes && <p className="muted small">{s.notes}</p>}
          <button className="link danger" onClick={() => deleteSession(s.id)}>Supprimer cette séance</button>
        </details>
      ))}
    </>
  );
}
