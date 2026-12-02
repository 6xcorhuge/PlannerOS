// Liste d'activités à cocher (toutes cochées au départ), avec un nom si on en regroupe plusieurs.
import { useState } from 'react';
import { Check } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import { formatMinutes, workoutStats, type HevyWorkout } from '@/sport/hevy';
import { inferType } from '@/sport/plan';
import { sportMeta } from '@/sport/icons';

const GREEN = '#30D158';

export function ActivityLine({ w, checked, onToggle, pending }: { w: HevyWorkout; checked?: boolean; onToggle?: () => void; pending?: boolean }) {
  const meta = sportMeta(inferType(w));
  const Tag = onToggle ? 'button' : 'div';
  return (
    <Tag {...(onToggle ? { type: 'button' as const, onClick: onToggle } : {})}
      className="flex w-full items-center gap-3 rounded-2xl p-3 text-left" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${GREEN}2E` }}>
        <meta.Icon size={18} color={GREEN} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{w.title || meta.title}</p>
        <p className="truncate text-xs first-letter:uppercase" style={{ color: 'var(--text-secondary)' }}>
          {format(parseISO(w.start_time), 'EEE d MMM · HH:mm', { locale: fr })} · {formatMinutes(workoutStats(w).minutes)}
          {' · '}{w.garmin ? 'Garmin' : 'Hevy'}{pending ? ' · en attente' : ''}
        </p>
      </div>
      {checked !== undefined && (
        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: checked ? GREEN : 'transparent', boxShadow: checked ? 'none' : 'inset 0 0 0 2px var(--text-secondary)' }}>
          {checked && <Check size={15} strokeWidth={3.5} color="#FFFFFF" />}
        </span>
      )}
    </Tag>
  );
}

export function ActivityPicker({ items, defaultTitle, confirmLabel, onConfirm, initial }: {
  items: HevyWorkout[]; defaultTitle: string; confirmLabel: (n: number) => string;
  onConfirm: (ids: string[], title: string) => void; initial?: string[];
}) {
  const accent = useAppStore(s => s.settings.accentColor);
  const [ids, setIds] = useState<string[]>(initial ?? items.map(w => w.id));
  const [title, setTitle] = useState(defaultTitle);
  const toggle = (id: string) => setIds(v => (v.includes(id) ? v.filter(x => x !== id) : [...v, id]));
  return (
    <div className="space-y-2">
      {items.map(w => <ActivityLine key={w.id} w={w} checked={ids.includes(w.id)} onToggle={() => toggle(w.id)} />)}
      {ids.length > 1 && (
        <label className="block pt-1">
          <span className="px-1 text-xs" style={{ color: 'var(--text-secondary)' }}>Nom de la séance regroupée</span>
          <input value={title} onChange={e => setTitle(e.target.value)}
            className="mt-1 w-full rounded-xl px-3 py-3 text-sm outline-none" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
        </label>
      )}
      <button type="button" disabled={!ids.length || (ids.length > 1 && !title.trim())}
        onClick={() => onConfirm(items.filter(w => ids.includes(w.id)).map(w => w.id), title.trim())}
        className="w-full rounded-2xl py-3.5 text-[15px] font-semibold text-white disabled:opacity-40" style={{ backgroundColor: accent }}>
        {confirmLabel(ids.length)}
      </button>
    </div>
  );
}
