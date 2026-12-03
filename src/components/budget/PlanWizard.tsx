// Préparer le mois : 5 écrans simples (départ, recettes, fixes, budgets, récap).
import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, Lock, LockOpen, Plus, Sparkles, X } from 'lucide-react';
import { addMonths, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { selectCards, selectCategories, selectMovements, selectPlan, selectPreviousPlan, useBudgetStore } from '@/budget/useBudgetStore';
import { computeMonth, monthTotals } from '@/budget/compute';
import type { Category, MonthPlan, PlanLine } from '@/budget/types';
import { iconFor } from '@/budget/icons';
import { euro, parseAmount } from '@/budget/format';
import { generateId, toLocalDateStr } from '@/lib/dateUtils';
import { useHaptics } from '@/hooks/useHaptics';
import { BottomSheet } from '@/components/sport/BottomSheet';

type Line = PlanLine & { on: boolean; amountText: string };
interface Draft { start: string; overdraft: string; outstanding: Record<string, string>; incomes: Line[]; fixed: Line[]; budgets: Record<string, string>; strict: string[] }

const STEPS = ['Argent de départ', 'Recettes du mois', 'Dépenses fixes', 'Budget par catégorie', 'Récap'];
const txt = (n?: number) => (n ? String(Math.round(n * 100) / 100).replace('.', ',') : '');
const num = (s: string) => parseAmount(s) ?? 0;
const e0 = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`;
const toLine = (l: PlanLine, on = true): Line => ({ ...l, on, amountText: txt(l.amount) });

export function PlanWizard({ month, open, onClose }: { month: string; open: boolean; onClose: () => void }) {
  const accent = useAppStore(s => s.settings.accentColor);
  const { items, savePlan } = useBudgetStore(useShallow(s => ({ items: s.items, savePlan: s.savePlan })));
  const { vibrateLight, vibrateSuccess } = useHaptics();
  const categories = useMemo(() => selectCategories(items), [items]);
  const cards = useMemo(() => selectCards(items).filter(c => c.deferred), [items]);
  const movements = useMemo(() => selectMovements(items), [items]);
  const prevMonth = format(addMonths(parseISO(`${month}-01`), -1), 'yyyy-MM');
  const last = useMemo(() => monthTotals(movements, prevMonth), [movements, prevMonth]);
  const avg3 = useMemo(() => {
    const out: Record<string, number> = {};
    for (let i = 1; i <= 3; i++) {
      const t = monthTotals(movements, format(addMonths(parseISO(`${month}-01`), -i), 'yyyy-MM')).byCat;
      for (const [k, v] of Object.entries(t)) out[k] = (out[k] ?? 0) + v / 3;
    }
    return out;
  }, [movements, month]);

  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft | null>(null);
  const [startHint, setStartHint] = useState<number | null>(null);

  // Ouverture : on repart du plan de ce mois, sinon du dernier plan, sinon du mois dernier
  useEffect(() => {
    if (!open) return;
    setStep(0);
    const current = selectPlan(items, month);
    const prev = selectPreviousPlan(items, month);
    const base = current ?? prev;
    if (prev && !current) {
      const r = computeMonth(prev, movements, toLocalDateStr());
      setStartHint(r.todayIndex > r.daysInMonth ? r.moneyNow : r.projectedEnd);
    } else setStartHint(null);
    const fixed: Line[] = (base?.fixed ?? []).map(l => toLine({ ...l, id: current ? l.id : generateId() }));
    for (const m of last.fixedMs) {
      if (fixed.some(f => f.categoryId === m.categoryId && (f.title?.toLowerCase() === m.title?.toLowerCase() || Math.abs(f.amount - m.amount) < 1))) continue;
      fixed.push(toLine({ id: generateId(), categoryId: m.categoryId!, title: m.title, amount: m.amount, day: Number(m.date.slice(8, 10)) }, !base));
    }
    const incomes: Line[] = base
      ? base.incomes.map(l => toLine({ ...l, id: current ? l.id : generateId() }))
      : categories.filter(c => c.kind === 'income' && last.byCat[c.id]).map(c => toLine({ id: generateId(), categoryId: c.id, amount: Math.round(last.byCat[c.id]) }));
    setD({
      start: txt(current?.startBalance), overdraft: txt(base?.overdraft),
      outstanding: Object.fromEntries(Object.entries(current?.cardOutstanding ?? {}).map(([k, v]) => [k, txt(v)])),
      incomes, fixed,
      budgets: Object.fromEntries(Object.entries(base?.budgets ?? {}).map(([k, v]) => [k, txt(v)])),
      strict: base?.strict ?? [],
    });
  }, [open, month]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return null;
  const set = (p: Partial<Draft>) => setD({ ...d, ...p });
  const incomeTotal = d.incomes.filter(l => l.on).reduce((a, l) => a + num(l.amountText), 0);
  const fixedTotal = d.fixed.filter(l => l.on).reduce((a, l) => a + num(l.amountText), 0);
  const variableTotal = Object.values(d.budgets).reduce((a, v) => a + num(v), 0);
  const savings = incomeTotal - fixedTotal - variableTotal;
  const outstandingTotal = Object.values(d.outstanding).reduce((a, v) => a + num(v), 0);
  const startOk = d.start.trim() !== '' && Number.isFinite(Number(d.start.replace(/\s/g, '').replace(',', '.')));
  const startValue = startOk ? Number(d.start.replace(/\s/g, '').replace(',', '.')) : 0;
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const expenseCats = categories.filter(c => c.kind === 'expense' && !c.hidden);

  const finish = () => {
    const lines = (ls: Line[]) => ls.filter(l => l.on && num(l.amountText) > 0).map(({ on: _on, amountText, ...l }) => ({ ...l, amount: num(amountText), title: l.title?.trim() || undefined }));
    const plan: MonthPlan = {
      month, startBalance: startValue,
      cardOutstanding: Object.fromEntries(Object.entries(d.outstanding).filter(([, v]) => num(v) > 0).map(([k, v]) => [k, num(v)])),
      incomes: lines(d.incomes), fixed: lines(d.fixed),
      budgets: Object.fromEntries(Object.entries(d.budgets).filter(([, v]) => num(v) > 0).map(([k, v]) => [k, num(v)])),
      strict: d.strict, overdraft: num(d.overdraft) || undefined, validatedAt: Date.now(),
    };
    vibrateSuccess();
    savePlan(plan);
    onClose();
  };

  const header = (
    <div className="px-5 pb-3">
      <div className="mb-3 flex gap-1.5">
        {STEPS.map((_, i) => <span key={i} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i <= step ? accent : 'var(--bg-secondary)' }} />)}
      </div>
      <p className="text-[13px] font-semibold first-letter:uppercase" style={{ color: accent }}>{format(parseISO(`${month}-01`), 'MMMM yyyy', { locale: fr })} · {step + 1}/{STEPS.length}</p>
      <h2 className="text-[22px] font-bold" style={{ color: 'var(--text-primary)' }}>{STEPS[step]}</h2>
    </div>
  );

  const canNext = step !== 0 || startOk;
  return (
    <BottomSheet open={open} onClose={onClose} header={header} fixed scroll={false} z={58}>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden scroll-touch px-5 pb-4">
        {step === 0 && (
          <div className="space-y-4">
            <Field label="Solde de ton compte en ce moment" hint={startHint != null ? `Prévu en fin de mois dernier : ${euro(startHint)}` : 'Celui affiché par ta banque (négatif accepté)'}>
              <Amount value={d.start} onChange={v => set({ start: v })} negative autoFocus />
            </Field>
            {cards.map(c => (
              <Field key={c.id} label={`Encours ${c.name}`} hint={`Ce qui sera débité le ${c.debitDay === 'last' ? 'dernier jour du mois' : c.debitDay}`}>
                <Amount value={d.outstanding[c.id] ?? ''} onChange={v => set({ outstanding: { ...d.outstanding, [c.id]: v } })} />
              </Field>
            ))}
            {startOk && (
              <div className="rounded-2xl p-4" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Ton argent réel de départ</p>
                <p className="text-[26px] font-bold tabular-nums" style={{ color: startValue - outstandingTotal < 0 ? '#FF453A' : 'var(--text-primary)' }}>{euro(startValue - outstandingTotal)}</p>
              </div>
            )}
            <Field label="Découvert autorisé (facultatif)">
              <Amount value={d.overdraft} onChange={v => set({ overdraft: v })} />
            </Field>
          </div>
        )}
        {step === 1 && (
          <Lines lines={d.incomes} onChange={incomes => set({ incomes })} categories={categories.filter(c => c.kind === 'income')}
            last={last.byCat} accent={accent} addLabel="Ajouter une recette" dayLabel="Arrive" />
        )}
        {step === 2 && (
          <Lines lines={d.fixed} onChange={fixed => set({ fixed })} categories={categories.filter(c => c.kind === 'expense')}
            accent={accent} addLabel="Ajouter une dépense fixe" dayLabel="Prélevée" checkable />
        )}
        {step === 3 && (
          <div className="space-y-3">
            <div className="sticky top-0 z-10 -mx-5 px-5 pb-2 pt-1" style={{ backgroundColor: 'var(--bg-card)' }}>
              <div className="flex items-baseline justify-between rounded-2xl px-4 py-3" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Reste pour l'épargne</span>
                <span className="text-[19px] font-bold tabular-nums" style={{ color: savings < 0 ? '#FF453A' : '#30D158' }}>{euro(savings)}</span>
              </div>
              <button type="button" onClick={() => { vibrateLight(); set({ budgets: Object.fromEntries(expenseCats.map(c => [c.id, d.budgets[c.id] || txt(Math.round((avg3[c.id] ?? 0) / 10) * 10)])) }); }}
                className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: accent }}>
                <Sparkles size={14} /> Remplir les cases vides avec la moyenne sur 3 mois
              </button>
            </div>
            {expenseCats.map(c => {
              const Icon = iconFor(c.icon);
              const strict = d.strict.includes(c.id);
              return (
                <div key={c.id} className="flex items-center gap-3">
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${c.color}26` }}><Icon size={19} color={c.color} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>{c.name}</p>
                    <p className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Dernier {e0(last.byCat[c.id] ?? 0)} · moy. 3 mois {e0(avg3[c.id] ?? 0)}
                    </p>
                  </div>
                  <button type="button" onClick={() => set({ strict: strict ? d.strict.filter(x => x !== c.id) : [...d.strict, c.id] })}
                    aria-label={strict ? 'Plafond strict' : 'Pas de plafond strict'} className="p-1.5" style={{ color: strict ? '#FF9F0A' : 'var(--text-secondary)', opacity: strict ? 1 : 0.5 }}>
                    {strict ? <Lock size={17} /> : <LockOpen size={17} />}
                  </button>
                  <input value={d.budgets[c.id] ?? ''} onChange={e => set({ budgets: { ...d.budgets, [c.id]: e.target.value.replace(/[^\d,.]/g, '') } })}
                    inputMode="decimal" placeholder="0" aria-label={`Budget ${c.name}`}
                    className="w-20 rounded-xl px-2.5 py-2 text-right text-[15px] font-semibold tabular-nums outline-none" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                </div>
              );
            })}
            <p className="pt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>Le cadenas met un plafond strict : alerte dès 80 % du budget.</p>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-2xl p-4 text-center" style={{ backgroundColor: `${accent}1F` }}>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Ton budget par jour</p>
              <p className="text-[40px] font-bold tabular-nums" style={{ color: accent }}>{euro(variableTotal / days)}</p>
            </div>
            <div className="overflow-hidden rounded-2xl" style={{ backgroundColor: 'var(--bg-secondary)' }}>
              <Recap label="Argent de départ" value={startValue - outstandingTotal} />
              <Recap label="+ Recettes prévues" value={incomeTotal} color="#30D158" />
              <Recap label="− Dépenses fixes" value={-fixedTotal} />
              <Recap label="− Budget variable" value={-variableTotal} />
              <Recap label="= Épargne prévue" value={savings} bold color={savings < 0 ? '#FF453A' : '#30D158'} />
            </div>
            {savings < 0 && <p className="text-sm" style={{ color: '#FF453A' }}>Tes dépenses prévues dépassent tes recettes de {euro(-savings)}. Baisse un budget ou valide quand même.</p>}
          </div>
        )}
      </div>
      <div className="flex flex-shrink-0 gap-2 px-5 pb-safe pt-2" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} className="flex items-center justify-center rounded-2xl px-4" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }} aria-label="Retour">
            <ChevronLeft size={22} />
          </button>
        )}
        <button type="button" disabled={!canNext} onClick={() => { vibrateLight(); if (step < STEPS.length - 1) setStep(step + 1); else finish(); }}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-[16px] font-bold text-white disabled:opacity-40" style={{ backgroundColor: accent }}>
          {step < STEPS.length - 1 ? 'Suivant' : <><Check size={20} strokeWidth={3} /> Valider le plan</>}
        </button>
      </div>
    </BottomSheet>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 px-1 text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>{label}</p>
      {children}
      {hint && <p className="mt-1 px-1 text-xs" style={{ color: 'var(--text-secondary)' }}>{hint}</p>}
    </div>
  );
}

function Amount({ value, onChange, negative, autoFocus }: { value: string; onChange: (v: string) => void; negative?: boolean; autoFocus?: boolean }) {
  return (
    <div className="flex items-center rounded-xl px-4" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <input value={value} autoFocus={autoFocus} inputMode={negative ? 'text' : 'decimal'} placeholder="0"
        onChange={e => onChange(e.target.value.replace(negative ? /[^\d,.\-−]/g : /[^\d,.]/g, '').replace('−', '-'))}
        className="min-w-0 flex-1 bg-transparent py-3 text-[18px] font-semibold tabular-nums outline-none" style={{ color: 'var(--text-primary)' }} />
      <span className="text-[18px] font-semibold" style={{ color: 'var(--text-secondary)' }}>€</span>
    </div>
  );
}

function Recap({ label, value, color, bold }: { label: string; value: number; color?: string; bold?: boolean }) {
  return (
    <div className="flex items-baseline justify-between px-4 py-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
      <span className={`text-[15px] ${bold ? 'font-bold' : ''}`} style={{ color: 'var(--text-primary)' }}>{label}</span>
      <span className={`text-[16px] tabular-nums ${bold ? 'font-bold' : 'font-semibold'}`} style={{ color: color ?? 'var(--text-primary)' }}>{euro(value)}</span>
    </div>
  );
}

function Lines({ lines, onChange, categories, last, accent, addLabel, dayLabel, checkable }: {
  lines: Line[]; onChange: (l: Line[]) => void; categories: Category[]; last?: Record<string, number>; accent: string; addLabel: string; dayLabel: string; checkable?: boolean;
}) {
  const [openPicker, setOpenPicker] = useState<{ id: string; what: 'cat' | 'day' } | null>(null);
  const upd = (id: string, p: Partial<Line>) => onChange(lines.map(l => (l.id === id ? { ...l, ...p } : l)));
  return (
    <div className="space-y-3">
      {lines.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Rien pour l'instant.</p>}
      {lines.map(l => {
        const c = categories.find(k => k.id === l.categoryId) ?? categories[0];
        const Icon = iconFor(c?.icon);
        return (
          <div key={l.id} className="rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-secondary)', opacity: checkable && !l.on ? 0.5 : 1 }}>
            <div className="flex items-center gap-2.5">
              {checkable && (
                <button type="button" onClick={() => upd(l.id, { on: !l.on })} aria-label={l.on ? 'Retirer' : 'Garder'}
                  className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: l.on ? accent : 'transparent', border: l.on ? 'none' : '2px solid var(--text-secondary)' }}>
                  {l.on && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
                </button>
              )}
              <button type="button" onClick={() => setOpenPicker(openPicker?.id === l.id && openPicker.what === 'cat' ? null : { id: l.id, what: 'cat' })}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${c?.color}26` }} aria-label={`Catégorie : ${c?.name}`}>
                <Icon size={18} color={c?.color} />
              </button>
              <input value={l.title ?? ''} onChange={e => upd(l.id, { title: e.target.value })} placeholder={c?.name}
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" style={{ color: 'var(--text-primary)' }} />
              <input value={l.amountText} onChange={e => upd(l.id, { amountText: e.target.value.replace(/[^\d,.]/g, '') })} inputMode="decimal" placeholder="0" aria-label="Montant"
                className="w-20 rounded-lg px-2 py-1.5 text-right text-[15px] font-semibold tabular-nums outline-none" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }} />
              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>€</span>
              <button type="button" onClick={() => onChange(lines.filter(x => x.id !== l.id))} aria-label="Supprimer" className="p-1" style={{ color: 'var(--text-secondary)' }}><X size={16} /></button>
            </div>
            <div className="mt-2 flex items-center justify-between pl-[46px]">
              <button type="button" onClick={() => setOpenPicker(openPicker?.id === l.id && openPicker.what === 'day' ? null : { id: l.id, what: 'day' })}
                className="text-[13px] font-semibold" style={{ color: accent }}>{dayLabel} {l.day ? `le ${l.day}` : 'le …'}</button>
              {last && c && last[c.id] != null && <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>Mois dernier {euro(last[c.id])}</span>}
            </div>
            {openPicker?.id === l.id && openPicker.what === 'day' && (
              <div className="mt-2 grid grid-cols-7 gap-1">
                {Array.from({ length: 31 }, (_, i) => i + 1).map(n => (
                  <button key={n} type="button" onClick={() => { upd(l.id, { day: n }); setOpenPicker(null); }}
                    className="aspect-square rounded-full text-[13px] font-semibold tabular-nums" style={l.day === n ? { backgroundColor: accent, color: '#FFFFFF' } : { color: 'var(--text-primary)' }}>{n}</button>
                ))}
              </div>
            )}
            {openPicker?.id === l.id && openPicker.what === 'cat' && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {categories.filter(k => !k.hidden).map(k => (
                  <button key={k.id} type="button" onClick={() => { upd(l.id, { categoryId: k.id }); setOpenPicker(null); }}
                    className="rounded-full px-2.5 py-1 text-[12px] font-medium" style={k.id === l.categoryId ? { backgroundColor: k.color, color: '#FFFFFF' } : { backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>{k.name}</button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" onClick={() => onChange([...lines, { id: generateId(), categoryId: categories[categories.length - 1]?.id ?? '', amount: 0, amountText: '', on: true }])}
        className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[15px] font-semibold" style={{ backgroundColor: `${accent}1F`, color: accent }}>
        <Plus size={18} /> {addLabel}
      </button>
    </div>
  );
}
