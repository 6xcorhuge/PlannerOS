// Clavier de la séance : gros chiffres, virgule, + et −, case suivante. Marche aussi avec un vrai clavier (iPad).
import { useEffect } from 'react';
import { ArrowRight, Delete, KeyboardOff, Minus, Plus, type LucideIcon } from 'lucide-react';
import { useHaptics } from '@/hooks/useHaptics';
import type { Field, Key } from '@/sport/gym/pad';
import { LIFT, P, S, SOFT } from './kit';

type Act = Key | 'next' | 'close';
const ROWS: (Act | [Act, LucideIcon, string])[] = [
  '1', '2', '3', ['close', KeyboardOff, 'Fermer le clavier'], '4', '5', '6', ['plus', Plus, 'Plus'], '7', '8', '9', ['minus', Minus, 'Moins'], ',', '0', ['del', Delete, 'Effacer'], ['next', ArrowRight, 'Case suivante'],
];

export function Keypad({ field, hint, negative, onKey, onNext, onClose }: { field: Field; hint?: string | null; negative: boolean; onKey: (k: Key) => void; onNext: () => void; onClose: () => void }) {
  const { vibrateLight } = useHaptics();
  const run = (a: Act) => { vibrateLight(); if (a === 'next') onNext(); else if (a === 'close') onClose(); else onKey(a); };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key;
      const a: Act | null = /^\d$/.test(k) ? (k as Act) : k === ',' || k === '.' ? ',' : k === '+' ? 'plus' : k === '-' ? 'minus' : k === 'Backspace' ? 'del' : k === 'Enter' || k === 'Tab' ? 'next' : k === 'Escape' ? 'close' : null;
      if (!a || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      run(a);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  });
  return (
    <div className="px-2.5 pb-safe pt-2.5" style={{ backgroundColor: 'var(--bg-card)', touchAction: 'manipulation' }} role="group" aria-label="Clavier">
      <div className="mx-auto max-w-[32rem]">
        {field === 'kg' && (
          <div className="mb-2 flex min-h-[44px] items-center gap-3">
            <button type="button" aria-pressed={negative} onClick={() => run('sign')} className="min-h-[44px] flex-shrink-0 rounded-xl px-4 text-[15px] font-semibold"
              style={{ backgroundColor: `color-mix(in srgb, var(--accent-color) ${negative ? 42 : 24}%, transparent)`, color: 'var(--accent-ink)' }}>+/−&nbsp;&nbsp;Assistance</button>
            {hint && <span className="text-[13px] leading-tight" style={S}>{hint}</span>}
          </div>
        )}
        <div className="grid grid-cols-4 gap-1.5 pb-2">
          {ROWS.map(r => {
            const [a, Icon, label] = typeof r === 'string' ? [r, null, r] as const : r;
            const off = a === ',' && field !== 'kg';
            return (
              <button key={a} type="button" aria-label={label === ',' ? 'Virgule' : label} disabled={off} onClick={() => run(a)} className="flex h-[50px] items-center justify-center rounded-xl text-[22px] font-semibold active:opacity-60 disabled:opacity-30"
                style={a === 'next' ? { backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' } : { ...(/^\d$/.test(a) ? LIFT : SOFT), ...P }}>
                {Icon ? <Icon size={21} /> : a}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
