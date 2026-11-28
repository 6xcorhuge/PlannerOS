// Composant partagé de résolution dynamique des icônes Lucide
import type { ComponentType } from 'react';
import * as LucideIcons from 'lucide-react';

interface DynamicIconProps {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}

type LucideComponent = ComponentType<{
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}>;

export function DynamicIcon({
  name,
  size = 20,
  color = 'currentColor',
  strokeWidth = 2,
  className,
}: DynamicIconProps) {
  const iconsMap = LucideIcons as unknown as Record<string, LucideComponent | undefined>;
  const IconComponent = iconsMap[name] ?? LucideIcons.Circle;
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} className={className} />;
}
