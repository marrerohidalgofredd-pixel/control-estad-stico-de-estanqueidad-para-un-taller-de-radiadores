import type { Prueba, TipoPiezaId } from "./types";
import { mismoDia, MSG } from "./validation";

export type TipoEvento = "semilla" | "crearPrueba" | "borrarPrueba" | "editarCaida" | "editarLSE" | "resolucionConflicto" | "loteRegistrado" | "loteAnulado";

export interface Evento {
  id: number;
  usuario: string;
  fechaHora: number;
  tipo: TipoEvento;
  entidad: string; // "prueba:12", "tipo:aluminio", ...
  valorAnterior: unknown;
  valorNuevo: unknown;
  compensa?: number; // id del evento que deshace o rehace
  nota?: string;
}

export interface Instantanea {
  id: number;
  eventoId: number;
  fechaHora: number;
  pruebas: Prueba[];
  lse: Record<TipoPiezaId, number>;
}

export interface Estado { pruebas: Map<number, Prueba>; lse: Record<TipoPiezaId, number> }

export function aplicarEvento(e: Estado, ev: Evento): void {
  switch (ev.tipo) {
    case "crearPrueba": { const p = ev.valorNuevo as Prueba; e.pruebas.set(p.id, p); break; }
    case "borrarPrueba": e.pruebas.delete((ev.valorAnterior as Prueba).id); break;
    case "editarCaida":
    case "resolucionConflicto": {
      const p = ev.valorNuevo as Prueba | null;
      if (p && typeof p === "object" && "id" in p) e.pruebas.set(p.id, p);
      break;
    }
    case "editarLSE": { const v = ev.valorNuevo as { tipo: TipoPiezaId; lse: number }; e.lse = { ...e.lse, [v.tipo]: v.lse }; break; }
  }
}

/** Reproduce el estado al instante T desde la última instantánea anterior. */
export function estadoAl(instantaneas: Instantanea[], eventos: Evento[], T: number) {
  const snap = instantaneas.filter((s) => s.fechaHora <= T).sort((a, b) => b.eventoId - a.eventoId)[0];
  const e: Estado = {
    pruebas: new Map((snap?.pruebas ?? []).map((p) => [p.id, p])),
    lse: { ...(snap?.lse ?? ({} as Estado["lse"])) },
  };
  const desde = snap?.eventoId ?? 0;
  for (const ev of eventos.filter((x) => x.id > desde && x.fechaHora <= T).sort((a, b) => a.id - b.id)) aplicarEvento(e, ev);
  const pruebas = [...e.pruebas.values()].filter((p) => p.fechaHora <= T);
  const huboPruebasEseDia = pruebas.some((p) => mismoDia(p.fechaHora, T));
  return {
    pruebas,
    lse: e.lse,
    instantanea: snap?.id ?? null,
    eventosAplicados: eventos.filter((x) => x.id > desde && x.fechaHora <= T).length,
    mensaje: huboPruebasEseDia ? null : MSG.sinPruebasDia,
  };
}

/** Evento compensatorio que deshace ev. */
export function inversa(ev: Evento): Pick<Evento, "tipo" | "entidad" | "valorAnterior" | "valorNuevo"> | null {
  switch (ev.tipo) {
    case "crearPrueba": return { tipo: "borrarPrueba", entidad: ev.entidad, valorAnterior: ev.valorNuevo, valorNuevo: null };
    case "borrarPrueba": return { tipo: "crearPrueba", entidad: ev.entidad, valorAnterior: null, valorNuevo: ev.valorAnterior };
    case "editarCaida":
    case "editarLSE": return { tipo: ev.tipo, entidad: ev.entidad, valorAnterior: ev.valorNuevo, valorNuevo: ev.valorAnterior };
    default: return null;
  }
}

export const CADA_INSTANTANEA = 500;
