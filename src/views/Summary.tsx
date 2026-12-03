/* Résumé de fin de séance. */
import { computeTarget, findDay, groupLabels, volume } from '../state/logic';
import { go, state, ui } from '../state/store';
import { dateLabel, duration, fmt, setsLabel } from '../state/format';
import { TargetRow, Today } from './Today';

export function Summary() {
  const s = state.sessions.find((x) => x.id === ui.summaryId);
  if (!s) { ui.view = 'today'; return <Today />; }
  const day = findDay(s.dayId);
  const nSets = s.entries.reduce((n, e) => n + e.sets.length, 0);
  const prs = s.prs || [];
  const labels = day ? groupLabels(day.exercises) : [];
  return (
    <>
      <div className="summary-big">Bravo</div>
      <h1 style={{ textAlign: 'center' }}>{s.dayName}</h1>
      <p className="muted" style={{ textAlign: 'center', marginTop: -6 }}>{dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}{s.deload ? ' · décharge' : ''}</p>
      <div className="kpis two">
        <div className="kpi"><div className="v">{duration(s.end - s.date)}</div><div className="k">Durée</div></div>
        <div className="kpi"><div className="v">{nSets}</div><div className="k">Séries</div></div>
        <div className="kpi"><div className="v">{fmt(Math.round(volume(s.entries)))}</div><div className="k">Volume (kg)</div></div>
        <div className="kpi"><div className="v">{prs.length}</div><div className="k">Record{prs.length > 1 ? 's' : ''}</div></div>
      </div>
      {prs.length > 0 && <div className="card">{prs.map((p) => <div className="pr" key={p.name}>Record · {p.name} : {fmt(Math.round(p.value * 10) / 10)} kg (1RM est., avant {fmt(Math.round(p.before * 10) / 10)})</div>)}</div>}
      <div className="card"><ul className="hist-sets" style={{ margin: 0 }}>
        {s.entries.map((e, i) => <li key={i} style={{ border: 0 }}><b>{e.name}</b><span className="muted num">{setsLabel(e.sets)}</span></li>)}
      </ul>{s.notes && <p className="muted small" style={{ marginBottom: 0 }}>{s.notes}</p>}</div>
      {day && <>
        <h2 className="sh">La prochaine fois sur « {day.name} »</h2>
        <div className="exlist">
          {day.exercises.map((ex, i) => <TargetRow key={ex.id} ex={ex} t={computeTarget(ex)} label={labels[i]} k={`s-${ex.id}`} />)}
        </div>
      </>}
      <button className="btn primary big" onClick={() => go('today')}>OK</button>
    </>
  );
}
