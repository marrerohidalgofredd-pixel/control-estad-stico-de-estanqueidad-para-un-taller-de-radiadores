import { roundHalfUp } from "./rounding";

export const MIN_LIMITES = 8;
export const N_LIMITES = 20;

export interface EstadisticosIMR {
  n: number;
  media: number;
  mrBar: number;
  sigma: number;
  lscX: number;
  licX: number;
  licXSinRecortar: number;
  lscMR: number;
}

export interface Limites extends EstadisticosIMR {
  preliminares: boolean;
  congelado: boolean;
}

/** Estadísticos I-MR sobre una serie (sin regla de mínimo). */
export function estadisticosIMR(valores: number[]): EstadisticosIMR {
  const n = valores.length;
  const media = valores.reduce((a, b) => a + b, 0) / n;
  let sumMR = 0;
  for (let i = 1; i < n; i++) sumMR += Math.abs(valores[i] - valores[i - 1]);
  const mrBar = n > 1 ? sumMR / (n - 1) : 0;
  const licXSinRecortar = media - 2.66 * mrBar;
  return {
    n,
    media,
    mrBar,
    sigma: mrBar / 1.128,
    lscX: media + 2.66 * mrBar,
    licX: Math.max(0, licXSinRecortar),
    licXSinRecortar,
    lscMR: 3.267 * mrBar,
  };
}

/** Límites con las primeras 20 (o 8-19 preliminares). Null si hay menos de 8. */
export function calcularLimites(valores: number[]): Limites | null {
  if (valores.length < MIN_LIMITES) return null;
  const v = valores.slice(0, N_LIMITES);
  return { ...estadisticosIMR(v), preliminares: v.length < N_LIMITES, congelado: v.length === N_LIMITES };
}

export function rangosSucesivos(valores: number[]): (number | null)[] {
  return valores.map((x, i) => (i === 0 ? null : Math.abs(x - valores[i - 1])));
}

const EPS = 1e-9;

/** Reglas Western Electric 1-4. Devuelve, por punto, las reglas disparadas. */
export function evaluarReglas(valores: number[], media: number, sigma: number): number[][] {
  const cl = roundHalfUp(media, 3);
  const s = roundHalfUp(sigma, 4);
  const lado = (x: number, k: number) => (x > cl + k * s + EPS ? 1 : x < cl - k * s - EPS ? -1 : 0);
  const z1 = valores.map((x) => lado(x, 1));
  const z2 = valores.map((x) => lado(x, 2));
  const z3 = valores.map((x) => lado(x, 3));
  const lc = valores.map((x) => (x > cl ? 1 : x < cl ? -1 : 0));
  return valores.map((_, i) => {
    const r: number[] = [];
    if (z3[i] !== 0) r.push(1);
    if (z2[i] !== 0 && i >= 2) {
      let c = 0;
      for (let j = i - 2; j <= i; j++) if (z2[j] === z2[i]) c++;
      if (c >= 2) r.push(2);
    }
    if (z1[i] !== 0 && i >= 4) {
      let c = 0;
      for (let j = i - 4; j <= i; j++) if (z1[j] === z1[i]) c++;
      if (c >= 4) r.push(3);
    }
    if (lc[i] !== 0 && i >= 7) {
      let ok = true;
      for (let j = i - 7; j <= i; j++) if (lc[j] !== lc[i]) { ok = false; break; }
      if (ok) r.push(4);
    }
    return r;
  });
}
