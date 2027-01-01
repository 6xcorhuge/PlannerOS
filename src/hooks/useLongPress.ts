// Appui long sur une carte : le doigt qui bouge (défilement, glissement) l'annule ; le clic qui suit est ignoré.
import { useRef } from 'react';

export function useLongPress(run: () => void, ms = 450) {
  const r = useRef({ timer: 0, x: 0, y: 0, fired: false });
  const stop = () => window.clearTimeout(r.current.timer);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      stop();
      Object.assign(r.current, { x: e.clientX, y: e.clientY, fired: false });
      r.current.timer = window.setTimeout(() => { r.current.fired = true; run(); }, ms);
    },
    onPointerMove: (e: React.PointerEvent) => { if (Math.hypot(e.clientX - r.current.x, e.clientY - r.current.y) > 8) stop(); },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => { if (r.current.fired) { e.stopPropagation(); e.preventDefault(); r.current.fired = false; } },
  };
}
