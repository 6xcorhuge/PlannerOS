// Toutes les données calculées de l'onglet Budget pour un mois, partagées par les vues et les feuilles.
import { useMemo } from 'react';
import { useBudgetStore, selectCards, selectCategories, selectMovements, selectPlan, selectOpenAdvances } from './useBudgetStore';
import { buildLedger, selectAccounts } from './accounts';
import { computeMonth } from './compute';
import { toLocalDateStr } from '@/lib/dateUtils';

export function useBudgetData(month: string) {
  const items = useBudgetStore(s => s.items);
  return useMemo(() => {
    const today = toLocalDateStr();
    const categories = selectCategories(items);
    const accounts = selectAccounts(items);
    const cards = selectCards(items);
    const all = selectMovements(items);
    const list = all.filter(m => m.date.startsWith(month) && m.adjustDelta == null);
    const plan = selectPlan(items, month);
    const res = plan ? computeMonth(plan, all, today, cards) : null;
    const ledger = buildLedger(accounts, all, today);
    const openAdvances = selectOpenAdvances(items);
    return { items, today, categories, accounts, cards, all, list, plan, res, ledger, openAdvances };
  }, [items, month]);
}
