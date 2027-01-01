// Image d'un exercice, en carré arrondi partout : banque livrée avec l'app, image de Hevy, sinon l'initiale sur la couleur d'accent.
import { useEffect, useState, type ReactNode } from 'react';

export function ExerciseThumb({ title, thumb, accent = 'var(--accent-color)', size = 44, fallback }: {
  title: string; thumb?: string | null; accent?: string; size?: number; fallback?: ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [thumb]);
  const radius = Math.round(size * 0.27);
  if (thumb && !broken) {
    return (
      <div className="flex flex-shrink-0 items-center justify-center overflow-hidden" style={{ width: size, height: size, borderRadius: radius, backgroundColor: '#D9EEFA' }}>
        <img src={thumb} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" onError={() => setBroken(true)} />
      </div>
    );
  }
  return (
    <div className="flex flex-shrink-0 items-center justify-center font-bold text-[color:var(--on-accent)]" aria-hidden
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: accent, fontSize: Math.max(13, size * 0.38) }}>
      {fallback ?? title.charAt(0).toUpperCase()}
    </div>
  );
}
