/** Redondeo half-up (0,5 se aleja del cero) sin errores de punto flotante. */
export function roundHalfUp(x: number, d: number): number {
  const f = 10 ** d;
  const v = Number((Math.abs(x) * f).toPrecision(15));
  const r = Math.floor(v + 0.5) / f;
  return x < 0 && r !== 0 ? -r : r;
}

export function fmt(x: number, d: number): string {
  return roundHalfUp(x, d).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
}
