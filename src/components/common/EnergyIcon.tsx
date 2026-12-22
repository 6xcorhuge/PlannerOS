// Niveau d'énergie en icônes (remplace les emoji 🔥 / ⚡ — audit ui-ux-pro-max : pas d'emoji comme icône)
import { Flame, Minus, Zap } from 'lucide-react';

export const ENERGY_NAMES: Record<number, string> = { [-1]: 'Recharge', 0: 'Neutre', 1: 'Faible', 2: 'Modéré', 3: 'Élevé' };

export function EnergyIcon({ level, size = 12 }: { level: number; size?: number }) {
  if (level === -1) return <Zap size={size} color="#30D158" fill="#30D158" aria-hidden />;
  if (level <= 0) return <Minus size={size} aria-hidden />;
  return (
    <span className="inline-flex items-center" aria-hidden>
      {Array.from({ length: level }, (_, i) => <Flame key={i} size={size} color="#FF9F0A" fill="#FF9F0A" />)}
    </span>
  );
}
