// Contenu de la feuille « file » du Focus : listes (filtre), suite à réordonner, faites, ajout.
// Toucher une étape la fait maintenant ; la poignée la déplace ; glisser vers la gauche la supprime.
import { useRef } from 'react';
import { animate, AnimatePresence, motion, Reorder, useDragControls, useMotionValue, useTransform } from 'framer-motion';
import { Check, Layers, Plus, Trash2 } from 'lucide-react';
import { ink, onColor } from '@/lib/contrast';
import { fmtMs, type QueueItem } from '@/lib/queue';
import { useHaptics } from '@/hooks/useHaptics';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import type { FocusQueue, Where } from './useFocusQueue';

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;
const WHERE: [Where, string][] = [['now', 'Maintenant'], ['next', 'Juste après'], ['end', 'À la fin']];

export function QueueSheet({ q, filters }: { q: FocusQueue; filters: boolean }) {
  const { vibrateLight } = useHaptics();
  const chips = [{ id: null as string | null, name: 'Tout', icon: null as string | null, color: '' }, ...q.lists.map(l => ({ id: l.id as string | null, name: l.title, icon: l.icon as string | null, color: l.color }))];
  return (
    <div className="flex h-full flex-col">
      {filters && q.lists.length > 1 && (
        <div className="no-scrollbar flex flex-shrink-0 gap-1.5 overflow-x-auto px-5 pb-2" data-own-swipe>
          {chips.map(c => {
            const on = q.active === c.id;
            return (
              <motion.button key={c.id ?? 'tout'} type="button" layout transition={SPRING} aria-label={c.name} aria-pressed={on} onClick={() => { vibrateLight(); q.setFilter(c.id); }}
                className="flex h-11 min-w-11 flex-shrink-0 items-center justify-center gap-[7px] px-3 text-[15px] font-semibold"
                style={{ borderRadius: 22, backgroundColor: on ? 'var(--bg-secondary)' : 'transparent', color: 'var(--text-primary)', transition: 'background-color .25s' }}>
                <motion.span layout="position" transition={SPRING} className="flex" style={{ color: c.icon ? ink(c.color) : 'inherit' }}>{c.icon ? <DynamicIcon name={c.icon} size={19} /> : <Layers size={19} />}</motion.span>
                {on && <motion.span layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-[170px] truncate">{c.name}</motion.span>}
              </motion.button>
            );
          })}
        </div>
      )}
      <div className="scroll-touch min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5">
        <Reorder.Group axis="y" values={q.rest} onReorder={q.setRest}>
          <AnimatePresence initial={false}>
            {q.rest.map(x => <Row key={x.sub.id} x={x} onDrop={q.commitOrder} onNow={() => q.move(x.sub.id, 'now')} onRemove={() => q.remove(x)} />)}
          </AnimatePresence>
        </Reorder.Group>
        {q.doneSteps.length > 0 && (
          <div className="mt-3 pb-4">
            <AnimatePresence initial={false}>
              {q.doneSteps.map(({ task, sub }) => (
                <motion.button key={sub.id} layout="position" type="button" onClick={() => void q.uncheck(task, sub.id)} aria-label={`Décocher ${sub.title}`} transition={SPRING}
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex h-12 w-full items-center gap-3.5 text-left">
                  <span className="flex h-[23px] w-[23px] flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: task.color }}><Check size={14} color={onColor(task.color)} strokeWidth={3.2} /></span>
                  <span className="min-w-0 flex-1 truncate text-[17px] line-through" style={{ color: 'var(--text-secondary)' }}>{sub.title}</span>
                  {(sub.timeMs ?? 0) >= 60000 && <span className="flex-shrink-0 text-[15px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtMs(sub.timeMs!)}</span>}
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
      {q.target && (
        <form className="flex-shrink-0 px-5 pt-2" style={{ paddingBottom: 'max(12px, calc(var(--bar-bottom) - var(--kb, 0px)))' }} onSubmit={e => { e.preventDefault(); void q.add(); }}>
          <AnimatePresence initial={false}>
            {q.draft.trim() && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 52 }} exit={{ opacity: 0, height: 0 }} transition={SPRING} className="flex items-start gap-1 overflow-hidden">
                {WHERE.map(([w, name]) => (
                  <button key={w} type="button" aria-pressed={q.where === w} onPointerDown={e => e.preventDefault()} onClick={() => q.setWhere(w)} className="h-11 rounded-full px-3.5 text-[15px] font-semibold"
                    style={{ backgroundColor: q.where === w ? 'var(--bg-secondary)' : 'transparent', color: q.where === w ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{name}</button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex h-[52px] items-center rounded-full pl-5 pr-1" style={{ backgroundColor: 'var(--bg-secondary)' }}>
            <input value={q.draft} onChange={e => q.setDraft(e.target.value)} placeholder="Ajouter" aria-label="Ajouter une étape" enterKeyHint="done"
              className="h-11 min-w-0 flex-1 bg-transparent text-[17px] outline-none" style={{ color: 'var(--text-primary)' }} />
            <motion.button type="submit" whileTap={{ scale: 1.15 }} aria-label="Ajouter" onPointerDown={e => e.preventDefault()} className="flex h-11 w-11 items-center justify-center" style={{ color: 'var(--text-primary)' }}><Plus size={23} strokeWidth={2.2} /></motion.button>
          </div>
        </form>
      )}
    </div>
  );
}

const OPEN = -76;
function Row({ x, onDrop, onNow, onRemove }: { x: QueueItem; onDrop: () => void; onNow: () => void; onRemove: () => void }) {
  const controls = useDragControls();
  const slide = useMotionValue(0);
  const bin = useTransform(slide, [OPEN, -20, 0], [1, 0.4, 0]);
  const moved = useRef(0);
  const settle = (to: number) => { animate(slide, to, SPRING); };
  return (
    <Reorder.Item value={x} dragListener={false} dragControls={controls} onDragEnd={onDrop} className="relative list-none" transition={SPRING}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}
      whileDrag={{ scale: 1.03, zIndex: 5 }}>
      <motion.button type="button" onClick={onRemove} aria-label={`Supprimer ${x.sub.title}`} className="absolute right-0 top-1/2 -mt-6 flex h-12 w-12 items-center justify-center rounded-full"
        style={{ opacity: bin, scale: bin, backgroundColor: 'var(--danger-bg)', color: '#FFFFFF' }} onFocus={() => settle(OPEN)}><Trash2 size={20} /></motion.button>
      <motion.div drag="x" dragDirectionLock dragConstraints={{ left: OPEN, right: 0 }} dragElastic={{ left: 0.15, right: 0 }} dragMomentum={false}
        onDragEnd={(_, i) => { moved.current = Date.now(); settle(slide.get() < OPEN / 2 || i.velocity.x < -400 ? OPEN : 0); }}
        className="relative flex h-[60px] items-center" style={{ x: slide, backgroundColor: 'var(--bg-card)', touchAction: 'pan-y' }}>
        <button type="button" onClick={() => { if (Date.now() - moved.current < 250) return; if (slide.get() < -10) settle(0); else onNow(); }} className="flex h-full min-w-0 flex-1 items-center gap-3.5 text-left" aria-label={`Faire maintenant : ${x.sub.title}`}>
          <span className="flex w-[23px] flex-shrink-0 justify-center" style={{ color: ink(x.task.color) }}><DynamicIcon name={x.task.icon} size={23} strokeWidth={1.9} /></span>
          <span className="min-w-0 flex-1 truncate text-[17px]" style={{ color: 'var(--text-primary)' }}>{x.sub.title}</span>
          {(x.sub.timeMs ?? 0) >= 60000 && <span className="flex-shrink-0 text-[15px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtMs(x.sub.timeMs!)}</span>}
        </button>
        <span onPointerDown={e => { e.preventDefault(); e.stopPropagation(); controls.start(e); }} className="-mr-2 flex h-full w-12 flex-shrink-0 cursor-grab items-center justify-center"
          style={{ touchAction: 'none', color: 'var(--text-secondary)' }} aria-label="Déplacer" role="button">
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 9h14M5 15h14" /></svg>
        </span>
      </motion.div>
    </Reorder.Item>
  );
}
