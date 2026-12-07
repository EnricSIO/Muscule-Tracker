/* Réglages par défaut d'un exercice ajouté à la main : l'utilisateur donne le nom,
   l'app choisit séries, reps et pas de charge d'après le type d'exercice. */
import type { ExType } from './types';

/** Fourchette par défaut : 6–10 sur les polyarticulaires, 10–15 en isolation. */
export const DEFAULT_SCHEME: Record<ExType, { sets: number; repMin: number; repMax: number }> = {
  compound: { sets: 3, repMin: 6, repMax: 10 },
  isolation: { sets: 3, repMin: 10, repMax: 15 },
};

/** Pas de progression habituel : 2,5 kg sur les polyarticulaires, 1 kg en isolation. */
export const defaultIncrement = (type: ExType) => (type === 'isolation' ? 1 : 2.5);
