// Sélecteur d'icônes catégorisé avec recherche
import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { DynamicIcon } from '@/components/common/DynamicIcon';

interface IconPickerProps {
  selectedIcon: string;
  accentColor?: string;
  onSelect: (icon: string) => void;
}

const ICON_CATEGORIES: Record<string, string[]> = {
  'Quotidien': [
    'AlarmClock', 'Moon', 'Sun', 'Coffee', 'Utensils', 'UtensilsCrossed',
    'ShoppingCart', 'ShoppingBag', 'Home', 'Bed', 'Bath',
  ],
  'Sport & Santé': [
    'Footprints', 'Dumbbell', 'Bike', 'Waves', 'Wind', 'Heart',
    'Stethoscope', 'Pill', 'Activity', 'Flame',
  ],
  'Travail': [
    'Briefcase', 'Laptop', 'Monitor', 'Phone', 'Video', 'Mail',
    'AtSign', 'FileText', 'Presentation', 'PenLine', 'Code2',
  ],
  'Loisirs': [
    'Music', 'BookOpen', 'Tv', 'Camera', 'Gamepad2', 'Headphones',
    'Film', 'Trophy', 'Gift', 'Star',
  ],
  'Transports': [
    'Car', 'Plane', 'Train', 'Bus',
  ],
  'Nature': [
    'Flower2', 'PawPrint', 'TreePine', 'Leaf', 'Cloud', 'Sparkles',
  ],
  'Divers': [
    'CheckCircle2', 'Zap', 'Wallet', 'Key', 'Bell', 'Bookmark',
    'Tag', 'MapPin', 'Clock',
  ],
};

export function IconPicker({ selectedIcon, accentColor = '#3B82F6', onSelect }: IconPickerProps) {
  const [search, setSearch] = useState('');

  const allIcons = useMemo(() => Object.values(ICON_CATEGORIES).flat(), []);

  const filteredCategories = useMemo(() => {
    if (!search) return ICON_CATEGORIES;

    const searchLower = search.toLowerCase();
    const filtered: Record<string, string[]> = { 'Résultats': [] };

    for (const icon of allIcons) {
      if (icon.toLowerCase().includes(searchLower)) {
        filtered['Résultats'].push(icon);
      }
    }

    return filtered;
  }, [search, allIcons]);

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex items-center gap-2 rounded-xl px-3 py-2"
        style={{ backgroundColor: 'var(--bg-secondary)' }}
      >
        <Search size={16} style={{ color: 'var(--text-secondary)' }} />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher une icône…"
          className="flex-1 bg-transparent text-base outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
      </div>

      <div className="max-h-56 overflow-y-auto scroll-touch space-y-4">
        {Object.entries(filteredCategories).map(([category, icons]) => (
          icons.length > 0 && (
            <div key={category}>
              <h4 className="text-xs font-semibold uppercase mb-2" style={{ color: 'var(--text-secondary)' }}>
                {category}
              </h4>
              <div className="grid grid-cols-6 gap-2">
                {icons.map(icon => {
                  const selected = selectedIcon === icon;
                  return (
                    <motion.button
                      key={icon}
                      type="button"
                      whileTap={{ scale: 0.85 }}
                      onClick={() => onSelect(icon)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: selected ? `${accentColor}24` : 'var(--bg-secondary)',
                        border: selected ? `2px solid ${accentColor}` : '2px solid transparent',
                      }}
                      title={icon}
                    >
                      <DynamicIcon
                        name={icon}
                        size={19}
                        color={selected ? accentColor : 'var(--text-secondary)'}
                      />
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )
        ))}
      </div>
    </div>
  );
}
