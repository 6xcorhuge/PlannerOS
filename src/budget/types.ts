// Modèle de données du Budget. On ne stocke que des faits ; tout le reste se recalcule.

export type MovementType = 'expense' | 'income' | 'transfer';

export interface Movement {
  id: string;
  type: MovementType;
  /** Montant positif en euros */
  amount: number;
  /** AAAA-MM-JJ */
  date: string;
  categoryId: string | null;
  subcategory?: string | null;
  title?: string;
  /** Dépense ou recette fixe (loyer, abonnement, salaire…) */
  fixed?: boolean;
  /** Payé pour quelqu'un, à me faire rembourser : hors budget */
  advance?: boolean;
  /** Carte utilisée (id), ou null pour virement / prélèvement / espèces */
  cardId?: string | null;
  source?: 'manual' | 'applepay' | 'bank';
  createdAt: number;
}

export interface Category {
  id: string;
  kind: 'expense' | 'income';
  name: string;
  icon: string;
  color: string;
  subcategories: string[];
  hidden?: boolean;
  /** Plafond strict mensuel (alerte dès 80 %) */
  cap?: number | null;
}

export interface Card {
  id: string;
  name: string;
  deferred: boolean;
  /** Jour du débit pour une carte à débit différé (1-31), ou 'last' = dernier jour du mois */
  debitDay?: number | 'last';
}

/** Élément synchronisé : la version la plus récente gagne */
export interface SyncItem<T = unknown> { updatedAt: number; deleted?: boolean; data?: T }
