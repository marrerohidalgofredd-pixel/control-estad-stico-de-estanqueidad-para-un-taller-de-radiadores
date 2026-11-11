import { createFileRoute, Link } from "@tanstack/react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef, useState } from "react";
import { SinAnalisis, Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";
import { TIPO_POR_ID } from "@/engine/types";

export const Route = createFileRoute("/piezas")({
  head: () => ({
    meta: [
      { title: "Piezas y pruebas · Estanqueidad" },
      { name: "description", content: "Todas las pruebas registradas y las piezas en espera de retest." },
      { property: "og:title", content: "Piezas y pruebas · Estanqueidad" },
      { property: "og:description", content: "Listado completo de pruebas y lista de espera de retest." },
    ],
  }),
  component: Piezas,
});

const fecha = (ts: number) => new Date(ts).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

function Piezas() {
  const t = useTaller();
  const [vista, setVista] = useState<"todas" | "retest">("todas");
  const [q, setQ] = useState("");
  const orden = useMemo(() => [...t.pruebas].sort((a, b) => b.fechaHora - a.fechaHora || b.id - a.id), [t.pruebas]);
  const filtradas = useMemo(() => (q ? orden.filter((p) => p.codigoPieza.includes(q.toUpperCase())) : orden), [orden, q]);
  const ref = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: filtradas.length, getScrollElement: () => ref.current, estimateSize: () => 52, overscan: 12 });
  if (!t.analisis) return <SinAnalisis />;
  const espera = t.analisis.esperaRetest;
  return (
    <div>
      <Titulo>Piezas</Titulo>
      <div className="mb-3 flex flex-wrap gap-2">
        <button onClick={() => setVista("todas")} className={`rounded border px-3 py-1.5 text-sm ${vista === "todas" ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}>Todas las pruebas ({t.pruebas.length.toLocaleString("es-AR")})</button>
        <button onClick={() => setVista("retest")} className={`rounded border px-3 py-1.5 text-sm ${vista === "retest" ? "border-destructive bg-destructive text-destructive-foreground" : "border-border bg-card"}`}>Espera retest ({espera.length})</button>
      </div>
      {vista === "retest" ? (
        <div className="panel divide-y divide-border">
          {espera.map((e) => (
            <Link key={e.codigo} to="/pieza/$codigo" params={{ codigo: e.codigo }} className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-muted">
              <span><span className="font-mono">{e.codigo}</span><span className="block text-xs text-muted-foreground">{TIPO_POR_ID[e.tipo].nombre} · {fecha(e.fechaHora)}</span></span>
              <span className="cifra text-2xl text-destructive">{fmt(e.caida, 1)}</span>
            </Link>
          ))}
          {!espera.length && <p className="p-4 text-muted-foreground">No hay piezas esperando retest.</p>}
        </div>
      ) : (
        <>
          <input className="campo mb-2 font-mono" placeholder="Buscar código…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar código" />
          <div ref={ref} className="panel h-[65vh] overflow-auto" style={{ contain: "strict" }}>
            <div style={{ height: v.getTotalSize(), position: "relative" }}>
              {v.getVirtualItems().map((it) => {
                const p = filtradas[it.index];
                const nc = p.caidaMbar > t.lse[p.tipoPieza];
                return (
                  <Link key={p.id} to="/pieza/$codigo" params={{ codigo: p.codigoPieza }} className="absolute left-0 right-0 flex items-center gap-3 border-b border-border px-3 hover:bg-muted" style={{ top: 0, height: it.size, transform: `translateY(${it.start}px)` }}>
                    <span className="min-w-0 flex-1">
                      <span className="font-mono text-sm">{p.codigoPieza}</span>
                      <span className={`ml-2 rounded px-1.5 text-[10px] font-semibold uppercase ${p.esOriginal ? "bg-secondary" : "bg-accent text-accent-foreground"}`}>{p.esOriginal ? "original" : "retest"}</span>
                      <span className="block truncate text-xs text-muted-foreground">{fecha(p.fechaHora)} · Banco {p.bancoId} · {p.operario} · {TIPO_POR_ID[p.tipoPieza].nombre.split(" (")[0]}</span>
                    </span>
                    <span className={`cifra text-xl ${nc ? "text-destructive" : ""}`}>{fmt(p.caidaMbar, 1)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
