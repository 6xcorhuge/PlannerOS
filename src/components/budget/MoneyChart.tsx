// Courbe de l'argent sur le mois : trait plein = réel, pointillés = projection.
// Repères horizontaux discrets (3 à 5, paliers ronds), 0 marqué, découvert autorisé en rouge.
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { DayPoint } from '@/budget/compute';
import { euro } from '@/budget/format';

const W = 340, H = 170, PAD_T = 10, PAD_B = 22, PAD_L = 44;

/** Palier « rond » pour ~4 repères : 50, 100, 200, 250, 500, 1000… */
function niceStep(range: number) {
  const raw = range / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= raw) ?? 10 * pow;
}

const short = (v: number) => {
  const t = Math.round(Math.abs(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return v < 0 ? `−${t}` : t;
};

export function MoneyChart({ series, accent, overdraft }: { series: DayPoint[]; accent: string; overdraft?: number }) {
  if (series.length < 2) return null;
  const showBank = series.some(p => Math.abs(p.bank - p.money) > 1);
  const values = series.flatMap(p => (showBank ? [p.money, p.bank] : [p.money]));
  const limit = overdraft ? -overdraft : null;
  let min = Math.min(...values, 0), max = Math.max(...values, 0);
  if (limit != null && min - limit < (max - min) * 0.4) min = Math.min(min, limit); // montre la limite si elle est proche
  const step = niceStep(Math.max(max - min, 1));
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;
  if (max === min) max = min + step;
  const ticks: number[] = [];
  for (let v = min; v <= max + 1e-6; v += step) ticks.push(Math.round(v));
  const x = (i: number) => PAD_L + (i / (series.length - 1)) * (W - PAD_L - 4);
  const y = (v: number) => PAD_T + (1 - (v - min) / (max - min)) * (H - PAD_T - PAD_B);
  const lastReal = series.map(p => p.projected).lastIndexOf(false);
  const path = (from: number, to: number, key: 'money' | 'bank' = 'money') =>
    series.slice(from, to + 1).map((p, k) => `${k ? 'L' : 'M'}${x(from + k).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const end = series[series.length - 1];
  const labels = series.map((p, i) => ({ p, i })).filter(({ p }) => p.label);

  return (
    <div className="rounded-2xl px-3 pb-2 pt-3" style={{ backgroundColor: 'var(--bg-card)' }}>
      <div className="mb-1 flex items-baseline justify-between gap-2 px-1">
        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>Mon argent réel, jour par jour</span>
        <span className="whitespace-nowrap text-xs" style={{ color: 'var(--text-secondary)' }}>
          Fin du mois <b className="tabular-nums" style={{ color: end.money < 0 ? '#FF453A' : '#30D158' }}>{euro(end.money)}</b>
        </span>
      </div>
      {showBank && (
        <div className="mb-1 flex gap-4 px-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded-full" style={{ backgroundColor: accent }} />argent réel</span>
          <span className="flex items-center gap-1.5"><span className="h-[2px] w-4 rounded-full" style={{ backgroundColor: 'var(--text-secondary)' }} />compte bancaire</span>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Courbe de ton argent sur le mois">
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD_L} x2={W} y1={y(t)} y2={y(t)} stroke="var(--text-secondary)" strokeOpacity={t === 0 ? 0.6 : 0.15} strokeWidth={t === 0 ? 1.2 : 1} />
            <text x={PAD_L - 6} y={y(t) + 3.5} fontSize={10} fill="var(--text-secondary)" textAnchor="end">{short(t)}</text>
          </g>
        ))}
        {limit != null && limit >= min && (
          <g>
            <line x1={PAD_L} x2={W} y1={y(limit)} y2={y(limit)} stroke="#FF453A" strokeOpacity={0.7} strokeDasharray="3 3" />
            <text x={W - 2} y={y(limit) - 4} fontSize={9.5} fill="#FF453A" textAnchor="end">découvert autorisé</text>
          </g>
        )}
        {showBank && (
          <g stroke="var(--text-secondary)" strokeOpacity={0.75} strokeWidth={1.5} fill="none" strokeLinejoin="round">
            {lastReal >= 1 && <path d={path(0, lastReal, 'bank')} />}
            {lastReal < series.length - 1 && <path d={path(Math.max(lastReal, 0), series.length - 1, 'bank')} strokeDasharray="3 4" />}
          </g>
        )}
        {lastReal >= 1 && <path d={path(0, lastReal)} fill="none" stroke={accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
        {lastReal < series.length - 1 && (
          <path d={path(Math.max(lastReal, 0), series.length - 1)} fill="none" stroke={accent} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" />
        )}
        {lastReal >= 0 && <circle cx={x(lastReal)} cy={y(series[lastReal].money)} r={4.5} fill={accent} stroke="var(--bg-card)" strokeWidth={2} />}
        {labels.map(({ p, i }) => (
          <text key={p.date} x={Math.min(x(i), W - 4)} y={Math.max(y(p.money) - 7, 9)} fontSize={9.5} fill="#30D158" textAnchor={x(i) > W - 60 ? 'end' : 'middle'}>
            {p.label} · {format(parseISO(p.date), 'd', { locale: fr })}
          </text>
        ))}
        <text x={PAD_L} y={H - 5} fontSize={10} fill="var(--text-secondary)">{lastReal >= 0 ? "aujourd'hui" : format(parseISO(series[0].date), 'd MMM', { locale: fr })}</text>
        <text x={W - 2} y={H - 5} fontSize={10} fill="var(--text-secondary)" textAnchor="end">{format(parseISO(end.date), 'd MMM', { locale: fr })}</text>
      </svg>
    </div>
  );
}
