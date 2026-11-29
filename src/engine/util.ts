/** Identifiant court aléatoire. */
export const uid = (): string => Math.random().toString(36).slice(2, 10);

/** Vrai si x est un nombre fini (et l'indique au typage). */
export const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
