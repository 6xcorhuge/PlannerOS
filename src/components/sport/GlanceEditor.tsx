// Choix des tuiles « coup d'œil » : on glisse-dépose pour réorganiser,
// on pose une tuile sur le banc pour la retirer, on touche une tuile du banc pour l'ajouter.
import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { GLANCE_TILES, tileById, type GlanceCtx } from '@/sport/glance';
import { useHaptics } from '@/hooks/useHaptics';

interface Drag {
  id: string; from: 'shown' | 'bench';
  x: number; y: number; dx: number; dy: number; w: number; h: number;
  started: boolean; sx: number; sy: number;
}
type Target = { kind: 'bench' } | { kind: 'shown'; index: number } | null;

function Tile({ id, ctx, dim, ring }: { id: string; ctx: GlanceCtx; dim?: boolean; ring?: string }) {
  const t = tileById(id);
  if (!t) return null;
  return (
    <div className="h-full rounded-2xl p-3 select-none" style={{
      backgroundColor: 'var(--bg-card)', opacity: dim ? 0.3 : 1,
      boxShadow: ring ? `inset 3px 0 0 ${ring}` : undefined,
    }}>
      <p className="text-[11px] uppercase font-semibold" style={{ color: 'var(--text-secondary)' }}>{t.label}</p>
      <p className="text-lg font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>{t.value(ctx)}</p>
    </div>
  );
}

export function GlanceEditor({ open, onClose, ctx }: { open: boolean; onClose: () => void; ctx: GlanceCtx }) {
  const { accent, code } = useAppStore(useShallow(s => ({ accent: s.settings.accentColor, code: s.settings.syncCode })));
  const { glance, updatePlan } = useSportStore(useShallow(s => ({ glance: s.plan.glance, updatePlan: s.updatePlan })));
  const { vibrateLight, vibrateMedium } = useHaptics();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [target, setTarget] = useState<Target>(null);
  const tileRefs = useRef(new Map<string, HTMLDivElement>());
  const benchRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const shown = glance.filter(id => tileById(id));
  const bench = GLANCE_TILES.map(t => t.id).filter(id => !shown.includes(id));
  const save = (list: string[]) => updatePlan({ glance: list }, code);

  const findTarget = (x: number, y: number, dragId: string): Target => {
    const b = benchRef.current?.getBoundingClientRect();
    if (b && y >= b.top) return { kind: 'bench' };
    const g = gridRef.current?.getBoundingClientRect();
    if (!g || y < g.top - 40) return null;
    const others = shown.filter(id => id !== dragId);
    for (let i = 0; i < others.length; i++) {
      const r = tileRefs.current.get(others[i])?.getBoundingClientRect();
      if (!r) continue;
      if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) return { kind: 'shown', index: i };
    }
    return { kind: 'shown', index: others.length };
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>, id: string, from: 'shown' | 'bench') => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, from, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, started: false });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const started = drag.started || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6;
    if (started && !drag.started) vibrateLight();
    setDrag({ ...drag, x: e.clientX, y: e.clientY, started });
    if (started) setTarget(findTarget(e.clientX, e.clientY, drag.id));
  };
  const onUp = () => {
    if (!drag) return;
    if (!drag.started) {
      if (drag.from === 'bench') { vibrateLight(); save([...shown, drag.id]); } // toucher = ajouter
    } else if (target?.kind === 'bench') {
      if (drag.from === 'shown') { vibrateMedium(); save(shown.filter(id => id !== drag.id)); }
    } else if (target?.kind === 'shown') {
      const list = shown.filter(id => id !== drag.id);
      list.splice(target.index, 0, drag.id);
      vibrateMedium();
      save(list);
    }
    setDrag(null);
    setTarget(null);
  };

  const others = drag?.started ? shown.filter(id => id !== drag.id) : shown;
  const insertBefore = target?.kind === 'shown' ? others[target.index] : undefined;
  const insertAtEnd = target?.kind === 'shown' && target.index >= others.length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 400, damping: 38 }}
          className="fixed inset-0 z-[60] mx-auto flex max-w-md flex-col"
          style={{ backgroundColor: 'var(--bg-app)' }}
        >
          <div className="flex flex-shrink-0 items-center justify-between px-4 pt-safe pt-4 pb-2">
            <h1 className="text-[24px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>Coup d'œil</h1>
            <button type="button" onClick={onClose} className="rounded-full px-4 py-1.5 text-sm font-semibold text-white"
              style={{ backgroundColor: accent }}>OK</button>
          </div>
          <p className="px-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Glisse les tuiles pour les ranger. Pose-les sur le banc pour les retirer.
          </p>

          <div className="flex-1 overflow-y-auto px-4 pt-4">
            <div ref={gridRef} className="grid min-h-[84px] grid-cols-3 gap-2">
              {shown.length === 0 && !drag && (
                <div className="col-span-3 flex h-[76px] items-center justify-center rounded-2xl text-sm"
                  style={{ border: '1.5px dashed var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  Touche une tuile du banc pour l'ajouter
                </div>
              )}
              {shown.map(id => (
                <div key={id} ref={el => { if (el) tileRefs.current.set(id, el); else tileRefs.current.delete(id); }}
                  className="h-[76px] cursor-grab" style={{ touchAction: 'none' }}
                  onPointerDown={e => onDown(e, id, 'shown')} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                  <Tile id={id} ctx={ctx} dim={drag?.started && drag.id === id} ring={insertBefore === id ? accent : undefined} />
                </div>
              ))}
              {insertAtEnd && <div className="h-[76px] rounded-2xl" style={{ border: `1.5px dashed ${accent}` }} />}
            </div>
          </div>

          {/* Le banc */}
          <div ref={benchRef} className="flex-shrink-0 rounded-t-[28px] px-4 pt-3 pb-safe transition-colors"
            style={{
              backgroundColor: target?.kind === 'bench' ? `${accent}26` : 'var(--bg-card)',
              boxShadow: target?.kind === 'bench' ? `inset 0 0 0 2px ${accent}` : undefined,
            }}>
            <p className="pb-2 text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>Banc</p>
            <div className="grid grid-cols-3 gap-2 pb-6">
              {bench.map(id => (
                <div key={id} className="h-[76px] cursor-grab" style={{ touchAction: 'none' }}
                  onPointerDown={e => onDown(e, id, 'bench')} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                  <div className="h-full rounded-2xl" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                    <div className="h-full" style={{ opacity: drag?.started && drag.id === id ? 0.3 : 1 }}>
                      <Tile id={id} ctx={ctx} />
                    </div>
                  </div>
                </div>
              ))}
              {bench.length === 0 && (
                <p className="col-span-3 py-4 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>Tout est affiché.</p>
              )}
            </div>
          </div>

          {/* Tuile qui suit le doigt */}
          {drag?.started && (
            <div className="pointer-events-none fixed z-[70]" style={{
              left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.w, height: drag.h,
              transform: 'scale(1.06)', filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.45))',
            }}>
              <Tile id={drag.id} ctx={ctx} />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
