/* Résumé de fin de séance. */
import { computeTarget, entryBest, findDay, groupLabels, nameOffset, volume } from '../state/logic';
import { milestonesOf, progressSummary } from '../engine/progress';
import { go, state, ui } from '../state/store';
import { dateLabel, duration, fmt, setsLabel } from '../state/format';
import { TargetRow, Today } from './Today';

export function Summary() {
  const s = state.sessions.find((x) => x.id === ui.summaryId);
  if (!s) { ui.view = 'today'; return <Today />; }
  const day = findDay(s.dayId);
  const nSets = s.entries.reduce((n, e) => n + e.sets.length, 0);
  const prs = s.prs || [];
  const crossed = milestonesOf(progressSummary(state.sessions, { best: entryBest, bodyWeight: state.settings.bodyWeight, now: s.end }).milestones, s.id);
  const labels = day ? groupLabels(day.exercises) : [];
  const changes = day ? day.exercises.map((ex, i) => ({ ex, t: computeTarget(ex), label: labels[i] })) : [];
  return (
    <>
      <div className="done-head">
        <span className="hand">{prs.length ? `${prs.length} record${prs.length > 1 ? 's' : ''} !` : crossed.length ? 'Palier franchi !' : 'Séance faite.'}</span>
        <h1 style={{ marginTop: 6 }}>{s.dayName}</h1>
        <div className="done-line">{dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}{s.deload ? ' · décharge' : ''} · <b>{duration(s.end - s.date)}</b> · <b>{nSets}</b> séries · {fmt(Math.round(volume(s.entries)))} kg soulevés</div>
      </div>
      {prs.length > 0 && (
        <div className="records">
          {prs.map((p) => (
            <div className="record" key={p.name}>
              <div className="ex">{p.name}</div>
              {(() => {
                const off = nameOffset(p.name);
                const v = (x: number) => fmt(Math.round((x - off) * 10) / 10);
                return off > 0
                  ? <div className="ba"><span className="before">+{v(p.before)}</span><span className="after">+{v(p.value)}</span><span className="unit">kg de lest · 1RM estimé</span></div>
                  : <div className="ba"><span className="before">{v(p.before)}</span><span className="after">{v(p.value)}</span><span className="unit">kg · 1RM estimé</span></div>;
              })()}
            </div>
          ))}
        </div>
      )}
      {crossed.length > 0 && (
        <div className="ms-new">
          {crossed.map((m) => <div className="ms-new-row" key={m.id}><span className="hand">Palier franchi</span><b>{m.label}</b></div>)}
        </div>
      )}
      {day && <>
        <h2 className="sh">Ce que je change la prochaine fois</h2>
        <div className="exlist">
          {changes.map(({ ex, t, label }) => <TargetRow key={ex.id} ex={ex} t={t} label={label} k={`s-${ex.id}`} />)}
        </div>
      </>}
      <h2 className="sh">Ce que tu as fait</h2>
      <ul className="hist-sets" style={{ marginTop: 0 }}>
        {s.entries.map((e, i) => <li key={i} style={i === 0 ? { borderTop: 0 } : undefined}><b>{e.name}</b><span className="muted num">{setsLabel(e.sets)}</span></li>)}
      </ul>
      {s.notes && <p className="muted small">{s.notes}</p>}
      <button className="btn primary big" onClick={() => go('today')}>OK</button>
    </>
  );
}
