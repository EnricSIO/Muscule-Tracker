/* Onglet Progrès : vue d'ensemble (bilan, objectifs, stats) + historique des séances et des exercices. */
import { refresh, ui } from '../state/store';
import { HistoryBody } from './History';
import { StatsBody } from './Stats';

const TABS = [['overview', 'Bilan'], ['sessions', 'Séances'], ['exercises', 'Exercices']] as const;

export function Progress() {
  return (
    <>
      <h1>Progrès</h1>
      <div className="segmented" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" data-t={k} className={ui.histTab === k ? 'on' : ''} onClick={() => { ui.histTab = k; ui.exName = null; refresh(); }}>{label}</button>
        ))}
      </div>
      {ui.histTab === 'overview' ? <StatsBody /> : <HistoryBody />}
    </>
  );
}
