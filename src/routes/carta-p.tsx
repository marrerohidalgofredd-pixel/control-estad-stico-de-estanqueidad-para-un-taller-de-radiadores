import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Cifra, SinAnalisis, Titulo } from "@/components/taller/Shell";
import { GraficoP } from "@/components/taller/Charts";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";

export const Route = createFileRoute("/carta-p")({
  head: () => ({
    meta: [
      { title: "Carta p semanal · Estanqueidad" },
      { name: "description", content: "Proporción semanal de piezas que superan la especificación, con límites propios por semana." },
      { property: "og:title", content: "Carta p semanal · Estanqueidad" },
      { property: "og:description", content: "Fallas por semana de lunes a sábado." },
    ],
  }),
  component: CartaP,
});

const V = 30;
const fecha = (s: string) => s.split("-").reverse().join("/");

function CartaP() {
  const { analisis } = useTaller();
  const [fin, setFin] = useState<number | null>(null);
  if (!analisis) return <SinAnalisis />;
  const { semanas, pBar } = analisis.cartaP;
  const hasta = fin ?? semanas.length;
  const vis = semanas.slice(Math.max(0, hasta - V), hasta);
  const fuera = semanas.filter((s) => s.fuera);
  return (
    <div>
      <Titulo sub="Primeras pruebas de lunes a sábado. Cada semana tiene su propio límite según cuántas piezas se probaron.">Carta p semanal</Titulo>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Cifra label="p-barra" value={fmt(pBar, 4)} />
        <Cifra label="Semanas" value={semanas.length.toLocaleString("es-AR")} />
        <Cifra label="Fuera de control" value={String(fuera.length)} tono={fuera.length ? "alerta" : undefined} />
        <Cifra label="Última semana" value={vis.length ? fmt(vis[vis.length - 1].p, 4) : "—"} sub={vis.length ? `LSC ${fmt(vis[vis.length - 1].lsc, 4)}` : undefined} />
      </div>
      <div className="panel p-2 sm:p-4">
        <GraficoP semanas={vis} pBar={pBar} />
        {semanas.length > V && (
          <input className="w-full" type="range" min={V} max={semanas.length} value={hasta} onChange={(e) => setFin(Number(e.target.value))} aria-label="Desplazar semanas" />
        )}
      </div>
      <div className="panel mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="franja-alu text-left"><tr>{["Semana (lunes)", "n", "d", "p", "LSC", "LIC", ""].map((h) => <th key={h} className="px-3 py-2 etiqueta">{h}</th>)}</tr></thead>
          <tbody>
            {[...vis].reverse().map((s) => (
              <tr key={s.semana} className={`border-t border-border ${s.fuera ? "bg-warning/25" : ""}`}>
                <td className="px-3 py-1.5">{fecha(s.semana)}</td>
                <td className="px-3">{s.n}</td><td className="px-3">{s.d}</td>
                <td className="px-3 cifra text-base">{fmt(s.p, 4)}</td>
                <td className="px-3">{fmt(s.lsc, 4)}</td><td className="px-3">{fmt(s.lic, 4)}</td>
                <td className="px-3 font-semibold">{s.fuera ? "Fuera" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
