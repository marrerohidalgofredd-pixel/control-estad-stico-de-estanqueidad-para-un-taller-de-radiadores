import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Limites } from "@/engine/imr";
import { CADA_INSTANTANEA, type Evento, type Instantanea } from "@/engine/replay";
import type { LoteProveedor } from "@/engine/seed";
import { LSE_DEFECTO, type Prueba, type TipoPiezaId } from "@/engine/types";
import { originalesInconsistentes } from "@/engine/pieces";
import { PLAN_DEFECTO, type FilaPlan } from "@/engine/acceptance";

export interface Pieza { codigo: string; tipoPieza: TipoPiezaId; estado: "conforme" | "espera retest" }

interface TallerDB extends DBSchema {
  piezas: { key: string; value: Pieza };
  pruebas: { key: number; value: Prueba; indexes: { codigoPieza: string } };
  limites: { key: string; value: Limites & { tipo: TipoPiezaId } };
  lotes: { key: number; value: LoteProveedor };
  eventos: { key: number; value: Evento };
  instantaneas: { key: number; value: Instantanea };
  config: { key: string; value: { clave: string; valor: unknown } };
}

let dbp: Promise<IDBPDatabase<TallerDB>> | null = null;
export function db() {
  if (!dbp) {
    dbp = openDB<TallerDB>("taller-estanqueidad", 1, {
      upgrade(d) {
        d.createObjectStore("piezas", { keyPath: "codigo" });
        d.createObjectStore("pruebas", { keyPath: "id", autoIncrement: true }).createIndex("codigoPieza", "codigoPieza");
        d.createObjectStore("limites", { keyPath: "tipo" });
        d.createObjectStore("lotes", { keyPath: "id", autoIncrement: true });
        d.createObjectStore("eventos", { keyPath: "id", autoIncrement: true });
        d.createObjectStore("instantaneas", { keyPath: "id", autoIncrement: true });
        d.createObjectStore("config", { keyPath: "clave" });
      },
      blocked() { dbp = null; },
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}

export async function estaSembrada() {
  return (await (await db()).count("pruebas")) > 0 || !!(await (await db()).get("config", "sembrada"));
}

export async function sembrar(pruebas: Prueba[], lotes: LoteProveedor[]) {
  const d = await db();
  const tx = d.transaction(["pruebas", "lotes", "piezas", "eventos", "instantaneas", "config"], "readwrite");
  const ps = tx.objectStore("pruebas");
  for (const p of pruebas) ps.put(p);
  for (const l of lotes) tx.objectStore("lotes").put(l);
  const piezas = new Map<string, Pieza>();
  for (const p of pruebas) piezas.set(p.codigoPieza, { codigo: p.codigoPieza, tipoPieza: p.tipoPieza, estado: p.caidaMbar > LSE_DEFECTO[p.tipoPieza] ? "espera retest" : "conforme" });
  for (const v of piezas.values()) tx.objectStore("piezas").put(v);
  const evId = await tx.objectStore("eventos").add({ usuario: "Sistema", fechaHora: Date.now(), tipo: "semilla", entidad: "datos de ejemplo", valorAnterior: null, valorNuevo: { pruebas: pruebas.length, lotes: lotes.length, semilla: "mulberry32(1990)" } } as Evento);
  tx.objectStore("instantaneas").add({ eventoId: evId, fechaHora: 0, pruebas, lse: LSE_DEFECTO } as Instantanea);
  tx.objectStore("config").put({ clave: "lse", valor: LSE_DEFECTO });
  tx.objectStore("config").put({ clave: "plan", valor: PLAN_DEFECTO });
  tx.objectStore("config").put({ clave: "sembrada", valor: true });
  await tx.done;
}

export async function cargarTodo() {
  const d = await db();
  const [pruebas, lotes, eventos, limites, lse, plan] = await Promise.all([
    d.getAll("pruebas"), d.getAll("lotes"), d.getAll("eventos"), d.getAll("limites"), d.get("config", "lse"), d.get("config", "plan"),
  ]);
  return {
    pruebas, lotes, eventos,
    limites: Object.fromEntries(limites.map((l) => [l.tipo, l])) as Partial<Record<TipoPiezaId, Limites>>,
    lse: (lse?.valor as Record<TipoPiezaId, number>) ?? LSE_DEFECTO,
    plan: (plan?.valor as FilaPlan[]) ?? PLAN_DEFECTO,
  };
}

export const cargarInstantaneas = async () => (await db()).getAll("instantaneas");
export const cargarEventos = async () => (await db()).getAll("eventos");

type NuevoEvento = Omit<Evento, "id" | "fechaHora"> & { fechaHora?: number };

async function guardarEvento(ev: NuevoEvento): Promise<number> {
  const d = await db();
  const id = await d.add("eventos", { ...ev, fechaHora: ev.fechaHora ?? Date.now() } as Evento);
  if (id % CADA_INSTANTANEA === 0) {
    const [pruebas, lse] = await Promise.all([d.getAll("pruebas"), d.get("config", "lse")]);
    await d.add("instantaneas", { eventoId: id, fechaHora: Date.now(), pruebas, lse: lse?.valor ?? LSE_DEFECTO } as Instantanea);
  }
  return id;
}

async function actualizarPieza(codigo: string, lse: Record<TipoPiezaId, number>) {
  const d = await db();
  const ps = (await d.getAllFromIndex("pruebas", "codigoPieza", codigo)).sort((a, b) => a.fechaHora - b.fechaHora || a.id - b.id);
  if (!ps.length) { await d.delete("piezas", codigo); return; }
  const u = ps[ps.length - 1];
  await d.put("piezas", { codigo, tipoPieza: ps[0].tipoPieza, estado: u.caidaMbar > lse[u.tipoPieza] ? "espera retest" : "conforme" });
}

export async function crearPrueba(p: Omit<Prueba, "id" | "esOriginal"> & { id?: number }, usuario: string, extra: Partial<Evento> = {}) {
  const d = await db();
  const previas = await d.getAllFromIndex("pruebas", "codigoPieza", p.codigoPieza);
  const nueva = { ...p, esOriginal: previas.length === 0 } as Prueba;
  const id = await d.put("pruebas", nueva);
  const guardada = { ...nueva, id };
  const evId = await guardarEvento({ usuario, tipo: "crearPrueba", entidad: `prueba:${id} · ${p.codigoPieza}`, valorAnterior: null, valorNuevo: guardada, ...extra });
  await actualizarPieza(p.codigoPieza, ((await d.get("config", "lse"))?.valor as Record<TipoPiezaId, number>) ?? LSE_DEFECTO);
  return { prueba: guardada, eventoId: evId };
}

export async function borrarPrueba(id: number, usuario: string, extra: Partial<Evento> = {}) {
  const d = await db();
  const p = await d.get("pruebas", id);
  if (!p) return null;
  await d.delete("pruebas", id);
  const evId = await guardarEvento({ usuario, tipo: "borrarPrueba", entidad: `prueba:${id} · ${p.codigoPieza}`, valorAnterior: p, valorNuevo: null, ...extra });
  await actualizarPieza(p.codigoPieza, ((await d.get("config", "lse"))?.valor as Record<TipoPiezaId, number>) ?? LSE_DEFECTO);
  return { prueba: p, eventoId: evId };
}

export type ResultadoEdicion =
  | { conflicto: false; eventoId: number; anterior: Prueba; nueva: Prueba }
  | { conflicto: true; eventoId: number; valores: [number, number]; ganador: number; anterior: Prueba; nueva: Prueba };

/** Edita la caída. Si el valor cambió desde que se abrió la edición (otra pestaña), gana la mayor. */
export async function editarCaida(id: number, nuevo: number, base: number, usuario: string, extra: Partial<Evento> = {}): Promise<ResultadoEdicion | null> {
  const d = await db();
  const tx = d.transaction("pruebas", "readwrite");
  const cur = await tx.store.get(id);
  if (!cur) { await tx.done; return null; }
  const conflicto = cur.caidaMbar !== base;
  const ganador = conflicto ? Math.max(cur.caidaMbar, nuevo) : nuevo;
  const nueva = { ...cur, caidaMbar: ganador };
  await tx.store.put(nueva);
  await tx.done;
  const lse = ((await d.get("config", "lse"))?.valor as Record<TipoPiezaId, number>) ?? LSE_DEFECTO;
  await actualizarPieza(cur.codigoPieza, lse);
  if (conflicto) {
    const eventoId = await guardarEvento({ usuario, tipo: "resolucionConflicto", entidad: `prueba:${id} · ${cur.codigoPieza}`, valorAnterior: { valores: [cur.caidaMbar, nuevo], prueba: cur }, valorNuevo: nueva, nota: `Edición simultánea: ${cur.caidaMbar} y ${nuevo} mbar. Gana la caída mayor (${ganador}).` });
    return { conflicto: true, eventoId, valores: [cur.caidaMbar, nuevo], ganador, anterior: cur, nueva };
  }
  const eventoId = await guardarEvento({ usuario, tipo: "editarCaida", entidad: `prueba:${id} · ${cur.codigoPieza}`, valorAnterior: cur, valorNuevo: nueva, ...extra });
  return { conflicto: false, eventoId, anterior: cur, nueva };
}

export async function editarLSE(tipo: TipoPiezaId, lseNueva: number, usuario: string, extra: Partial<Evento> = {}) {
  const d = await db();
  const actual = ((await d.get("config", "lse"))?.valor as Record<TipoPiezaId, number>) ?? LSE_DEFECTO;
  const nuevo = { ...actual, [tipo]: lseNueva };
  await d.put("config", { clave: "lse", valor: nuevo });
  const eventoId = await guardarEvento({ usuario, tipo: "editarLSE", entidad: `tipo:${tipo}`, valorAnterior: { tipo, lse: actual[tipo] }, valorNuevo: { tipo, lse: lseNueva }, ...extra });
  return { eventoId, anterior: actual[tipo] };
}

export async function guardarPlan(plan: FilaPlan[]) {
  await (await db()).put("config", { clave: "plan", valor: plan });
}

export async function congelarLimites(tipo: TipoPiezaId, l: Limites) {
  const d = await db();
  if (await d.get("limites", tipo)) return;
  await d.put("limites", { ...l, tipo });
}

export async function registrarLote(l: Omit<LoteProveedor, "id">, usuario: string) {
  const d = await db();
  const id = await d.add("lotes", l as LoteProveedor);
  await guardarEvento({ usuario, tipo: "loteRegistrado", entidad: `lote:${id}`, valorAnterior: null, valorNuevo: { ...l, id } });
  return id;
}

export async function borrarLote(lote: LoteProveedor, usuario: string, extra: Partial<Evento> = {}) {
  const d = await db();
  await d.delete("lotes", lote.id);
  await guardarEvento({ usuario, tipo: "loteAnulado", entidad: `lote:${lote.id}`, valorAnterior: lote, valorNuevo: null, ...extra });
}

export async function restaurarLote(lote: LoteProveedor, usuario: string, extra: Partial<Evento> = {}) {
  const d = await db();
  await d.put("lotes", lote);
  await guardarEvento({ usuario, tipo: "loteRegistrado", entidad: `lote:${lote.id}`, valorAnterior: null, valorNuevo: lote, ...extra });
}

/** Corrige dobles originales por registros simultáneos: la más temprana (id menor) queda original. */
export async function reconciliarOriginales(codigos: string[], usuario: string) {
  const d = await db();
  let cambios = 0;
  for (const codigo of codigos) {
    const ps = await d.getAllFromIndex("pruebas", "codigoPieza", codigo);
    for (const fix of originalesInconsistentes(ps)) {
      const antes = ps.find((p) => p.id === fix.id)!;
      await d.put("pruebas", fix);
      await guardarEvento({ usuario, tipo: "resolucionConflicto", entidad: `prueba:${fix.id} · ${codigo}`, valorAnterior: antes, valorNuevo: fix, nota: fix.esOriginal ? "Queda como original (registro más temprano)." : "Registro simultáneo: pasa a retest, la original es la de hora más temprana." });
      cambios++;
    }
  }
  return cambios;
}
