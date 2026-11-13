import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Analisis, EntradaAnalisis } from "@/engine/analyze";
import type { Limites } from "@/engine/imr";
import type { Evento } from "@/engine/replay";
import type { LoteProveedor } from "@/engine/seed";
import { LSE_DEFECTO, OPERARIOS, type Prueba, type TipoPiezaId } from "@/engine/types";
import type { FilaPlan } from "@/engine/acceptance";
import { PLAN_DEFECTO } from "@/engine/acceptance";
import { fmt } from "@/engine/rounding";
import * as DB from "@/db/db";

type Op =
  | { kind: "crear"; prueba: Prueba }
  | { kind: "borrar"; prueba: Prueba }
  | { kind: "editar"; id: number; de: number; a: number }
  | { kind: "lse"; tipo: TipoPiezaId; de: number; a: number }
  | { kind: "loteCrear"; lote: LoteProveedor }
  | { kind: "loteBorrar"; lote: LoteProveedor };

const invertir = (op: Op): Op =>
  op.kind === "crear" ? { kind: "borrar", prueba: op.prueba }
  : op.kind === "borrar" ? { kind: "crear", prueba: op.prueba }
  : op.kind === "loteCrear" ? { kind: "loteBorrar", lote: op.lote }
  : op.kind === "loteBorrar" ? { kind: "loteCrear", lote: op.lote }
  : { ...op, de: op.a, a: op.de };

type Fase = "abriendo" | "sembrando" | "listo" | "error";

interface Ctx {
  fase: Fase;
  error: string | null;
  pruebas: Prueba[];
  lotes: LoteProveedor[];
  eventos: Evento[];
  lse: Record<TipoPiezaId, number>;
  plan: FilaPlan[];
  analisis: Analisis | null;
  calculando: boolean;
  ms: number | null;
  usuario: string;
  setUsuario: (u: string) => void;
  registrar: (p: Omit<Prueba, "id" | "esOriginal" | "fechaHora">) => Promise<Prueba>;
  editar: (id: number, nuevo: number, base: number) => Promise<void>;
  borrar: (id: number) => Promise<void>;
  cambiarLSE: (tipo: TipoPiezaId, v: number) => Promise<void>;
  guardarPlan: (p: FilaPlan[]) => Promise<void>;
  registrarLote: (l: Omit<LoteProveedor, "id">) => Promise<void>;
  deshacer: () => Promise<void>;
  rehacer: () => Promise<void>;
  pasosDeshacer: number;
  pasosRehacer: number;
  analizarEn: (e: EntradaAnalisis) => Promise<{ resultado: Analisis; ms: number }>;
}

const TallerCtx = createContext<Ctx | null>(null);
export const useTaller = () => {
  const c = useContext(TallerCtx);
  if (!c) throw new Error("useTaller fuera de TallerProvider");
  return c;
};

export function TallerProvider({ children }: { children: ReactNode }) {
  const [fase, setFase] = useState<Fase>("abriendo");
  const [error, setError] = useState<string | null>(null);
  const [pruebas, setPruebas] = useState<Prueba[]>([]);
  const [lotes, setLotes] = useState<LoteProveedor[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [lse, setLse] = useState(LSE_DEFECTO);
  const [plan, setPlan] = useState<FilaPlan[]>(PLAN_DEFECTO);
  const limitesRef = useRef<Partial<Record<TipoPiezaId, Limites>>>({});
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [ms, setMs] = useState<number | null>(null);
  const [usuario, setUsuario] = useState(OPERARIOS[0]);
  const [undo, setUndo] = useState<Op[]>([]);
  const [redo, setRedo] = useState<Op[]>([]);
  const worker = useRef<Worker | null>(null);
  const pendientes = useRef(new Map<number, (r: { resultado: Analisis; ms: number }) => void>());
  const seq = useRef(0);
  const canal = useRef<BroadcastChannel | null>(null);

  const analizarEn = useCallback((entrada: EntradaAnalisis) => {
    return new Promise<{ resultado: Analisis; ms: number }>((res) => {
      const id = ++seq.current;
      pendientes.current.set(id, res);
      worker.current?.postMessage({ id, entrada });
    });
  }, []);

  const recargar = useCallback(async () => {
    const d = await DB.cargarTodo();
    limitesRef.current = d.limites;
    setPruebas(d.pruebas); setLotes(d.lotes); setEventos(d.eventos); setLse(d.lse); setPlan(d.plan);
  }, []);

  const avisar = useCallback((msg: unknown) => canal.current?.postMessage(msg), []);

  // arranque
  useEffect(() => {
    let vivo = true;
    worker.current = new Worker(new URL("../../worker/engine.worker.ts", import.meta.url), { type: "module" });
    worker.current.onmessage = (e) => {
      const f = pendientes.current.get(e.data.id);
      pendientes.current.delete(e.data.id);
      f?.({ resultado: e.data.resultado, ms: e.data.ms });
    };
    (async () => {
      try {
        if (typeof indexedDB === "undefined") throw new Error("sin idb");
        if (!(await DB.estaSembrada())) {
          setFase("sembrando");
          const { generarSemilla } = await import("@/engine/seed");
          const s = generarSemilla();
          await DB.sembrar(s.pruebas, s.lotes);
        }
        await recargar();
        if (vivo) setFase("listo");
      } catch {
        setError("Este navegador está bloqueando el almacenamiento (IndexedDB). Sin él no se pueden guardar las pruebas: salí del modo incógnito o habilitá el almacenamiento del sitio.");
        setFase("error");
      }
    })();
    if (typeof BroadcastChannel !== "undefined") {
      canal.current = new BroadcastChannel("taller-estanqueidad");
      canal.current.onmessage = async (e) => {
        const m = e.data;
        if (m?.t === "cambio") {
          if (m.codigos?.length) await DB.reconciliarOriginales(m.codigos, "Sistema");
          await recargar();
        } else if (m?.t === "conflicto") {
          toast.warning(`Edición simultánea en ${m.codigo}`, { description: `Valores ${fmt(m.valores[0], 1)} y ${fmt(m.valores[1], 1)} mbar. Quedó ${fmt(m.ganador, 1)} (la caída mayor).`, duration: 10000 });
          await recargar();
        }
      };
    }
    return () => { vivo = false; worker.current?.terminate(); canal.current?.close(); };
  }, [recargar]);

  // recálculo en el worker
  useEffect(() => {
    if (fase !== "listo") return;
    let vigente = true;
    setCalculando(true);
    analizarEn({ pruebas, lse, limitesCongelados: limitesRef.current }).then(async ({ resultado, ms }) => {
      if (!vigente) return;
      setAnalisis(resultado); setMs(ms); setCalculando(false);
      for (const t of Object.values(resultado.porTipo))
        if (t.limites?.congelado && !limitesRef.current[t.tipo]) {
          limitesRef.current = { ...limitesRef.current, [t.tipo]: t.limites };
          await DB.congelarLimites(t.tipo, t.limites);
        }
    });
    return () => { vigente = false; };
  }, [pruebas, lse, fase, analizarEn]);

  const ejecutar = useCallback(async (op: Op, nota?: string) => {
    const extra = nota ? { nota } : {};
    let codigos: string[] = [];
    if (op.kind === "crear") { await DB.crearPrueba(op.prueba, usuario, extra); codigos = [op.prueba.codigoPieza]; await DB.reconciliarOriginales(codigos, usuario); }
    else if (op.kind === "borrar") { await DB.borrarPrueba(op.prueba.id, usuario, extra); codigos = [op.prueba.codigoPieza]; await DB.reconciliarOriginales(codigos, usuario); }
    else if (op.kind === "editar") {
      const r = await DB.editarCaida(op.id, op.a, op.de, usuario, extra);
      if (r?.conflicto) {
        toast.warning(`Otra pestaña editó ${r.nueva.codigoPieza}`, { description: `Valores ${fmt(r.valores[0], 1)} y ${fmt(r.valores[1], 1)} mbar. Gana ${fmt(r.ganador, 1)} (la caída mayor).`, duration: 10000 });
        avisar({ t: "conflicto", codigo: r.nueva.codigoPieza, valores: r.valores, ganador: r.ganador });
      }
    } else if (op.kind === "loteCrear") await DB.restaurarLote(op.lote, usuario, extra);
    else if (op.kind === "loteBorrar") await DB.borrarLote(op.lote, usuario, extra);
    else await DB.editarLSE(op.tipo, op.a, usuario, extra);
    await recargar();
    avisar({ t: "cambio", codigos });
  }, [usuario, recargar, avisar]);

  const cola = useRef<Promise<unknown>>(Promise.resolve());
  const enCola = <T,>(f: () => Promise<T>) => { const r = cola.current.then(f, f); cola.current = r.catch(() => {}); return r; };
  const undoRef = useRef<Op[]>([]); const redoRef = useRef<Op[]>([]);
  undoRef.current = undo; redoRef.current = redo;

  const hacer = useCallback(async (op: Op) => {
    await ejecutar(op);
    setUndo((u) => [...u, op]);
    setRedo([]);
  }, [ejecutar]);

  const value: Ctx = {
    fase, error, pruebas, lotes, eventos, lse, plan, analisis, calculando, ms, usuario, setUsuario, analizarEn,
    registrar: async (p) => {
      const id = Math.max(0, ...pruebas.map((x) => x.id)) + 1;
      const d = await DB.db();
      let nuevoId = id;
      while (await d.get("pruebas", nuevoId)) nuevoId++;
      const prueba = { ...p, id: nuevoId, fechaHora: Date.now(), esOriginal: false } as Prueba;
      await hacer({ kind: "crear", prueba });
      return prueba;
    },
    editar: async (id, nuevo, base) => hacer({ kind: "editar", id, de: base, a: nuevo }),
    borrar: async (id) => { const p = pruebas.find((x) => x.id === id); if (p) await hacer({ kind: "borrar", prueba: p }); },
    cambiarLSE: async (tipo, v) => hacer({ kind: "lse", tipo, de: lse[tipo], a: v }),
    guardarPlan: async (p) => { await DB.guardarPlan(p); setPlan(p); avisar({ t: "cambio" }); },
    registrarLote: async (l) => {
      const id = await DB.registrarLote(l, usuario);
      await recargar(); avisar({ t: "cambio" });
      setUndo((u) => [...u, { kind: "loteCrear", lote: { ...l, id } as LoteProveedor }]); setRedo([]);
    },
    deshacer: () => enCola(async () => {
      const op = undoRef.current[undoRef.current.length - 1];
      if (!op) return;
      await ejecutar(invertir(op), "Deshacer");
      undoRef.current = undoRef.current.slice(0, -1); redoRef.current = [...redoRef.current, op];
      setUndo(undoRef.current); setRedo(redoRef.current);
    }),
    rehacer: () => enCola(async () => {
      const op = redoRef.current[redoRef.current.length - 1];
      if (!op) return;
      await ejecutar(op, "Rehacer");
      redoRef.current = redoRef.current.slice(0, -1); undoRef.current = [...undoRef.current, op];
      setUndo(undoRef.current); setRedo(redoRef.current);
    }),
    pasosDeshacer: undo.length,
    pasosRehacer: redo.length,
  };
  return <TallerCtx.Provider value={value}>{children}</TallerCtx.Provider>;
}

