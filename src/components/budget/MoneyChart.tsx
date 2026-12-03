// Courbe de l'argent sur le mois : trait plein = réel, pointillés = projection.
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { DayPoint } from '@/budget/compute';
import { euro } from '@/budget/format';

const W = 340, H = 150, PAD_T = 14, PAD_B = 20;

export function MoneyChart({ series, accent }: { series: DayPoint[]; accent: string }) {
  if (series.length < 2) return null;
  const values = series.map(p => p.money);
  let min = Math.min(...values, 0), max = Math.max(...values, 0);
  if (max - min < 1) max = min + 1;
  const pad = (max - min) * 0.08; min -= pad; max += pad;
  const x = (i: number) => (i / (series.length - 1)) * W;
  const y = (v: number) => PAD_T + (1 - (v - min) / (max - min)) * (H - PAD_T - PAD_B);
  const lastReal = series.map(p => p.projected).lastIndexOf(false);
  const path = (from: number, to: number) => series.slice(from, to + 1).map((p, k) => `${k ? 'L' : 'M'}${x(from + k).toFixed(1)},${y(p.money).toFixed(1)}`).join('');
  const end = series[series.length - 1];
  const negative = (v: number) => v < 0;

  return (
    <div className="rounded-2xl px-3 pb-2 pt-3" style={{ backgroundColor: 'var(--bg-card)' }}>
      <div className="mb-1 flex items-baseline justify-between px-1">
        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>Mon argent ce mois-ci</span>
        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Fin du mois prévue <b className="tabular-nums" style={{ color: negative(end.money) ? '#FF453A' : 'var(--text-primary)' }}>{euro(end.money)}</b>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Courbe de ton argent sur le mois">
        {min < 0 && max > 0 && <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--text-secondary)" strokeOpacity={0.35} strokeDasharray="2 3" />}
        {lastReal >= 1 && <path d={path(0, lastReal)} fill="none" stroke={accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
        {lastReal < series.length - 1 && (
          <path d={path(Math.max(lastReal, 0), series.length - 1)} fill="none" stroke={accent} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" />
        )}
        {lastReal >= 0 && <circle cx={x(lastReal)} cy={y(series[lastReal].money)} r={4.5} fill={accent} stroke="var(--bg-card)" strokeWidth={2} />}
        <text x={0} y={H - 4} fontSize={10} fill="var(--text-secondary)">{format(parseISO(series[0].date), 'd MMM', { locale: fr })}</text>
        <text x={W} y={H - 4} fontSize={10} fill="var(--text-secondary)" textAnchor="end">{format(parseISO(end.date), 'd MMM', { locale: fr })}</text>
      </svg>
    </div>
  );
}
