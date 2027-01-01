// La toile : 6 zones, la période choisie pleine, celle d'avant en pointillé.
import type { Points } from '@/sport/gym/calc';
import type { Zone } from '@/sport/gym/types';

const AXES: [Zone, number][] = [['Dos', -120], ['Pectoraux', -60], ['Tronc', 0], ['Épaules', 60], ['Bras', 120], ['Jambes', 180]];

export function Radar({ now, before, scale, size, labels = false }: { now: Points; before?: Points; scale: number; size: number; labels?: boolean }) {
  const padX = labels ? 76 : 2, padY = labels ? 26 : 2, r = size / 2, cx = r + padX, cy = r * 0.87 + padY;
  const at = (deg: number, k: number) => { const a = (deg * Math.PI) / 180; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k] as const; };
  const shape = (f: (z: Zone) => number) => AXES.map(([z, deg]) => at(deg, f(z)).join(',')).join(' ');
  const of = (p: Points) => shape(z => (scale ? p[z] / scale : 0));
  return (
    <svg width={size + padX * 2} height={size * 0.87 + padY * 2} className="mx-auto block max-w-full" viewBox={`0 0 ${size + padX * 2} ${size * 0.87 + padY * 2}`} role="img"
      aria-label={AXES.map(([z]) => `${z} : ${scale ? Math.round((now[z] / scale) * 100) : 0} %`).join(', ')}>
      {(labels ? [0.25, 0.5, 0.75, 1] : [0.5, 1]).map(k => <polygon key={k} points={shape(() => k)} fill="none" stroke="var(--text-secondary)" strokeOpacity={0.28} />)}
      {AXES.map(([z, deg]) => { const [x, y] = at(deg, 1); return <line key={z} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--text-secondary)" strokeOpacity={0.18} />; })}
      {before && scaleHas(before) && <polygon points={of(before)} fill="none" stroke="var(--text-secondary)" strokeWidth={1.5} strokeDasharray="4 4" />}
      <polygon points={of(now)} fill="var(--accent-color)" fillOpacity={0.35} stroke="var(--accent-color)" strokeWidth={2.5} strokeLinejoin="round" />
      {labels && AXES.map(([z, deg]) => {
        const [x, y] = at(deg, 1), side = deg === 0 ? 'start' : deg === 180 ? 'end' : 'middle';
        return <text key={z} x={x + (deg === 0 ? 8 : deg === 180 ? -8 : 0)} y={y + (deg === 0 || deg === 180 ? 5 : deg < 0 ? -10 : 20)} textAnchor={side} fontSize={14} fontWeight={600} fill="var(--text-primary)">{z}</text>;
      })}
    </svg>
  );
}
const scaleHas = (p: Points) => Object.values(p).some(v => v > 0);
