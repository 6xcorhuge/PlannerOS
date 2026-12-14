// Feuilles ouvertes dans l'onglet Budget (les « poupées russes ») : chaque toucher ouvre un niveau plus précis.
import { create } from 'zustand';
import type { Account, Movement } from './types';

/** Filtre d'une liste de transactions */
export interface TxFilter {
  title: string;
  month: string;
  categoryId?: string;
  subcategory?: string | null;
  accountId?: string;
  date?: string;
  type?: Movement['type'];
  advance?: boolean;
}

interface UIState {
  category: { id: string; month: string } | null;
  txList: TxFilter | null;
  tx: Movement | null;
  account: string | null;
  accountEdit: { account?: Account; kind?: Account['kind'] } | null;
  addAccount: boolean;
  today: boolean;
  monthInfo: string | null;
  netWorth: boolean;
  set: (p: Partial<Omit<UIState, 'set'>>) => void;
}

export const useBudgetUI = create<UIState>(set => ({
  category: null, txList: null, tx: null, account: null, accountEdit: null, addAccount: false, today: false, monthInfo: null, netWorth: false,
  set: p => set(p),
}));
