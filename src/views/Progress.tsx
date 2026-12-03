/* Onglet Progrès : vue d'ensemble (bilan, objectifs, stats) + historique des séances et des exercices. */
import { refresh, ui } from '../state/store';
import { HistoryBody } from './History';
import { StatsBody } from './Stats';

const TABS = [['overview', 'Bilan'], ['sessions', 'Séances'], ['exercises', 'Exercices']] as const;

export function Progress() {
  return (
    <>
      <h1>Progrès</h1>
      <div className="segmented" role="tablist" aria-label="Vue">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" id={`tab-${k}`} aria-selected={ui.histTab === k} aria-controls="progress-panel" data-t={k} className={ui.histTab === k ? 'on' : ''} onClick={() => { ui.histTab = k; ui.exName = null; refresh(); }}>{label}</button>
        ))}
      </div>
      <div role="tabpanel" id="progress-panel" aria-labelledby={`tab-${ui.histTab}`}>{ui.histTab === 'overview' ? <StatsBody /> : <HistoryBody />}</div>
    </>
  );
}
