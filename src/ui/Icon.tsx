/* Icônes SVG (trait), pour remplacer les emojis. */
const PATHS: Record<string, string> = {
  dumbbell: '<path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12" stroke-width="2" stroke-linecap="round"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke-width="2" stroke-linecap="round"/>',
  chart: '<path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  user: '<circle cx="12" cy="8" r="4" stroke-width="2"/><path d="M4 20c1.5-4 5-5 8-5s6.5 1 8 5" stroke-width="2" stroke-linecap="round"/>',
  info: '<circle cx="12" cy="12" r="9" stroke-width="2"/><path d="M12 11v5M12 8h.01" stroke-width="2" stroke-linecap="round"/>',
  check: '<path d="M5 12l4 4 10-10" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  swap: '<path d="M7 7h11l-3-3M17 17H6l3 3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3.2" stroke-linecap="round"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  plus: '<path d="M12 6v12M6 12h12" stroke-width="2.5" stroke-linecap="round"/>',
  minus: '<path d="M6 12h12" stroke-width="2.5" stroke-linecap="round"/>',
  spark: '<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" stroke-width="1.8" stroke-linejoin="round"/>',
  clock: '<circle cx="12" cy="12" r="9" stroke-width="2"/><path d="M12 7v5l3 2" stroke-width="2" stroke-linecap="round"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke-width="2.2" stroke-linecap="round"/>',
  flame: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1 2.5 2 3 0-3-1-5.5.5-8z" stroke-width="1.8" stroke-linejoin="round"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" stroke-width="2" stroke-linecap="round"/>',
  chevron: '<path d="M9 6l6 6-6 6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  pause: '<path d="M4 14h4l2-5 3 10 2-5h5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18z" stroke-width="2" stroke-linejoin="round"/>',
  help: '<circle cx="12" cy="12" r="9" stroke-width="2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" stroke-width="2" stroke-linecap="round"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<circle cx="12" cy="12" r="3" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke-width="2" stroke-linecap="round"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" stroke-width="2" stroke-linecap="round"/>',
  pen: '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10zM13.5 7.5l3 3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 'md', className = '' }: { name: IconName; size?: 'md' | 'sm' | 'xs'; className?: string }) {
  return (
    <svg className={`ic ${size === 'md' ? '' : size} ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      aria-hidden="true" dangerouslySetInnerHTML={{ __html: PATHS[name] }} />
  );
}

/** Mini-courbe de progression. */
export function Spark({ values, w = 60, h = 22 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return <svg width={w} height={h} className="spark" />;
  const lo = Math.min(...values), hi = Math.max(...values);
  const pts = values.map((v, i) => `${((i * w) / (values.length - 1)).toFixed(1)},${(h - 2 - ((v - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
