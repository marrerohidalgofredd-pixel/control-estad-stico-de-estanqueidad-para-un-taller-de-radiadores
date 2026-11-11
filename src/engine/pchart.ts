export interface SemanaEntrada { semana: string; n: number; d: number }
export interface SemanaP extends SemanaEntrada { p: number; lsc: number; lic: number; fuera: boolean }
export interface CartaP { pBar: number; semanas: SemanaP[] }

/** Carta p con límites propios por semana (nunca n promedio). Semanas con n=0 se omiten. */
export function cartaP(entradas: SemanaEntrada[]): CartaP {
  const sem = entradas.filter((s) => s.n > 0);
  const sumN = sem.reduce((a, s) => a + s.n, 0);
  const sumD = sem.reduce((a, s) => a + s.d, 0);
  const pBar = sumN ? sumD / sumN : 0;
  return {
    pBar,
    semanas: sem.map((s) => {
      const t = 3 * Math.sqrt((pBar * (1 - pBar)) / s.n);
      const lsc = pBar + t;
      const lic = Math.max(0, pBar - t);
      const p = s.d / s.n;
      return { ...s, p, lsc, lic, fuera: p > lsc + 1e-12 || p < lic - 1e-12 };
    }),
  };
}

/** Lunes (fecha local) de la semana de un timestamp, como AAAA-MM-DD. */
export function claveSemana(ts: number): string {
  const d = new Date(ts);
  const dow = (d.getDay() + 6) % 7; // lunes=0
  const l = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
  return `${l.getFullYear()}-${String(l.getMonth() + 1).padStart(2, "0")}-${String(l.getDate()).padStart(2, "0")}`;
}
