import { PLAN_DEFECTO, buscarFila } from "./acceptance";
import { TIPOS, TIPO_POR_ID, OPERARIOS, type Prueba, type TipoPiezaId, type TipoTrabajo, type BancoId } from "./types";
import { cupoDiario } from "./validation";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LoteProveedor {
  id: number;
  proveedor: string;
  fecha: number;
  N: number;
  D: number;
  n: number;
  c: number;
  dMuestra: number;
  decision: "aceptar" | "rechazar";
}

const REPARTO: [TipoPiezaId, number][] = [
  ["aluminio", 0.35], ["cobre", 0.25], ["intercooler", 0.15], ["industrial", 0.1], ["enfriador", 0.1], ["calefaccion", 0.05],
];
const TRABAJOS: TipoTrabajo[] = ["fabricacion", "soldadura", "panal"];
export const PROVEEDORES = ["Tubos de aluminio", "Aletas de cobre", "Panales armados"];

/** Periodos de deriva incluidos en la semilla (fechas locales). */
export const DERIVAS = {
  aluminio: [
    [new Date(2023, 5, 5).getTime(), new Date(2023, 5, 26).getTime()],
    [new Date(2024, 8, 2).getTime(), new Date(2024, 8, 23).getTime()],
  ],
  bancoB: [new Date(2024, 2, 4).getTime(), new Date(2024, 2, 14).getTime()],
};

export function generarSemilla(total = 24000, seed = 1990): { pruebas: Prueba[]; lotes: LoteProveedor[] } {
  const r = mulberry32(seed);
  const normal = () => {
    const u = 1 - r(), v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const pruebas: Prueba[] = [];
  const cola: { codigo: string; tipo: TipoPiezaId; trabajo: TipoTrabajo; fallasExtra: number; desde: number }[] = [];
  const seq: Record<string, number> = {};
  const day = new Date(2023, 0, 2);
  let dayIdx = 0;
  while (pruebas.length < total) {
    const base = day.getTime();
    const cupo = cupoDiario(base);
    if (cupo > 0) {
      const minutos = day.getDay() === 6 ? 300 : 480;
      for (let s = 0; s < cupo * 2 && pruebas.length < total; s++) {
        const banco: BancoId = s % 2 === 0 ? "A" : "B";
        const fechaHora = base + 10 * 3600000 + Math.floor(((s + r() * 0.9) / (cupo * 2)) * minutos * 60000);
        const enDerivaB = banco === "B" && fechaHora >= DERIVAS.bancoB[0] && fechaHora < DERIVAS.bancoB[1];
        let tipo: TipoPiezaId, codigo: string, trabajo: TipoTrabajo, x: number, forzarFalla = 0;
        const i = cola.findIndex((c) => c.desde < dayIdx);
        if (i >= 0 && r() < 0.6) {
          const c = cola.splice(i, 1)[0];
          ({ tipo, codigo, trabajo } = c);
          const lse = TIPO_POR_ID[tipo].lseDefecto;
          if (c.fallasExtra > 0) { x = lse * (1.05 + 0.3 * r()); forzarFalla = c.fallasExtra - 1; }
          else x = Math.max(0.1, lse * (0.25 + 0.06 * normal()));
        } else {
          let u = r(), acc = 0;
          tipo = "calefaccion";
          for (const [t, w] of REPARTO) { acc += w; if (u < acc) { tipo = t; break; } }
          seq[tipo] = (seq[tipo] ?? 0) + 1;
          codigo = `${TIPO_POR_ID[tipo].prefijo}-${String(seq[tipo]).padStart(6, "0")}`;
          trabajo = TRABAJOS[Math.floor(r() * 3)];
          const lse = TIPO_POR_ID[tipo].lseDefecto;
          const enDerivaAl = tipo === "aluminio" && DERIVAS.aluminio.some(([a, b]) => fechaHora >= a && fechaHora < b);
          const mediana = 0.3 * lse * (enDerivaAl ? 1.4 : 1);
          u = r();
          if (u < 0.06) { x = lse * (1.05 + 0.5 * r()); forzarFalla = u < 0.01 ? 1 : 0; }
          else x = mediana * Math.exp(0.35 * normal());
        }
        if (enDerivaB) x += 3;
        x = r1(Math.max(0, x));
        const lse = TIPO_POR_ID[tipo].lseDefecto;
        pruebas.push({
          id: pruebas.length + 1, codigoPieza: codigo, tipoPieza: tipo, tipoTrabajo: trabajo, bancoId: banco,
          operario: OPERARIOS[Math.floor(r() * OPERARIOS.length)], caidaMbar: x, fechaHora,
          esOriginal: false,
        });
        if (x > lse) cola.push({ codigo, tipo, trabajo, fallasExtra: forzarFalla, desde: dayIdx });
      }
    }
    day.setDate(day.getDate() + 1);
    dayIdx++;
  }
  const vistos = new Set<string>();
  for (const p of pruebas) { p.esOriginal = !vistos.has(p.codigoPieza); vistos.add(p.codigoPieza); }

  const ini = pruebas[0].fechaHora, fin = pruebas[pruebas.length - 1].fechaHora;
  const lotes: LoteProveedor[] = [];
  for (let k = 0; k < 600; k++) {
    const N = 20 + Math.floor(r() * 881);
    let D = 0;
    for (let j = 0; j < N; j++) if (r() < 0.02) D++;
    const fila = buscarFila(N, PLAN_DEFECTO)!;
    // extracción sin reposición de n unidades
    let buenas = N - D, malas = D, dMuestra = 0;
    for (let j = 0; j < fila.n; j++) {
      if (r() < malas / (buenas + malas)) { malas--; dMuestra++; } else buenas--;
    }
    lotes.push({
      id: k + 1, proveedor: PROVEEDORES[k % 3], fecha: Math.floor(ini + ((fin - ini) * k) / 600),
      N, D, n: fila.n, c: fila.c, dMuestra, decision: dMuestra <= fila.c ? "aceptar" : "rechazar",
    });
  }
  return { pruebas, lotes };
}

export { TIPOS };
