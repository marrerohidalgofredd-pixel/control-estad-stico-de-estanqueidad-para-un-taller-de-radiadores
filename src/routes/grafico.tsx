import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Cifra, SinAnalisis, Titulo } from "@/components/taller/Shell";
import { GraficoI, GraficoMR } from "@/components/taller/Charts";
import { TipoChips } from "@/components/taller/TipoChips";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";
import { MSG } from "@/engine/validation";
import type { TipoPiezaId } from "@/engine/types";

export const Route = createFileRoute("/grafico")({
  head: () => ({
    meta: [
      { title: "Gráfico I-MR · Estanqueidad" },
      { name: "description", content: "Valores individuales y rangos sucesivos por tipo de pieza con reglas Western Electric." },
      { property: "og:title", content: "Gráfico I-MR · Estanqueidad" },
      { property: "og:description", content: "Control de la caída de presión por tipo de pieza." },
    ],
  }),
  component: Grafico,
});

const VENTANA = 60;
const REGLAS: Record<number, string> = { 1: "1 punto más allá de 3σ", 2: "2 de 3 más allá de 2σ", 3: "4 de 5 más allá de 1σ", 4: "8 seguidos del mismo lado" };

function Grafico() {
  const { analisis } = useTaller();
  const [tipo, setTipo] = useState<TipoPiezaId>("aluminio");
  const [fin, setFin] = useState<number | null>(null);
  if (!analisis) return <SinAnalisis />;
  const a = analisis.porTipo[tipo];
  const total = a.puntos.length;
  const hasta = fin === null ? total : Math.min(fin, total);
  const desde = Math.max(0, hasta - VENTANA);
  const vis = a.puntos.slice(desde, hasta);
  const L = a.limites;
  const alertas = vis.filter((p) => p.reglas.length || p.fueraControl || p.mrFuera);
  const noConf = vis.filter((p) => p.noConforme);
  return (
    <div>
      <Titulo sub="Solo primeras pruebas, en orden de registro. Los retests se ven en la ficha de cada pieza.">Gráfico I-MR</Titulo>
      <TipoChips value={tipo} onChange={(t) => { setTipo(t); setFin(null); }} />
      {L ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className={`rounded px-2 py-0.5 font-semibold ${L.preliminares ? "bg-warning text-warning-foreground" : "bg-secondary"}`}>{L.preliminares ? `Límites preliminares (${L.n} pruebas)` : "Límites congelados con las primeras 20"}</span>
        </div>
      ) : (
        <p className="mb-3 rounded bg-warning/30 px-3 py-2 text-sm font-medium">{MSG.sinLimites}</p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Cifra label="Línea central" value={L ? fmt(L.media, 3) : "—"} />
        <Cifra label="LSCx" value={L ? fmt(L.lscX, 3) : "—"} />
        <Cifra label="LICx" value={L ? fmt(L.licX, 3) : "—"} sub={L && L.licXSinRecortar < 0 ? `sin recortar ${fmt(L.licXSinRecortar, 3)}` : undefined} />
        <Cifra label="MR-barra" value={L ? fmt(L.mrBar, 4) : "—"} />
        <Cifra label="LSC MR" value={L ? fmt(L.lscMR, 3) : "—"} />
        <Cifra label="Sigma" value={L ? fmt(L.sigma, 4) : "—"} sub={`LSE ${fmt(a.lse, 1)} mbar`} />
      </div>
      <div className="panel p-2 sm:p-4">
        <p className="etiqueta px-1">Valores individuales (mbar)</p>
        <GraficoI puntos={vis} limites={L} lse={a.lse} />
        <p className="etiqueta mt-2 px-1">Rangos sucesivos</p>
        <GraficoMR puntos={vis} limites={L} />
        {total > VENTANA && (
          <label className="mt-2 grid gap-1 px-1 text-sm">
            <span className="text-muted-foreground">Pruebas {desde + 1}–{hasta} de {total.toLocaleString("es-AR")}</span>
            <input type="range" min={VENTANA} max={total} value={hasta} onChange={(e) => setFin(Number(e.target.value))} aria-label="Desplazar ventana" />
          </label>
        )}
        <div className="mt-3 flex flex-wrap gap-4 px-1 text-xs text-muted-foreground">
          <span><span className="mr-1 inline-block h-3 w-3 rounded-full border-2 border-warning align-middle" />Alerta de control</span>
          <span><span className="mr-1 inline-block h-3 w-3 rounded-full bg-destructive align-middle" />No conforme (supera LSE)</span>
          <span><span className="mr-1 inline-block h-3 w-6 border-t-2 border-dashed border-destructive align-middle" />LSE</span>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="panel p-4">
          <h2 className="text-xl font-semibold">Fuera de control <span className="cifra text-muted-foreground">{alertas.length}</span></h2>
          <p className="text-xs text-muted-foreground">El proceso cambió. Puede estar dentro de especificación.</p>
          <ul className="mt-2 divide-y divide-border text-sm">
            {alertas.slice(-12).reverse().map((p) => (
              <li key={p.id} className="flex justify-between gap-2 py-1.5">
                <Link to="/pieza/$codigo" params={{ codigo: p.codigo }} className="font-mono">{p.codigo}</Link>
                <span className="text-right">{fmt(p.x, 1)} · {[...p.reglas.map((r) => REGLAS[r]), p.mrFuera ? "MR fuera" : ""].filter(Boolean).join(" · ") || "fuera de límites"}</span>
              </li>
            ))}
            {!alertas.length && <li className="py-1.5 text-muted-foreground">Sin alertas en esta ventana.</li>}
          </ul>
        </div>
        <div className="panel p-4">
          <h2 className="text-xl font-semibold">Fuera de especificación <span className="cifra text-destructive">{noConf.length}</span></h2>
          <p className="text-xs text-muted-foreground">La pieza pierde más que la LSE: va a retest aunque el punto esté en control.</p>
          <ul className="mt-2 divide-y divide-border text-sm">
            {noConf.slice(-12).reverse().map((p) => (
              <li key={p.id} className="flex justify-between py-1.5">
                <Link to="/pieza/$codigo" params={{ codigo: p.codigo }} className="font-mono">{p.codigo}</Link>
                <span className="text-destructive">{fmt(p.x, 1)} mbar{p.fuga ? " · fuga franca" : ""}</span>
              </li>
            ))}
            {!noConf.length && <li className="py-1.5 text-muted-foreground">Ninguna en esta ventana.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
