import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Cifra, Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { evaluarLote, type FilaPlan } from "@/engine/acceptance";
import { fmt } from "@/engine/rounding";
import { PROVEEDORES } from "@/engine/seed";

export const Route = createFileRoute("/lotes")({
  head: () => ({
    meta: [
      { title: "Recepción de lotes · Estanqueidad" },
      { name: "description", content: "Plan de muestreo de proveedores con probabilidad de aceptación hipergeométrica y binomial." },
      { property: "og:title", content: "Recepción de lotes · Estanqueidad" },
      { property: "og:description", content: "Simulador de aceptación de lotes de tubos, aletas y panales." },
    ],
  }),
  component: Lotes,
});

function Lotes() {
  const t = useTaller();
  const [N, setN] = useState("50");
  const [D, setD] = useState("2");
  const [d, setDm] = useState("");
  const [prov, setProv] = useState(PROVEEDORES[0]);
  const [plan, setPlan] = useState<FilaPlan[]>(t.plan);
  const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
  const r = evaluarLote(num(N), num(D), t.plan, d.trim() === "" ? undefined : num(d));
  const aceptados = t.lotes.filter((l) => l.decision === "aceptar").length;
  return (
    <div>
      <Titulo sub="La decisión se apoya en la hipergeométrica (sin reposición). La binomial se muestra solo para comparar.">Recepción de lotes</Titulo>
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="panel grid gap-3 p-4">
          <label className="grid gap-1"><span className="etiqueta">Proveedor</span>
            <select className="campo" value={prov} onChange={(e) => setProv(e.target.value)}>{PROVEEDORES.map((p) => <option key={p}>{p}</option>)}</select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="grid gap-1"><span className="etiqueta">Tamaño N</span><input className="campo" inputMode="numeric" value={N} onChange={(e) => setN(e.target.value)} /></label>
            <label className="grid gap-1"><span className="etiqueta">Defectuosas D</span><input className="campo" inputMode="numeric" value={D} onChange={(e) => setD(e.target.value)} /></label>
            <label className="grid gap-1"><span className="etiqueta">Halladas</span><input className="campo" inputMode="numeric" value={d} onChange={(e) => setDm(e.target.value)} placeholder="opcional" /></label>
          </div>
          <p className="text-xs text-muted-foreground">D = defectuosas supuestas en el lote (simulación). Halladas = defectuosas encontradas al inspeccionar la muestra.</p>
        </div>
        <div className="panel p-4">
          {r.estado !== "ok" ? (
            <p role="alert" className={`font-medium ${r.estado === "fuera-tabla" ? "text-foreground" : "text-destructive"}`}>{r.mensaje}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Cifra label="Muestra n" value={String(r.n)} sub={r.cienPorCiento ? "Se inspecciona el 100 %" : undefined} />
                <Cifra label="Aceptación c" value={String(r.c)} />
                <Cifra label="P(acept.) hipergeom." value={fmt(r.pHiper, 4)} />
                <Cifra label="P(acept.) binomial" value={fmt(r.pBinom, 4)} sub="solo comparación" />
              </div>
              <p className="mt-3 font-display text-2xl font-semibold">
                {r.decision === "pendiente" ? "Cargá las halladas para decidir" : r.decision === "aceptar" ? "Aceptar lote" : "Rechazar lote"}
              </p>
              {r.decision !== "pendiente" && (
                <button className="franja-cobre mt-3 h-11 w-full rounded font-semibold text-primary-foreground" onClick={async () => {
                  await t.registrarLote({ proveedor: prov, fecha: Date.now(), N: num(N), D: num(D), n: r.n, c: r.c, dMuestra: r.cienPorCiento ? num(D) : num(d), decision: r.decision as "aceptar" | "rechazar" });
                  toast.success("Lote registrado");
                }}>Registrar lote</button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="panel p-4">
          <h2 className="text-xl font-semibold">Plan de muestreo</h2>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left">{["Desde", "Hasta", "n", "c"].map((h) => <th key={h} className="etiqueta py-1">{h}</th>)}</tr></thead>
            <tbody>
              {plan.map((f, i) => (
                <tr key={i}>{(["min", "max", "n", "c"] as const).map((k) => (
                  <td key={k} className="py-1 pr-2"><input className="campo h-9" inputMode="numeric" value={f[k]} onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, [k]: Number(e.target.value) || 0 } : x)))} aria-label={`${k} fila ${i + 1}`} /></td>
                ))}</tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted-foreground">Más de 1.000 unidades: la app no decide.</p>
          <button className="mt-2 h-10 rounded bg-foreground px-4 text-sm text-background" onClick={async () => { await t.guardarPlan(plan); toast.success("Plan guardado"); }}>Guardar plan</button>
        </div>
        <div className="panel p-4">
          <h2 className="text-xl font-semibold">Lotes recibidos</h2>
          <p className="text-sm text-muted-foreground">{t.lotes.length} lotes · {aceptados} aceptados · {t.lotes.length - aceptados} rechazados</p>
          <ul className="mt-2 max-h-72 divide-y divide-border overflow-auto text-sm">
            {[...t.lotes].reverse().slice(0, 80).map((l) => (
              <li key={l.id} className="flex justify-between py-1.5">
                <span>{new Date(l.fecha).toLocaleDateString("es-AR")} · {l.proveedor}<span className="block text-xs text-muted-foreground">N {l.N} · n {l.n} · halladas {l.dMuestra}</span></span>
                <span className={`font-semibold ${l.decision === "aceptar" ? "text-success" : ""}`}>{l.decision === "aceptar" ? "Aceptado" : "Rechazado"}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
