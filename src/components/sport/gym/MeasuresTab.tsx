// Carnet › Mesures : la courbe de la mesure choisie et son historique. Le poids de Garmin s'affiche sans être recopié.
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Ruler, Trash2 } from 'lucide-react';
import { toLocalDateStr } from '@/lib/dateUtils';
import { notify } from '@/lib/notice';
import { SwipeToDeleteRow } from '@/components/inbox/SwipeToDeleteRow';
import { useSportStore } from '@/sport/useSportStore';
import { saveMeasures, selectMeasures, useGym } from '@/sport/gym/store';
import { useSportUI } from '@/sport/gym/ui';
import { measureRows, MEASURES, measureText } from '@/sport/gym/measures';
import { SPANS, spanStart, type Span } from '@/sport/progress';
import { LineChart } from './LineChart';
import { MeasuresForm } from './MeasuresForm';
import { CARD, Chip, Empty, H3, P, S, Segment } from './ui';

/** « 29 déc. » ; l'année seulement si c'est plus vieux qu'un an */
export const shortDate = (d: string, today = toLocalDateStr()) => format(parseISO(d), d > `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` ? 'd MMM' : 'd MMM yyyy', { locale: fr });

export function MeasuresTab() {
  const days = selectMeasures(useGym(s => s.items));
  const health = useSportStore(s => s.health);
  const create = useSportUI(s => s.create);
  const [chosen, setChosen] = useState('poids');
  const [span, setSpan] = useState<Span>('3m');
  const [touched, setTouched] = useState<string | null>(null);
  const [form, setForm] = useState<string | null>(null);
  const [swiped, setSwiped] = useState<string | null>(null);
  const today = toLocalDateStr();
  const filled = MEASURES.map(m => ({ m, rows: measureRows(m.id, days, health) })).filter(x => x.rows.length);
  const cur = filled.find(x => x.m.id === chosen) ?? filled[0];
  const sheet = <MeasuresForm date={form ?? (create === 'measures' ? today : null)} onClose={() => { setForm(null); useSportUI.getState().done(); }} />;
  if (!cur) return <><Empty Icon={Ruler} text="Note ton poids ou tes tours pour voir leur courbe." action="Ajouter des mesures" onAction={() => setForm(today)} />{sheet}</>;

  const { m, rows } = cur;
  const start = spanStart(span, today, rows[0].date);
  const shown = rows.filter(r => r.date >= start);
  const found = shown.findIndex(r => r.date === touched), sel = found < 0 ? shown.length - 1 : found;
  const point = shown[sel];
  const remove = (date: string) => notify('Mesure effacée', { Icon: Trash2, undo: saveMeasures(date, { [m.id]: null }) });
  return (
    <div>
      <Segment label="Période" value={span} onChange={setSpan} options={SPANS} />
      <p className="mt-4 flex items-baseline gap-2 px-0.5">
        {point ? <><span className="text-[28px] font-bold tabular-nums leading-tight" style={P}>{measureText(m, point.value)}</span><span className="text-[15px]" style={S}>{shortDate(point.date, today)}</span></>
          : <span className="py-1.5 text-[17px]" style={S}>Rien de noté sur cette période</span>}
      </p>
      <div className="mt-2"><LineChart label={`Courbe : ${m.label}`} points={shown} start={start} end={today} selected={sel} onSelect={i => setTouched(shown[i].date)} tick={v => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} /></div>
      <div data-own-swipe className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="Mesure">
        {filled.map(x => <Chip key={x.m.id} on={x.m.id === m.id} bg={CARD} onClick={() => { setChosen(x.m.id); setTouched(null); }}>{x.m.label}</Chip>)}
      </div>
      <div className="mb-2 mt-5"><H3>Historique</H3></div>
      <div className="overflow-hidden rounded-2xl" style={CARD}>
        {[...rows].reverse().map((r, i) => {
          const line = (
            <button type="button" className="flex min-h-[49px] w-full items-center px-4 text-left" style={{ ...CARD, borderTop: i ? '1px solid var(--border-subtle)' : undefined }}
              {...(r.garmin ? { onClick: () => setForm(r.date) } : {})}>
              <span className="flex-1 text-[16px]" style={P}>{shortDate(r.date, today)}{r.garmin && <span className="ml-2 text-[13px]" style={S}>Garmin</span>}</span>
              <span className="text-[16px] font-bold tabular-nums" style={P}>{measureText(m, r.value)}</span>
            </button>
          );
          return r.garmin ? <div key={r.date}>{line}</div>
            : <SwipeToDeleteRow square key={r.date} id={r.date} openId={swiped} setOpenId={setSwiped} onDelete={() => remove(r.date)} onTap={() => setForm(r.date)}>{line}</SwipeToDeleteRow>;
        })}
      </div>
      {sheet}
    </div>
  );
}
