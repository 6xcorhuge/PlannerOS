// Carnet › Mesures : le corps en un coup d'œil, la courbe de la mesure choisie et son historique.
// Le poids de Garmin s'affiche sans être recopié ; celles d'Apple Santé arrivent par un raccourci (SanteSheet).
import { useState } from 'react';
import { ChevronRight, HeartPulse, Ruler, Trash2 } from 'lucide-react';
import { toLocalDateStr } from '@/lib/dateUtils';
import { notify } from '@/lib/notice';
import { SwipeToDeleteRow } from '@/components/inbox/SwipeToDeleteRow';
import { useSportStore } from '@/sport/useSportStore';
import { saveMeasures, selectMeasures, useGym } from '@/sport/gym/store';
import { useSportUI } from '@/sport/gym/ui';
import { dayValue, measureRows, MEASURES, measureText, monthChange, santeKey, type Measure, type MeasureRow } from '@/sport/gym/measures';
import { SPANS, spanStart, type Span } from '@/sport/progress';
import { LineChart } from './LineChart';
import { MeasuresForm } from './MeasuresForm';
import { SanteSheet, santeAgo, useSante } from './SanteSheet';
import { Chip, Empty, H3, Segment } from './ui';
import { CARD, P, S, shortDate } from './kit';

export function MeasuresTab() {
  const days = selectMeasures(useGym(s => s.items));
  const health = useSportStore(s => s.health);
  const create = useSportUI(s => s.create);
  const [chosen, setChosen] = useState('poids');
  const [span, setSpan] = useState<Span>('3m');
  const [touched, setTouched] = useState<string | null>(null);
  const [form, setForm] = useState<string | null>(null);
  const [swiped, setSwiped] = useState<string | null>(null);
  const [link, setLink] = useState(false);
  const sante = useSante();
  const today = toLocalDateStr();
  const filled = MEASURES.map(m => ({ m, rows: measureRows(m.id, days, health) })).filter(x => x.rows.length);
  const cur = filled.find(x => x.m.id === chosen) ?? filled[0];
  const sheet = <><SanteSheet open={link} onClose={() => setLink(false)} /><MeasuresForm date={form ?? (create === 'measures' ? today : null)} onClose={() => { setForm(null); useSportUI.getState().done(); }} /></>;
  const linkRow = (
    <button type="button" onClick={() => setLink(true)} className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-4 text-left" style={CARD}>
      <HeartPulse size={20} style={{ color: 'var(--accent-ink)' }} className="flex-shrink-0" />
      <span className="flex-1 text-[16px] font-semibold" style={P}>{sante?.at ? 'Apple Santé' : 'Relier Apple Santé'}</span>
      {sante?.at && <span className="text-[14px]" style={S}>{santeAgo(sante.at)}</span>}<ChevronRight size={18} style={S} />
    </button>
  );
  if (!cur) return <><Empty Icon={Ruler} text="Note ton poids ou tes tours pour voir leur courbe." action="Ajouter des mesures" onAction={() => setForm(today)} /><div className="mx-auto mt-4 max-w-sm px-5">{linkRow}</div>{sheet}</>;

  const { m, rows } = cur;
  const start = spanStart(span, today, rows[0].date);
  const shown = rows.filter(r => r.date >= start);
  const found = shown.findIndex(r => r.date === touched), sel = found < 0 ? shown.length - 1 : found;
  const point = shown[sel];
  const fromSante = (date: string) => rows.find(r => r.date === date)?.from === 'Santé';
  const remove = (date: string) => notify('Mesure effacée', { Icon: Trash2, undo: saveMeasures(date, fromSante(date) ? { [santeKey(m.id)]: 0 } : { [m.id]: null }) });
  const body = filled.filter(x => x.m.group === 'Corps'), others = filled.filter(x => x.m.group !== 'Corps');
  // Une seule mesure du corps : la grande valeur suffit, pas besoin de tuiles
  const tiles = body.length > 1, chips = tiles ? others : filled;
  return (
    <div>
      {tiles && <BodyTiles list={body} on={m.id} onPick={id => { setChosen(id); setTouched(null); }} days={days} />}
      <Segment label="Période" value={span} onChange={setSpan} options={SPANS} />
      <p className="mt-4 flex items-baseline gap-2 px-0.5">
        {point ? <><span className="text-[28px] font-bold tabular-nums leading-tight" style={P}>{measureText(m, point.value)}</span><span className="text-[15px]" style={S}>{shortDate(point.date, today)}</span></>
          : <span className="py-1.5 text-[17px]" style={S}>Rien de noté sur cette période</span>}
      </p>
      <div className="mt-2"><LineChart label={`Courbe : ${m.label}`} points={shown} start={start} end={today} selected={sel} onSelect={i => setTouched(shown[i].date)} tick={v => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} /></div>
      {chips.length > 0 && <div data-own-swipe className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="Mesure">
        {chips.map(x => <Chip key={x.m.id} on={x.m.id === m.id} bg={CARD} onClick={() => { setChosen(x.m.id); setTouched(null); }}>{x.m.label}</Chip>)}
      </div>}
      <div className="mt-4">{linkRow}</div>
      <div className="mb-2 mt-5"><H3>Historique</H3></div>
      <div className="overflow-hidden rounded-2xl" style={CARD}>
        {[...rows].reverse().map((r, i) => {
          const line = (
            <button type="button" className="flex min-h-[49px] w-full items-center px-4 text-left" style={{ ...CARD, borderTop: i ? '1px solid var(--border-subtle)' : undefined }}
              {...(r.from === 'Garmin' ? { onClick: () => setForm(r.date) } : {})}>
              <span className="flex-1 text-[16px]" style={P}>{shortDate(r.date, today)}{r.from && <span className="ml-2 text-[13px]" style={S}>{r.from}</span>}</span>
              <span className="text-[16px] font-bold tabular-nums" style={P}>{measureText(m, r.value)}</span>
            </button>
          );
          return r.from === 'Garmin' ? <div key={r.date}>{line}</div>
            : <SwipeToDeleteRow square key={r.date} id={r.date} openId={swiped} setOpenId={setSwiped} onDelete={() => remove(r.date)} onTap={() => setForm(r.date)}>{line}</SwipeToDeleteRow>;
        })}
      </div>
      {sheet}
    </div>
  );
}

/** Poids, masse grasse, masse maigre, IMC : la dernière valeur et son évolution sur un mois. Toucher en montre la courbe */
function BodyTiles({ list, on, onPick, days }: { list: { m: Measure; rows: MeasureRow[] }[]; on: string; onPick: (id: string) => void; days: [string, Record<string, number>][] }) {
  // Dernier jour où l'on connaît le poids et la masse grasse : ce que pèse chaque part
  const at = [...days].reverse().find(([, v]) => dayValue(v, 'poids') && dayValue(v, 'gras'));
  const kg = at ? dayValue(at[1], 'poids')! : 0, fat = at ? (kg * dayValue(at[1], 'gras')!) / 100 : 0;
  const text = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}\u00a0kg`;
  return (
    <div className="mb-4">
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2" role="group" aria-label="Corps">
        {list.map(({ m, rows }) => {
          const c = monthChange(rows), sel = m.id === on;
          return (
            <button key={m.id} type="button" aria-pressed={sel} onClick={() => onPick(m.id)} className="min-w-0 rounded-3xl px-4 py-3 text-left" style={{ ...CARD, boxShadow: sel ? 'inset 0 0 0 2px var(--accent-color)' : undefined, transition: 'box-shadow .2s' }}>
              <span className="block truncate text-[14px]" style={S}>{m.label}</span>
              <span className="mt-0.5 block whitespace-nowrap text-[22px] font-bold leading-tight tabular-nums" style={P}>{measureText(m, rows[rows.length - 1].value)}</span>
              <span className="mt-0.5 block truncate text-[13px] tabular-nums" style={S}>{!c ? '\u00a0' : c.delta ? `${c.delta > 0 ? '+' : '−'}\u00a0${measureText(m, Math.abs(c.delta))} en ${c.days}\u00a0j` : `Stable sur ${c.days}\u00a0j`}</span>
            </button>
          );
        })}
      </div>
      {fat > 0 && (
        <div className="mt-2 rounded-3xl px-4 py-3.5" style={CARD} role="img" aria-label={`Masse grasse ${text(fat)}, hors gras ${text(kg - fat)}`}>
          <span className="flex h-3 gap-1">
            <span className="rounded-full" style={{ width: `${(fat / kg) * 100}%`, backgroundColor: 'var(--accent-color)' }} /><span className="flex-1 rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--text-secondary) 45%, transparent)' }} />
          </span>
          <span className="mt-2 flex justify-between text-[14px]" style={S}><span>Gras <b className="tabular-nums" style={P}>{text(fat)}</b></span><span>Hors gras <b className="tabular-nums" style={P}>{text(kg - fat)}</b></span></span>
        </div>
      )}
    </div>
  );
}
