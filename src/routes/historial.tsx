import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Cifra, Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { cargarEventos, cargarInstantaneas } from "@/db/db";
import type { Analisis } from "@/engine/analyze";
import { estadoAl, type Evento } from "@/engine/replay";
import { fmt } from "@/engine/rounding";
import { TIPOS, type Prueba } from "@/engine/types";
import { GraficoP } from "@/components/taller/Charts";
import { ordenRegistro } from "@/engine/pieces";

export const Route = createFileRoute("/historial")({
  head: () => ({
    meta: [
      { title: "Historial y estado al… · Estanqueidad" },
      { name: "description", content: "Historial inmutable de cambios, deshacer y rehacer, y vista del estado del taller en cualquier fecha." },
      { property: "og:title", content: "Historial · Estanqueidad" },
      { property: "og:description", content: "Reproducí el estado del taller en una fecha y hora." },
    ],
  }),
  component: Historial,
});

const NOMBRE: Record<Evento["tipo"], string> = { semilla: "Datos de ejemplo", crearPrueba: "Prueba registrada", borrarPrueba: "Prueba anulada", editarCaida: "Caída corregida", editarLSE: "LSE cambiada", resolucionConflicto: "Conflicto resuelto", loteRegistrado: "Lote registrado", loteAnulado: "Lote anulado" };

function resumen(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object" && v && "caidaMbar" in v) return `${fmt((v as { caidaMbar: number }).caidaMbar, 1)} mbar`;
  if (typeof v === "object" && v && "lse" in v) return `LSE ${(v as { lse: number }).lse}`;
  if (typeof v === "object" && v && "valores" in v) return (v as { valores: number[] }).valores.map((x) => fmt(x, 1)).join(" y ");
  return JSON.stringify(v).slice(0, 60);
}

function Historial() {
  const t = useTaller();
  const [cuando, setCuando] = useState("2025-06-20T12:00");
  const [res, setRes] = useState<{ a: Analisis; mensaje: string | null; n: number; snap: number | null; ev: number; ms: number; pruebas: Prueba[] } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [cargando, setCargando] = useState(false);

  async function ver() {
    setCargando(true);
    const T = new Date(cuando).getTime();
    const [snaps, eventos] = await Promise.all([cargarInstantaneas(), cargarEventos()]);
    const s = estadoAl(snaps, eventos, T);
    const { resultado, ms } = await t.analizarEn({ pruebas: s.pruebas, lse: { ...t.lse, ...s.lse } });
    setRes({ a: resultado, mensaje: s.mensaje, n: s.pruebas.length, snap: s.instantanea, ev: s.eventosAplicados, ms, pruebas: s.pruebas });
    setCargando(false);
  }

  const eventos = [...t.eventos].reverse().slice(0, 150);
  return (
    <div>
      <Titulo sub="Cada cambio queda como evento inmutable. Deshacer crea un evento compensatorio.">Historial</Titulo>
      <div className="panel p-4">
        <h2 className="text-2xl font-semibold">Estado al…</h2>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="grid gap-1"><span className="etiqueta">Fecha y hora</span><input type="datetime-local" className="campo" value={cuando} onChange={(e) => setCuando(e.target.value)} /></label>
          <button className="franja-cobre h-11 rounded px-5 font-semibold text-primary-foreground" onClick={ver} disabled={cargando}>{cargando ? "Reproduciendo…" : "Ver estado"}</button>
        </div>
        {res && (
          <div className="mt-4">
            {res.mensaje && <p className="mb-3 rounded bg-secondary px-3 py-2 text-sm font-medium">{res.mensaje}. Se muestra el último estado anterior.</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Cifra label="Pruebas" value={res.n.toLocaleString("es-AR")} />
              <Cifra label="Piezas" value={res.a.totalPiezas.toLocaleString("es-AR")} />
              <Cifra label="Espera retest" value={String(res.a.esperaRetest.length)} tono={res.a.esperaRetest.length ? "fuga" : undefined} />
              <Cifra label="p-barra" value={fmt(res.a.cartaP.pBar, 4)} sub={`instantánea #${res.snap ?? "–"} + ${res.ev} eventos · ${fmt(res.ms, 0)} ms`} />
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left">{["Tipo", "Primeras", "Media", "LSCx", "Cpu"].map((h) => <th key={h} className="etiqueta py-1 pr-3">{h}</th>)}</tr></thead>
                <tbody>{TIPOS.map((x) => { const a = res.a.porTipo[x.id]; return (
                  <tr key={x.id} className="border-t border-border"><td className="py-1 pr-3">{x.nombre.split(" (")[0]}</td><td className="pr-3">{a.nOriginales}</td><td className="pr-3">{a.limites ? fmt(a.limites.media, 3) : "—"}</td><td className="pr-3">{a.limites ? fmt(a.limites.lscX, 3) : "—"}</td><td>{a.capacidad?.estado === "ok" ? fmt(a.capacidad.cpu, 2) : "—"}</td></tr>
                ); })}</tbody>
              </table>
            </div>
            <h3 className="mt-4 text-xl font-semibold">Carta p a esa fecha</h3>
            <GraficoP semanas={res.a.cartaP.semanas.slice(-26)} pBar={res.a.cartaP.pBar} />
            <h3 className="mt-4 text-xl font-semibold">Ficha de pieza a esa fecha</h3>
            <input className="campo mt-1 w-full sm:w-64" placeholder="Código, ej. R-01234" value={codigo} onChange={(e) => setCodigo(e.target.value.trim())} />
            {codigo && (() => {
              const ps = res.pruebas.filter((p) => p.codigoPieza === codigo).sort(ordenRegistro);
              if (!ps.length) return <p className="mt-2 text-sm text-muted-foreground">Esa pieza no tenía pruebas en ese momento.</p>;
              return (
                <ul className="mt-2 divide-y divide-border rounded border border-border text-sm">
                  {ps.map((p, i) => <li key={p.id} className="flex justify-between gap-2 px-3 py-1.5"><span>{i === 0 ? "Original" : `Retest ${i}`} · {new Date(p.fechaHora).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</span><b>{fmt(p.caidaMbar, 1)} mbar</b></li>)}
                </ul>
              );
            })()}
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="h-10 rounded border border-border bg-card px-4 text-sm disabled:opacity-40" disabled={!t.pasosDeshacer} onClick={t.deshacer}>Deshacer ({t.pasosDeshacer})</button>
        <button className="h-10 rounded border border-border bg-card px-4 text-sm disabled:opacity-40" disabled={!t.pasosRehacer} onClick={t.rehacer}>Rehacer ({t.pasosRehacer})</button>
      </div>
      <div className="panel mt-3 divide-y divide-border">
        {eventos.map((e) => (
          <div key={e.id} className="grid gap-0.5 px-3 py-2 text-sm sm:grid-cols-[9rem_1fr_auto]">
            <span className="text-xs text-muted-foreground">#{e.id} · {new Date(e.fechaHora).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "medium" })}</span>
            <span><b>{NOMBRE[e.tipo]}</b>{e.nota ? ` · ${e.nota}` : ""} <span className="text-muted-foreground">· {e.entidad}</span></span>
            <span className="text-xs">{e.usuario} · {resumen(e.valorAnterior)} → {resumen(e.valorNuevo)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
