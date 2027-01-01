// Courbe commune (exercice, mesures) : un point par séance ou par jour, placé à sa date ; elle va toujours jusqu'à aujourd'hui.
// On touche ou on glisse le doigt : le point le plus proche s'affiche au-dessus (valeur et date), par l'écran qui l'utilise.
import { useLayoutEffect, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useHaptics } from '@/hooks/useHaptics';

export interface LinePoint { date: string; value: number }
const LEFT = 42, TOP = 12, BOTTOM = 24, RIGHT = 12;
const day = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86_400_000;

/** Graduations rondes qui encadrent les valeurs (deux à quatre) ; time : en minutes rondes */
export function niceTicks(lo: number, hi: number, time = false): number[] {
  if (hi - lo < 1e-9) { const pad = Math.max(1, Math.abs(hi) * 0.05); lo -= pad; hi += pad; }
  const raw = (hi - lo) / 2;
  let step: number;
  if (time) step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find(s => s >= raw) ?? Math.ceil(raw / 3600) * 3600;
  else { const p = 10 ** Math.floor(Math.log10(raw)), n = raw / p; step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  const out: number[] = [];
  for (let k = Math.floor(lo / step + 1e-9); k * step < hi + step - 1e-9; k++) out.push(Math.round(k * step * 1e6) / 1e6);
  return out;
}

/** Mois écrits sous la courbe : toujours le mois en cours, puis un sur n en remontant (cinq au plus) */
export function monthLabels(start: string, end: string): { at: string; text: string }[] {
  const a = parseISO(start), b = parseISO(end);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
  const every = [1, 2, 3, 6, 12, 24, 36, 60].find(n => months / n <= 5) ?? 120;
  const out: { at: string; text: string }[] = [];
  for (let i = months - 1; i >= 0; i -= every) {
    const d = new Date(a.getFullYear(), a.getMonth() + i, 1), at = format(d, 'yyyy-MM-dd');
    out.unshift({ at: at < start ? start : at, text: format(d, months > 12 ? 'MMM yy' : 'MMM', { locale: fr }) });
  }
  return out;
}

export function LineChart({ points, start, end, selected, onSelect, tick, time, height = 168, label }: {
  points: LinePoint[]; start: string; end: string; selected: number; onSelect: (i: number) => void; tick: (v: number) => string; time?: boolean; height?: number; label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  const down = useRef(false);
  const { vibrateLight } = useHaptics();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 340));
    setW(el.clientWidth || 340);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vals = points.map(p => p.value);
  const ticks = points.length ? niceTicks(Math.min(...vals), Math.max(...vals), time) : [];
  const lo = ticks[0] ?? 0, hi = ticks[ticks.length - 1] ?? 1;
  const d0 = day(start), d1 = Math.max(d0 + 1, day(end)), bottom = height - BOTTOM;
  const x = (d: string) => LEFT + ((Math.min(d1, Math.max(d0, day(d))) - d0) / (d1 - d0)) * (W - LEFT - RIGHT);
  const y = (v: number) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - TOP);
  const sel = points[selected];
  const pick = (clientX: number) => {
    const px = clientX - (ref.current?.getBoundingClientRect().left ?? 0);
    let best = -1, far = Infinity;
    points.forEach((p, i) => { const d = Math.abs(x(p.date) - px); if (d <= far) { far = d; best = i; } });
    if (best >= 0 && best !== selected) { vibrateLight(); onSelect(best); }
  };
  return (
    <div ref={ref} data-own-swipe className="w-full select-none" style={{ touchAction: 'pan-y' }} role="slider" tabIndex={0} aria-label={label}
      aria-valuemin={0} aria-valuemax={Math.max(0, points.length - 1)} aria-valuenow={Math.max(0, selected)} aria-valuetext={sel ? `${tick(sel.value)}, ${format(parseISO(sel.date), 'd MMMM', { locale: fr })}` : undefined}
      onKeyDown={e => { const i = selected + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0); if (i !== selected && points[i]) onSelect(i); }}
      onPointerDown={e => { down.current = true; pick(e.clientX); }} onPointerMove={e => { if (down.current) pick(e.clientX); }}
      onPointerUp={() => { down.current = false; }} onPointerCancel={() => { down.current = false; }} onPointerLeave={() => { down.current = false; }}>
      <svg width={W} height={height} className="block overflow-visible" aria-hidden>
        {ticks.map(t => (
          <g key={t}>
            <line x1={LEFT} x2={W - RIGHT + 8} y1={y(t)} y2={y(t)} stroke="var(--text-secondary)" strokeOpacity={0.22} />
            <text x={0} y={y(t) + 4} fontSize={12} fill="var(--text-secondary)">{tick(t)}</text>
          </g>
        ))}
        {monthLabels(start, end).map((m, i, all) => {
          const px = x(m.at), last = i === all.length - 1;
          return <text key={m.at} x={last ? Math.min(px, W - 4) : px} y={height - 4} fontSize={12} fill="var(--text-secondary)" textAnchor={last && px > W - 46 ? 'end' : i === 0 && px < LEFT + 8 ? 'start' : 'middle'}>{m.text}</text>;
        })}
        {sel && <line x1={x(sel.date)} x2={x(sel.date)} y1={TOP} y2={bottom} stroke="var(--accent-color)" strokeWidth={1.5} strokeOpacity={0.7} />}
        {points.length > 1 && <polyline points={points.map(p => `${x(p.date)},${y(p.value)}`).join(' ')} fill="none" stroke="var(--accent-color)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
        {/* Beaucoup de points : la ligne suffit */}
        {points.length <= 40 && points.map((p, i) => <circle key={i} cx={x(p.date)} cy={y(p.value)} r={3.2} fill="var(--accent-color)" />)}
        {sel && <><circle cx={x(sel.date)} cy={y(sel.value)} r={10} fill="var(--accent-color)" fillOpacity={0.28} /><circle cx={x(sel.date)} cy={y(sel.value)} r={5} fill="var(--accent-color)" /></>}
      </svg>
    </div>
  );
}

/** Petite courbe d'une ligne, sans axe */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), W = 72, H = 30;
  const pts = values.map((v, i) => `${2 + (i / (values.length - 1)) * (W - 4)},${hi === lo ? H / 2 : H - 3 - ((v - lo) / (hi - lo)) * (H - 6)}`);
  return <svg width={W} height={H} aria-hidden className="flex-shrink-0"><polyline points={pts.join(' ')} fill="none" stroke="var(--success-ink)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
