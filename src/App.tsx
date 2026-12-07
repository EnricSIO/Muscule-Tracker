/* Racine de l'interface : choisit l'écran selon ui.view. */
import { refreshRirBias } from './state/logic';
import { ui, useStore } from './state/store';
import { unlockAudio } from './state/timer';
import { Nav, TimerBar, Toast } from './ui/Shell';
import { Tour, useFirstVisitTour } from './ui/Tour';
import { Today } from './views/Today';
import { Summary } from './views/Summary';
import { ProgramView } from './views/Program';
import { Generate, Programs } from './views/Programs';
import { Progress } from './views/Progress';
import { More } from './views/More';
import { Science } from './views/Science';
import { Quick } from './views/Quick';

const VIEWS = {
  today: Today, summary: Summary, program: ProgramView, programs: Programs, generate: Generate, quick: Quick,
  progress: Progress, history: Progress, stats: Progress, more: More, science: Science,
} as const;

export function App() {
  useStore(); // se redessine à chaque changement d'état
  refreshRirBias();
  useFirstVisitTour();
  const View = VIEWS[ui.view] || Today;
  return (
    // Le premier toucher prépare l'audio (iOS) pour le signal de fin de repos
    <div onPointerDown={unlockAudio}>
      <main id="app" className={`app v-${ui.view}`}><View /></main>
      <TimerBar />
      <Nav />
      <Toast />
      <Tour />
    </div>
  );
}
