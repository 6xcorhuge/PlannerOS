// Composant partagé d'affichage d'une icône de tâche à partir de son nom
import { TASK_ICONS } from '@/lib/icons';

interface DynamicIconProps {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}

export function DynamicIcon({
  name,
  size = 20,
  color = 'currentColor',
  strokeWidth = 2,
  className,
}: DynamicIconProps) {
  const IconComponent = TASK_ICONS[name] ?? TASK_ICONS.Circle;
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} className={className} />;
}
