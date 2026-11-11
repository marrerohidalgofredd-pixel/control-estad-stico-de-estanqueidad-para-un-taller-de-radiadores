export interface FilaPlan { min: number; max: number; n: number; c: number }
export const PLAN_DEFECTO: FilaPlan[] = [
  { min: 2, max: 50, n: 8, c: 0 },
  { min: 51, max: 200, n: 13, c: 0 },
  { min: 201, max: 1000, n: 20, c: 1 },
];
export const MSG_FUERA_TABLA = "Lote fuera de tabla: revisá el plan";
export const MSG_DEF_MUESTRA = "Las defectuosas no pueden superar la muestra";

const lf: number[] = [0];
function lnFact(n: number): number {
  for (let i = lf.length; i <= n; i++) lf[i] = lf[i - 1] + Math.log(i);
  return lf[n];
}
export function lnC(n: number, k: number): number {
  if (k < 0 || k > n) return -Infinity;
  return lnFact(n) - lnFact(k) - lnFact(n - k);
}

export function pAceptHiper(N: number, D: number, n: number, c: number): number {
  let s = 0;
  const den = lnC(N, n);
  for (let k = 0; k <= Math.min(c, D, n); k++) {
    if (n - k > N - D) continue;
    s += Math.exp(lnC(D, k) + lnC(N - D, n - k) - den);
  }
  return Math.min(1, s);
}

export function pAceptBinom(n: number, p: number, c: number): number {
  let s = 0;
  for (let k = 0; k <= Math.min(c, n); k++) s += Math.exp(lnC(n, k)) * p ** k * (1 - p) ** (n - k);
  return Math.min(1, s);
}

export function buscarFila(N: number, plan: FilaPlan[]): FilaPlan | null {
  return plan.find((f) => N >= f.min && N <= f.max) ?? null;
}

export type ResultadoLote =
  | { estado: "error"; mensaje: string }
  | { estado: "fuera-tabla"; mensaje: string }
  | {
      estado: "ok";
      n: number;
      c: number;
      cienPorCiento: boolean;
      pHiper: number;
      pBinom: number;
      decision: "aceptar" | "rechazar" | "pendiente";
    };

/**
 * D = defectuosas del lote (simulación). dMuestra = defectuosas halladas al inspeccionar (opcional).
 * La decisión se apoya en la hipergeométrica; con inspección real decide d ≤ c.
 */
export function evaluarLote(N: number, D: number, plan: FilaPlan[] = PLAN_DEFECTO, dMuestra?: number): ResultadoLote {
  if (!Number.isInteger(N) || N < 1) return { estado: "error", mensaje: "El lote necesita un tamaño válido" };
  if (!Number.isInteger(D) || D < 0 || D > N) return { estado: "error", mensaje: "Las defectuosas del lote no pueden superar el lote" };
  if (N > 1000) return { estado: "fuera-tabla", mensaje: MSG_FUERA_TABLA };
  const fila = buscarFila(N, plan) ?? (N < (plan[0]?.min ?? 2) ? plan[0] : null);
  if (!fila) return { estado: "fuera-tabla", mensaje: MSG_FUERA_TABLA };
  const cien = fila.n > N;
  const n = cien ? N : fila.n;
  if (dMuestra !== undefined && dMuestra > n) return { estado: "error", mensaje: MSG_DEF_MUESTRA };
  const pHiper = cien ? (D <= fila.c ? 1 : 0) : pAceptHiper(N, D, n, fila.c);
  const pBinom = pAceptBinom(n, D / N, fila.c);
  let decision: "aceptar" | "rechazar" | "pendiente" = "pendiente";
  if (cien) decision = D <= fila.c ? "aceptar" : "rechazar";
  else if (dMuestra !== undefined) decision = dMuestra <= fila.c ? "aceptar" : "rechazar";
  return { estado: "ok", n, c: fila.c, cienPorCiento: cien, pHiper, pBinom, decision };
}
