// Rail vertical de la timeline, dessiné une seule fois derrière les tuiles :
// trait plein, gris pour l'avenir, coloré (couleur d'accent, en dégradé) pour ce qui est passé.
// L'heure actuelle suit le rail dans la colonne des heures ; un fin trait horizontal part du point
// et passe sous les tuiles. Les bulles d'icônes sont opaques : point et trait passent dessous.
//
// Les tuiles indiquent leur créneau avec data-tl-start / data-tl-end (minutes) ; la position de
// « maintenant » est calculée entre le haut et le bas de la tuile en cours, au prorata du temps.
import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { TL_BUBBLE, TL_PAD, TL_RAIL_X, TL_TIME_W } from './timeline';

interface Geo { top: number; bottom: number; nowY: number | null }

const pad = (n: number) => String(n).padStart(2, '0');

export const NowRail = forwardRef<HTMLDivElement, {
  /** Minutes depuis minuit ; null : jour sans « maintenant » (futur) ; Infinity : jour passé */
  nowMinutes: number | null;
  accent: string;
  /** Change quand le contenu de la timeline change (nouvelle mesure) */
  version: unknown;
}>(function NowRail({ nowMinutes, accent, version }, markerRef) {
  const [geo, setGeo] = useState<Geo | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    // On mesure la liste qui contient le rail (son parent direct)
    const el = root.current?.parentElement;
    if (!el) return;
    const measure = () => {
      const base = el.getBoundingClientRect().top;
      const rows = [...el.querySelectorAll<HTMLElement>('[data-tl-start]')].map(n => {
        const r = n.getBoundingClientRect();
        // Le temps d'une tuile court du centre de sa bulle à son bas ; une ligne de temps libre, de haut en bas
        const kind = n.dataset.tlKind;
        const off = kind === 'free' ? 0 : kind === 'line' ? r.height / 2 : 4 + TL_BUBBLE / 2;
        return { y0: r.top - base + off, y1: r.bottom - base, s: Number(n.dataset.tlStart), e: Number(n.dataset.tlEnd) };
      });
      if (!rows.length) { setGeo(null); return; }
      const top = rows[0].y0;
      const bottom = Math.max(top, rows[rows.length - 1].y1 - 4);
      let nowY: number | null = null;
      if (nowMinutes !== null) {
        nowY = top;
        for (const r of rows) {
          if (nowMinutes < r.s) break;
          if (nowMinutes >= r.e) { nowY = Math.max(nowY, Math.min(r.y1, bottom)); continue; }
          nowY = r.y0 + ((Math.min(r.y1, bottom) - r.y0) * (nowMinutes - r.s)) / Math.max(1, r.e - r.s);
          break;
        }
      }
      // L'heure fixe qui croise l'heure actuelle s'efface : c'est l'heure actuelle qui s'affiche à sa place
      el.querySelectorAll<HTMLElement>('[data-tl-label]').forEach(l => {
        const r = l.getBoundingClientRect();
        const c = (r.top + r.bottom) / 2 - base;
        l.style.visibility = nowY !== null && Number.isFinite(nowMinutes) && Math.abs(c - nowY) < 14 ? 'hidden' : '';
      });
      setGeo(g => (g && g.top === top && g.bottom === bottom && g.nowY === nowY ? g : { top, bottom, nowY }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.querySelectorAll('[data-tl-start]').forEach(n => ro.observe(n));
    return () => ro.disconnect();
  }, [nowMinutes, version]);

  if (!geo) return <div ref={root} className="hidden" />;
  const { top, bottom, nowY } = geo;
  const live = nowY !== null && nowMinutes !== null && Number.isFinite(nowMinutes);
  const fill = nowY === null ? 0 : nowY - top;
  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-0" aria-hidden>
      {/* Rail gris (avenir) */}
      <div className="absolute w-[2px] rounded-full" style={{ left: TL_RAIL_X - 1, top, height: bottom - top, backgroundColor: 'var(--text-secondary)', opacity: 0.22 }} />
      {/* Partie passée : dégradé qui s'illumine jusqu'à maintenant */}
      {fill > 0 && (
        <div className="absolute w-[3px] rounded-full transition-[height] duration-700" style={{
          left: TL_RAIL_X - 1.5, top, height: fill,
          background: `linear-gradient(to bottom, ${accent}30, ${accent}B0 70%, ${accent})`,
          boxShadow: live ? `0 0 8px ${accent}80` : undefined,
        }} />
      )}
      {live && (
        <>
          {/* Trait horizontal fin : visible entre les tuiles, caché dessous */}
          <div className="absolute h-[1.5px] transition-[top] duration-700" style={{ left: TL_RAIL_X, right: 8, top: nowY! - 0.75, background: `linear-gradient(to right, ${accent}, ${accent}55)` }} />
          <div className="absolute h-2.5 w-2.5 rounded-full transition-[top] duration-700" style={{
            left: TL_RAIL_X - 5, top: nowY! - 5, backgroundColor: accent, boxShadow: `0 0 0 3px var(--bg-card), 0 0 10px ${accent}`,
          }} />
        </>
      )}
      {/* Repère pour faire défiler jusqu'à maintenant */}
      {nowY !== null && <div ref={markerRef} className="absolute h-px w-px" style={{ top: nowY, left: 0 }} />}
      {live && (
        <span className="absolute z-[2] text-right text-[11px] font-bold tabular-nums transition-[top] duration-700"
          style={{ left: TL_PAD, width: TL_TIME_W, top: nowY! - 8, color: accent }}>
          {pad(Math.floor(nowMinutes! / 60))}:{pad(Math.floor(nowMinutes!) % 60)}
        </span>
      )}
    </div>
  );
});
