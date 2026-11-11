import { createFileRoute } from "@tanstack/react-router";
import { SinAnalisis, Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";
import { TIPOS } from "@/engine/types";
import { MSG } from "@/engine/validation";

export const Route = createFileRoute("/capacidad")({
  head: () => ({
    meta: [
      { title: "Capacidad Cpu · Estanqueidad" },
      { name: "description", content: "Capacidad unilateral de cada tipo de pieza frente a su especificación superior." },
      { property: "og:title", content: "Capacidad Cpu · Estanqueidad" },
      { property: "og:description", content: "Qué tan lejos está el proceso del límite de fuga." },
    ],
  }),
  component: Capacidad,
});

const CLASE = { capaz: "bg-success text-primary-foreground", condicional: "bg-warning text-warning-foreground", "no capaz": "bg-foreground text-background" };

function Capacidad() {
  const { analisis } = useTaller();
  if (!analisis) return <SinAnalisis />;
  return (
    <div>
      <Titulo sub="Cpu = (LSE − media) / (3 · sigma), con los límites congelados de cada tipo. 1,33 o más: capaz.">Capacidad</Titulo>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TIPOS.map((t) => {
          const a = analisis.porTipo[t.id];
          const c = a.capacidad;
          return (
            <div key={t.id} className="panel p-4">
              <p className="font-display text-lg font-semibold">{t.nombre}</p>
              {!a.limites ? (
                <p className="mt-3 text-sm">{MSG.sinLimites}</p>
              ) : c?.estado === "sin-variacion" ? (
                <p className="mt-3 text-sm font-medium">{c.mensaje}</p>
              ) : c ? (
                <div className="mt-2 flex items-end justify-between">
                  <p className="cifra text-6xl">{fmt(c.cpu, 2)}</p>
                  <span className={`rounded px-2 py-1 text-sm font-semibold ${CLASE[c.clase]}`}>{c.clase}</span>
                </div>
              ) : null}
              {a.limites && (
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div><dt className="etiqueta">Media</dt><dd>{fmt(a.limites.media, 3)}</dd></div>
                  <div><dt className="etiqueta">Sigma</dt><dd>{fmt(a.limites.sigma, 4)}</dd></div>
                  <div><dt className="etiqueta">LSE</dt><dd>{fmt(a.lse, 1)}</dd></div>
                </dl>
              )}
              <p className="mt-2 text-xs text-muted-foreground">{a.nOriginales.toLocaleString("es-AR")} primeras pruebas{a.limites?.preliminares ? " · límites preliminares" : ""}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
