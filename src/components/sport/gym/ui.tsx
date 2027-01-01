// Petites briques communes aux écrans de musculation (Carnet, Entraînement, séance).
import { useMemo, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Search, X, type LucideIcon } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { complement, ink } from '@/lib/contrast';
import { useGym } from '@/sport/gym/store';
import { exoById, exoFromHevy } from '@/sport/gym/catalog';
import type { ExoOf } from '@/sport/gym/calc';
import type { Exo } from '@/sport/gym/types';
import { useSportStore } from '@/sport/useSportStore';
import { ExerciseThumb } from '../ExerciseThumb';

export const P = { color: 'var(--text-primary)' } as const;
export const S = { color: 'var(--text-secondary)' } as const;
export const CARD = { backgroundColor: 'var(--bg-card)' } as const;
export const SOFT = { backgroundColor: 'var(--bg-secondary)' } as const;
/** Posé sur --bg-secondary : bouton d'un cran plus clair (ou plus foncé) */
export const LIFT = { backgroundColor: 'color-mix(in srgb, var(--text-primary) 12%, var(--bg-secondary))' } as const;

/** Exercice d'après son identifiant : catalogue, sur mesure, sinon Hevy */
export function useExoOf(): ExoOf {
  const items = useGym(s => s.items);
  const templates = useSportStore(s => s.templates);
  return useMemo(() => (id, title) => exoById(items, id) ?? exoFromHevy(id, title, templates[id]), [items, templates]);
}
export const imageOf = (e: Exo | null | undefined) => (e?.img ? `/exos/${e.img}.webp` : null);
export function ExoImage({ exo, size = 44, name }: { exo: Exo | null; size?: number; name?: string }) {
  const thumb = useSportStore(s => (exo && !exo.img ? s.templates[exo.id]?.thumb : null));
  return <ExerciseThumb title={exo?.name ?? name ?? '?'} thumb={imageOf(exo) ?? thumb} size={size} />;
}

/** Couleur des routines : la complémentaire de celle de l'app, lisible dans les deux thèmes */
export function useRoutineColor() {
  const { accentColor } = useAppStore(s => s.settings);
  const theme = useAppStore(s => s.settings.themeMode);
  return useMemo(() => { const c = complement(accentColor); return { color: c, text: ink(c), bg: `color-mix(in srgb, ${c} 24%, transparent)` }; }, [accentColor, theme]); // eslint-disable-line react-hooks/exhaustive-deps
}
export function RoutineTag({ name }: { name: string }) {
  const c = useRoutineColor();
  return <span className="min-w-0 truncate rounded-lg px-2 py-0.5 text-[13px] font-semibold" style={{ backgroundColor: c.bg, color: c.text }}>{name}</span>;
}

export function Round({ label, Icon, onClick, color, size = 20 }: { label: string; Icon: LucideIcon; onClick: () => void; color?: string; size?: number }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} onPointerDown={e => e.stopPropagation()}
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full" style={{ ...SOFT, color: color ?? 'var(--text-primary)' }}>
      <Icon size={size} />
    </button>
  );
}
export function Big({ children, onClick, disabled, soft }: { children: ReactNode; onClick: () => void; disabled?: boolean; soft?: boolean }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.98 }} onClick={onClick} disabled={disabled}
      className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full px-5 text-[17px] font-bold disabled:opacity-40"
      style={soft ? { ...SOFT, ...P } : { backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' }}>
      {children}
    </motion.button>
  );
}
export function TextButton({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="min-h-[48px] w-full text-[16px] font-semibold" style={{ color: danger ? 'var(--danger-ink)' : 'var(--accent-ink)' }}>
      {children}
    </button>
  );
}
/** Choix exclusif dans une même barre */
export function Segment<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-2xl p-1" style={SOFT}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className="min-h-[36px] min-w-0 flex-1 rounded-xl px-1 text-[14px] font-semibold tap44"
          style={value === id ? { ...LIFT, ...P } : S}>{text}</button>
      ))}
    </div>
  );
}
export function Chip({ on, children, onClick, bg = SOFT }: { on: boolean; children: ReactNode; onClick: () => void; bg?: { backgroundColor: string } }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="min-h-[44px] flex-shrink-0 rounded-full px-4 text-[15px] font-semibold"
      style={on ? { backgroundColor: 'var(--text-primary)', color: 'var(--bg-app)' } : { ...bg, ...P }}>{children}</button>
  );
}
export function Empty({ Icon, text, action, onAction }: { Icon: LucideIcon; text: string; action: string; onAction: () => void }) {
  return (
    <div className="flex flex-col items-center px-5 pt-[14dvh] text-center">
      <span className="flex h-[72px] w-[72px] items-center justify-center rounded-3xl" style={{ ...CARD, color: 'var(--accent-ink)' }}><Icon size={32} /></span>
      <p className="my-5 max-w-[17rem] text-[17px] leading-snug" style={S}>{text}</p>
      <div className="w-full max-w-sm"><Big onClick={onAction}>{action}</Big></div>
    </div>
  );
}
export function SearchField({ value, onChange, bg = SOFT }: { value: string; onChange: (v: string) => void; bg?: { backgroundColor: string } }) {
  return (
    <div className="flex h-12 items-center gap-2.5 rounded-2xl px-4" style={bg}>
      <Search size={18} style={S} className="flex-shrink-0" />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder="Rechercher" aria-label="Rechercher un exercice" enterKeyHint="search" autoCorrect="off" spellCheck={false}
        className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" style={P} />
      {value && <button type="button" aria-label="Effacer" onClick={() => onChange('')} className="tap44 flex h-7 w-7 items-center justify-center rounded-full" style={LIFT}><X size={14} style={P} /></button>}
    </div>
  );
}
export function Tile({ label, value, note, noteColor }: { label: string; value: string; note?: string; noteColor?: string }) {
  return (
    <div className="min-w-0 rounded-2xl px-3.5 py-3" style={SOFT}>
      <p className="truncate text-[13px]" style={S}>{label}</p>
      <p className="mt-0.5 whitespace-nowrap font-bold tabular-nums" style={{ ...P, fontSize: value.length > 9 ? 17 : 19 }}>{value}</p>
      {note && <p className="text-[13px] font-semibold tabular-nums" style={{ color: noteColor }}>{note}</p>}
    </div>
  );
}
export const H3 = ({ children }: { children: ReactNode }) => <h3 className="px-1 text-[17px] font-bold" style={P}>{children}</h3>;
