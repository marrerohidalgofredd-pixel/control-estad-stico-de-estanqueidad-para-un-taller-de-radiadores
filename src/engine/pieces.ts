import type { Prueba } from "./types";

export const ordenRegistro = (a: Prueba, b: Prueba) => a.fechaHora - b.fechaHora || a.id - b.id;

/** Agrupa por pieza ordenando por registro; la primera es la original (desempate id menor). */
export function agruparPorPieza(pruebas: Prueba[]): Map<string, Prueba[]> {
  const m = new Map<string, Prueba[]>();
  for (const p of pruebas) {
    const l = m.get(p.codigoPieza);
    if (l) l.push(p); else m.set(p.codigoPieza, [p]);
  }
  for (const l of m.values()) l.sort(ordenRegistro);
  return m;
}

export function separarOriginales(pruebas: Prueba[]): { originales: Prueba[]; retests: Prueba[] } {
  const originales: Prueba[] = [];
  const retests: Prueba[] = [];
  for (const l of agruparPorPieza(pruebas).values()) {
    originales.push(l[0]);
    retests.push(...l.slice(1));
  }
  originales.sort(ordenRegistro);
  retests.sort(ordenRegistro);
  return { originales, retests };
}

export type EstadoPieza = "conforme" | "espera retest";
export function estadoPieza(pruebasOrdenadas: Prueba[], lse: number): EstadoPieza {
  const ult = pruebasOrdenadas[pruebasOrdenadas.length - 1];
  return ult.caidaMbar > lse ? "espera retest" : "conforme";
}

/** Pruebas cuyo flag esOriginal guardado no coincide con la regla (para resolver conflictos). */
export function originalesInconsistentes(pruebas: Prueba[]): Prueba[] {
  const out: Prueba[] = [];
  for (const l of agruparPorPieza(pruebas).values())
    l.forEach((p, i) => { if (p.esOriginal !== (i === 0)) out.push({ ...p, esOriginal: i === 0 }); });
  return out;
}
