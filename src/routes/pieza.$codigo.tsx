import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";
import { TIPO_POR_ID, TRABAJOS, type Prueba } from "@/engine/types";
import { parsearCaida } from "@/engine/validation";

export const Route = createFileRoute("/pieza/$codigo")({
  head: ({ params }) => ({
    meta: [
      { title: `Pieza ${params.codigo} · Estanqueidad` },
      { name: "description", content: `Prueba original y retests de la pieza ${params.codigo}.` },
      { property: "og:title", content: `Pieza ${params.codigo} · Estanqueidad` },
      { property: "og:description", content: "Ficha de pieza con su historial de pruebas." },
    ],
  }),
  component: Ficha,
});

const fecha = (ts: number) => new Date(ts).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" });

function Ficha() {
  const { codigo } = Route.useParams();
  const t = useTaller();
  const ps = t.pruebas.filter((p) => p.codigoPieza === codigo).sort((a, b) => a.fechaHora - b.fechaHora || a.id - b.id);
  if (!ps.length) return <div className="panel p-6">No hay pruebas para <span className="font-mono">{codigo}</span>. <Link to="/piezas" className="text-accent underline">Volver</Link></div>;
  const [orig, ...retests] = ps;
  const lse = t.lse[orig.tipoPieza];
  const estado = ps[ps.length - 1].caidaMbar > lse ? "espera retest" : "conforme";
  return (
    <div>
      <Link to="/piezas" className="text-sm text-accent underline">← Piezas</Link>
      <Titulo sub={`${TIPO_POR_ID[orig.tipoPieza].nombre} · LSE ${fmt(lse, 1)} mbar`}><span className="font-mono">{codigo}</span></Titulo>
      <p className={`mb-4 inline-block rounded px-3 py-1 font-display text-xl font-semibold ${estado === "conforme" ? "bg-success text-primary-foreground" : "bg-destructive text-destructive-foreground"}`}>{estado === "conforme" ? "Conforme" : "Espera retest"}</p>
      <div className="panel border-l-4 border-l-primary p-4">
        <p className="etiqueta">Prueba original</p>
        <FilaPrueba p={orig} lse={lse} grande />
      </div>
      <h2 className="mt-6 mb-2 text-2xl font-semibold">Retests ({retests.length})</h2>
      <div className="panel divide-y divide-border">
        {retests.map((p) => <div key={p.id} className="p-4"><FilaPrueba p={p} lse={lse} /></div>)}
        {!retests.length && <p className="p-4 text-sm text-muted-foreground">Sin retests.</p>}
      </div>
    </div>
  );
}

function FilaPrueba({ p, lse, grande }: { p: Prueba; lse: number; grande?: boolean }) {
  const t = useTaller();
  const [editando, setEditando] = useState<{ base: number; texto: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nc = p.caidaMbar > lse;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className={`cifra ${grande ? "text-6xl" : "text-4xl"} ${nc ? "text-destructive" : ""}`}>{fmt(p.caidaMbar, 1)}<span className="text-lg"> mbar</span></p>
        <p className="mt-1 text-sm text-muted-foreground">{fecha(p.fechaHora)} · Banco {p.bancoId} · {p.operario} · {TRABAJOS.find((x) => x.id === p.tipoTrabajo)?.nombre}{p.fugaFranca ? " · fuga franca" : ""}</p>
        <p className="text-sm">{nc ? "No conforme" : "Conforme"}</p>
      </div>
      {editando ? (
        <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => {
          e.preventDefault();
          const r = parsearCaida(editando.texto);
          if ("error" in r) return setError(r.error);
          await t.editar(p.id, r.valor, editando.base);
          setEditando(null); setError(null);
        }}>
          <input className="campo w-28" inputMode="decimal" value={editando.texto} onChange={(e) => setEditando({ ...editando, texto: e.target.value })} aria-label="Nueva caída" autoFocus />
          <button className="h-11 rounded bg-primary px-3 text-primary-foreground">Guardar</button>
          <button type="button" className="h-11 rounded border border-border px-3" onClick={() => setEditando(null)}>Cancelar</button>
          {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
        </form>
      ) : (
        <div className="flex gap-2">
          <button className="h-9 rounded border border-border bg-card px-3 text-sm" onClick={() => setEditando({ base: p.caidaMbar, texto: String(p.caidaMbar).replace(".", ",") })}>Corregir caída</button>
          <button className="h-9 rounded border border-border bg-card px-3 text-sm" onClick={() => t.borrar(p.id)}>Anular</button>
        </div>
      )}
    </div>
  );
}
