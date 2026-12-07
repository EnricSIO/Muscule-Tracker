/* Composants partagés par plusieurs écrans. */
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { MUSCLES, volTarget, volumeZone } from '../engine/science';
import type { MuscleId, Note, Target } from '../engine/types';
import { go, refresh, state, ui } from '../state/store';
import { Icon, type IconName } from './Icon';
import { dateLabel, fmt, refsLine } from '../state/format';

/**
 * Champ de saisie qui garde ce que l'utilisateur tape (ex. « 82, ») pendant qu'il a le focus,
 * et se resynchronise avec la valeur de l'état quand il ne l'a pas.
 */
export function Field({ value, onValue, onDone, selectOnFocus, ...rest }:
  { value: string; onValue: (v: string) => void; onDone?: (v: string) => void; selectOnFocus?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [txt, setTxt] = useState(value);
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(value); }, [value]);
  return (
    <input
      {...rest}
      value={txt}
      onFocus={(e) => { focused.current = true; if (selectOnFocus) { const t = e.target; setTimeout(() => t.select(), 0); } }}
      onBlur={() => { focused.current = false; onDone?.(txt); setTxt(value); }}
      onChange={(e) => { setTxt(e.target.value); onValue(e.target.value); }}
    />
  );
}

/** Nombre affiché avec virgule, vide si nul (ou si `emptyZero`). */
export const numTxt = (v: number | null | undefined, emptyZero = true): string =>
  v === null || v === undefined || (emptyZero && !v) ? '' : String(v).replace('.', ',');

export function Refs({ refs, more = false }: { refs?: string[]; more?: boolean }) {
  if (!refs || !refs.length) return null;
  return (
    <div className="refs">{refsLine(refs)}
      {more && <> <button className="link small" onClick={() => go('science')}>En savoir plus</button></>}
    </div>
  );
}

export function Why({ t }: { t: Pick<Target, 'why' | 'refs'> }) {
  return <div className="why">{t.why}<Refs refs={t.refs} more /></div>;
}

const TIP_TAG = { good: 'bien', warn: 'à revoir', info: 'à noter' } as const;

export function TipsList({ items }: { items: Note[] }) {
  return (
    <ul className="tips">
      {items.map((t, i) => (
        <li key={i} className={t.level || 'info'}>
          <span className="tip-tag">{TIP_TAG[t.level || 'info']}</span>
          <span>{t.text}{t.refs && t.refs.length > 0 && <span className="tip-refs" style={{ display: 'block' }}>{refsLine(t.refs)}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

export function MuscleBars({ vol, planned = false, volumeTarget }: { vol: Record<MuscleId, number>; planned?: boolean; volumeTarget?: typeof state.settings.volumeTarget }) {
  const max = 25;
  const settings = { volumeTarget: volumeTarget || state.settings.volumeTarget };
  const T = volTarget(settings);
  return (
    <>
      <div className="mbars">
        {(Object.keys(MUSCLES) as MuscleId[]).map((m) => {
          const v = vol[m] || 0;
          return (
            <div className="mbar-row" key={m}>
              <span>{MUSCLES[m]}</span>
              <div className="mbar">
                <div className="mbar-zone" style={{ left: `${(T.min / max) * 100}%`, width: `${((T.max - T.min) / max) * 100}%` }} />
                <div className={`mbar-fill ${volumeZone(v, settings)}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />
              </div>
              <span className="num small">{fmt(Math.round(v * 10) / 10)}</span>
            </div>
          );
        })}
      </div>
      <div className="legend"><span><i className="zone-swatch" />Cible {T.label.toLowerCase()} : {T.range} séries/sem.</span>
        <span>{planned ? 'Principal = 1 série, secondaire = ½' : 'Séries dures (RIR ≤ 4)'}</span></div>
    </>
  );
}

export function LineChart({ data, wide = false }: { data: { x: number; y1: number; y2: number }[]; wide?: boolean }) {
  // Sur ordinateur, repère plus large : les textes gardent leur taille au lieu d'être agrandis avec le dessin
  const W = wide ? 720 : 320, H = wide ? 280 : 170, L = 34, R = 8, T = 10, B = 22;
  const xs = data.map((d) => d.x);
  const ys = data.flatMap((d) => [d.y1, d.y2]).filter((v) => v > 0);
  if (!ys.length) return <p className="muted small">Pas de charge enregistrée.</p>;
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(2, (y1 - y0) * 0.12); y0 = Math.max(0, y0 - pad); y1 += pad;
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const sx = (x: number) => L + ((x - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const sy = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const ticks = (wide ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1]).map((f) => y0 + f * (y1 - y0));
  const path = (k: 'y1' | 'y2') => data.filter((d) => d[k] > 0).map((d, i) => `${i ? 'L' : 'M'}${sx(d.x).toFixed(1)},${sy(d[k]).toFixed(1)}`).join(' ');
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Progression">
      {ticks.map((v, i) => (
        <g key={i}><line className="grid" x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} />
          <text className="axis" x={L - 4} y={sy(v) + 3} textAnchor="end">{Math.round(v)}</text></g>
      ))}
      <text className="axis" x={L} y={H - 6}>{dateLabel(x0, { day: 'numeric', month: 'short' })}</text>
      <text className="axis" x={W - R} y={H - 6} textAnchor="end">{dateLabel(x1, { day: 'numeric', month: 'short' })}</text>
      <path className="l2" d={path('y2')} /><path className="l1" d={path('y1')} />
      {data.filter((d) => d.y1 > 0).map((d, i) => <circle key={i} className="d1" cx={sx(d.x)} cy={sy(d.y1)} r={3} />)}
    </svg>
  );
}

export function Chips<K extends string | number>({ value, options, onPick, small = false }:
  { value: K | undefined; options: [K, ReactNode][]; onPick: (k: K) => void; small?: boolean }) {
  return (
    <div className="chips">
      {options.map(([k, label]) => (
        <button key={String(k)} className={`chip ${small ? 'sm' : ''} ${String(value) === String(k) ? 'on' : ''}`} aria-pressed={String(value) === String(k)} onClick={() => onPick(k)}>{label}</button>
      ))}
    </div>
  );
}

export function Card({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <section className={`card ${className}`} style={style}>{children}</section>;
}

/** Bloc repliable : titre + résumé d'une ligne ; le contenu n'apparaît qu'une fois ouvert. */
export function Section({ id, title, sub, children, className = '' }:
  { id: string; /** conservé pour compat, plus affiché */ icon?: IconName; title: ReactNode; sub?: ReactNode; children: ReactNode; className?: string }) {
  const open = ui.sections.has(id);
  const toggle = () => { open ? ui.sections.delete(id) : ui.sections.add(id); refresh(); };
  return (
    <section className={`card section ${open ? 'open' : ''} ${className}`} data-section={id}>
      <button className="section-h" aria-expanded={open} data-a="section" data-id={id} onClick={toggle}>
        <span className="grow"><b>{title}</b>{sub && <span className="muted small">{sub}</span>}</span>
        <Icon name="chevron" size="sm" className="section-chev" />
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}

/** Lien « Pourquoi ? » qui déplie une explication. */
export function More({ id, label = 'Pourquoi ?', children }: { id: string; label?: string; children: ReactNode }) {
  const open = ui.why.has(id);
  return (
    <>
      <button className="link small" aria-expanded={open} onClick={() => { open ? ui.why.delete(id) : ui.why.add(id); refresh(); }}>{open ? 'Masquer' : label}</button>
      {open && <div className="muted small" style={{ marginTop: 6 }}>{children}</div>}
    </>
  );
}

/** Grand écran (ordinateur) : même seuil que le CSS. Se met à jour si la fenêtre change de taille. */
export const WIDE_QUERY = '(min-width: 1024px)';
export function useWide(): boolean {
  const get = () => typeof matchMedia === 'function' && matchMedia(WIDE_QUERY).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(WIDE_QUERY);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}
