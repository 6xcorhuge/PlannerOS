// Pages côte à côte qu'on fait glisser du doigt. Un geste va SOIT sur le côté (changer de page),
// SOIT vers le haut/bas (faire défiler la page) : la direction est choisie au début du geste.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { animate, motion, useMotionValue } from 'framer-motion';

export function SwipePages({ index, onChange, children }: { index: number; onChange: (i: number) => void; children: ReactNode[] }) {
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const n = children.length;
  const state = useRef({ index, onChange, n });
  state.current = { index, onChange, n };

  const width = () => box.current?.clientWidth ?? window.innerWidth;
  const settle = (i: number) => animate(x, -i * width(), { type: 'spring', stiffness: 420, damping: 40 });

  useLayoutEffect(() => { x.set(-index * width()); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void settle(index); }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let sx = 0, sy = 0, lock: 'x' | 'y' | null = null, t0 = 0;
    const start = (e: TouchEvent) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; lock = null; t0 = Date.now(); };
    const move = (e: TouchEvent) => {
      const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (!lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      if (lock !== 'x') return; // défilement vertical normal
      e.preventDefault(); // on bloque le défilement : le geste est horizontal
      const { index: i, n: total } = state.current;
      const edge = (i === 0 && dx > 0) || (i === total - 1 && dx < 0);
      x.set(-i * width() + (edge ? dx * 0.25 : dx));
    };
    const end = (e: TouchEvent) => {
      if (lock !== 'x') return;
      const dx = e.changedTouches[0].clientX - sx;
      const speed = dx / Math.max(1, Date.now() - t0);
      const { index: i, n: total, onChange: go } = state.current;
      const next = dx < -60 || speed < -0.5 ? i + 1 : dx > 60 || speed > 0.5 ? i - 1 : i;
      const target = Math.max(0, Math.min(total - 1, next));
      if (target !== i) go(target); else void settle(i);
      lock = null;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden">
      <motion.div className="flex h-full" style={{ x, width: `${n * 100}%` }}>
        {children.map((c, i) => (
          <div key={i} className="h-full overflow-y-auto overflow-x-hidden scroll-touch pb-safe"
            style={{ width: `${100 / n}%`, overscrollBehavior: 'contain' }} aria-hidden={i !== index}>
            {c}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
