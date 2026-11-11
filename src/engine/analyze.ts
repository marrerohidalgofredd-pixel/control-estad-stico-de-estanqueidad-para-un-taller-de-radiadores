import { capacidad, type Capacidad } from "./capability";
import { calcularLimites, evaluarReglas, rangosSucesivos, type Limites } from "./imr";
import { cartaP, claveSemana, type CartaP } from "./pchart";
import { agruparPorPieza, estadoPieza } from "./pieces";
import { TIPOS, type Prueba, type TipoPiezaId } from "./types";

export interface Punto {
  id: number;
  codigo: string;
  fechaHora: number;
  x: number;
  mr: number | null;
  reglas: number[];
  fueraControl: boolean;
  mrFuera: boolean;
  noConforme: boolean;
  fuga: boolean;
}
export interface AnalisisTipo {
  tipo: TipoPiezaId;
  lse: number;
  limites: Limites | null;
  puntos: Punto[];
  capacidad: Capacidad | null;
  nOriginales: number;
}
export interface Analisis {
  porTipo: Record<TipoPiezaId, AnalisisTipo>;
  cartaP: CartaP;
  esperaRetest: { codigo: string; tipo: TipoPiezaId; caida: number; fechaHora: number }[];
  estados: Record<string, "conforme" | "espera retest">;
  totalPruebas: number;
  totalPiezas: number;
}

export interface EntradaAnalisis {
  pruebas: Prueba[];
  lse: Record<TipoPiezaId, number>;
  limitesCongelados?: Partial<Record<TipoPiezaId, Limites>>;
}

export function analizar({ pruebas, lse, limitesCongelados = {} }: EntradaAnalisis): Analisis {
  const grupos = agruparPorPieza(pruebas);
  const originales: Prueba[] = [];
  const estados: Analisis["estados"] = {};
  const esperaRetest: Analisis["esperaRetest"] = [];
  for (const [codigo, l] of grupos) {
    originales.push(l[0]);
    const e = estadoPieza(l, lse[l[0].tipoPieza]);
    estados[codigo] = e;
    if (e === "espera retest") {
      const u = l[l.length - 1];
      esperaRetest.push({ codigo, tipo: u.tipoPieza, caida: u.caidaMbar, fechaHora: u.fechaHora });
    }
  }
  originales.sort((a, b) => a.fechaHora - b.fechaHora || a.id - b.id);
  esperaRetest.sort((a, b) => b.fechaHora - a.fechaHora);

  const porTipo = {} as Analisis["porTipo"];
  for (const t of TIPOS) {
    const serie = originales.filter((p) => p.tipoPieza === t.id);
    const valores = serie.map((p) => p.caidaMbar);
    const elegibles = serie.filter((p) => !p.fugaFranca).map((p) => p.caidaMbar);
    const limites = limitesCongelados[t.id] ?? calcularLimites(elegibles);
    const mrs = rangosSucesivos(valores);
    const reglas = limites ? evaluarReglas(valores, limites.media, limites.sigma) : valores.map(() => []);
    const L = lse[t.id];
    porTipo[t.id] = {
      tipo: t.id,
      lse: L,
      limites,
      nOriginales: serie.length,
      capacidad: limites ? capacidad(L, limites.media, limites.sigma, limites.mrBar) : null,
      puntos: serie.map((p, i) => ({
        id: p.id,
        codigo: p.codigoPieza,
        fechaHora: p.fechaHora,
        x: p.caidaMbar,
        mr: mrs[i],
        reglas: reglas[i],
        fueraControl: !!limites && (p.caidaMbar > limites.lscX || p.caidaMbar < limites.licX),
        mrFuera: !!limites && mrs[i] !== null && (mrs[i] as number) > limites.lscMR,
        noConforme: p.caidaMbar > L,
        fuga: !!p.fugaFranca,
      })),
    };
  }

  const sem = new Map<string, { n: number; d: number }>();
  for (const p of originales) {
    const k = claveSemana(p.fechaHora);
    const s = sem.get(k) ?? { n: 0, d: 0 };
    s.n++;
    if (p.caidaMbar > lse[p.tipoPieza]) s.d++;
    sem.set(k, s);
  }
  const entradas = [...sem.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([semana, v]) => ({ semana, ...v }));

  return {
    porTipo,
    cartaP: cartaP(entradas),
    esperaRetest,
    estados,
    totalPruebas: pruebas.length,
    totalPiezas: grupos.size,
  };
}
