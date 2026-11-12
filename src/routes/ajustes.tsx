import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";
import { TIPOS, type TipoPiezaId } from "@/engine/types";

export const Route = createFileRoute("/ajustes")({
  head: () => ({
    meta: [
      { title: "Ajustes de especificación · Estanqueidad" },
      { name: "description", content: "Especificación superior de caída de presión por tipo de pieza." },
      { property: "og:title", content: "Ajustes · Estanqueidad" },
      { property: "og:description", content: "LSE por tipo de pieza." },
    ],
  }),
  component: Ajustes,
});

function Ajustes() {
  const t = useTaller();
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(TIPOS.map((x) => [x.id, String(t.lse[x.id])])));
  return (
    <div>
      <Titulo sub="Cambiar la LSE no mueve los límites de control: recalcula Cpu y la conformidad de las piezas, y queda en el historial.">Especificación por tipo</Titulo>
      <div className="panel divide-y divide-border">
        {TIPOS.map((x) => (
          <form key={x.id} className="flex flex-wrap items-center gap-3 p-3" onSubmit={async (e) => {
            e.preventDefault();
            const n = Number(v[x.id].replace(",", "."));
            if (!(n > 0)) { toast.error("La LSE tiene que ser mayor que 0"); return; }
            if (n === t.lse[x.id]) return;
            await t.cambiarLSE(x.id as TipoPiezaId, n);
            toast.success(`LSE de ${x.nombre.split(" (")[0]}: ${fmt(n, 1)} mbar`);
          }}>
            <span className="min-w-0 flex-1"><span className="font-medium">{x.nombre}</span><span className="block text-xs text-muted-foreground">{fmt(x.presionBar, 1)} bar · 5 min</span></span>
            <input className="campo w-24" inputMode="decimal" value={v[x.id]} onChange={(e) => setV({ ...v, [x.id]: e.target.value })} aria-label={`LSE ${x.nombre}`} />
            <span className="text-sm text-muted-foreground">mbar</span>
            <button className="h-11 rounded bg-foreground px-4 text-sm text-background">Guardar</button>
          </form>
        ))}
      </div>
    </div>
  );
}
