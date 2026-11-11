import { Link, Outlet } from "@tanstack/react-router";
import { Redo2, Undo2 } from "lucide-react";
import { OPERARIOS } from "@/engine/types";
import { fmt } from "@/engine/rounding";
import { useTaller } from "./TallerProvider";

const NAV = [
  { to: "/", label: "Registrar" },
  { to: "/grafico", label: "Gráfico I-MR" },
  { to: "/carta-p", label: "Carta p" },
  { to: "/capacidad", label: "Capacidad" },
  { to: "/piezas", label: "Piezas" },
  { to: "/lotes", label: "Lotes" },
  { to: "/historial", label: "Historial" },
  { to: "/ajustes", label: "Ajustes" },
] as const;

export function Shell() {
  const t = useTaller();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[13rem_1fr]">
      <aside className="hidden md:flex md:flex-col bg-sidebar text-sidebar-foreground">
        <div className="franja-cobre h-1.5" />
        <div className="p-4">
          <p className="font-display text-2xl font-semibold leading-none">Estanqueidad</p>
          <p className="mt-1 text-xs opacity-70">Taller de radiadores · Gran Concepción</p>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/" }} className="rounded px-3 py-2 text-sm hover:bg-sidebar-accent" activeProps={{ className: "bg-sidebar-accent text-sidebar-primary font-semibold" }}>
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
          <div className="franja-cobre h-1 md:hidden" />
          <div className="flex items-center gap-2 px-3 py-2">
            <p className="font-display text-xl font-semibold md:hidden">Estanqueidad</p>
            <div className="ml-auto flex items-center gap-1.5">
              <label className="sr-only" htmlFor="usuario">Operario</label>
              <select id="usuario" value={t.usuario} onChange={(e) => t.setUsuario(e.target.value)} className="h-9 rounded border border-input bg-card px-2 text-sm">
                {OPERARIOS.map((o) => <option key={o}>{o}</option>)}
              </select>
              <button aria-label="Deshacer" title={`Deshacer (${t.pasosDeshacer})`} disabled={!t.pasosDeshacer} onClick={t.deshacer} className="grid h-9 w-9 place-items-center rounded border border-input bg-card disabled:opacity-40"><Undo2 className="h-4 w-4" /></button>
              <button aria-label="Rehacer" title={`Rehacer (${t.pasosRehacer})`} disabled={!t.pasosRehacer} onClick={t.rehacer} className="grid h-9 w-9 place-items-center rounded border border-input bg-card disabled:opacity-40"><Redo2 className="h-4 w-4" /></button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:hidden">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/" }} className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-sm" activeProps={{ className: "bg-foreground text-background border-foreground" }}>
                {n.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-6xl p-3 md:p-6">
          {t.fase === "error" ? (
            <div role="alert" className="panel border-destructive p-5">
              <h2 className="text-2xl font-semibold text-destructive">No se puede guardar en este navegador</h2>
              <p className="mt-2">{t.error}</p>
            </div>
          ) : t.fase !== "listo" ? (
            <div className="panel p-8 text-center">
              <p className="cifra text-3xl">{t.fase === "sembrando" ? "Generando 24.000 pruebas de ejemplo…" : "Abriendo el cuaderno…"}</p>
              <p className="mt-2 text-sm text-muted-foreground">Solo la primera vez. Los datos quedan guardados en este navegador.</p>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
        <footer className="px-4 pb-6 text-center text-xs text-muted-foreground">
          {t.analisis ? `${t.analisis.totalPruebas.toLocaleString("es-AR")} pruebas · ${t.analisis.totalPiezas.toLocaleString("es-AR")} piezas · recálculo ${t.ms !== null ? fmt(t.ms, 0) : "–"} ms` : ""}
          {t.calculando ? " · calculando…" : ""}
        </footer>
      </div>
    </div>
  );
}

export function Titulo({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-4">
      <h1 className="text-3xl font-semibold md:text-4xl">{children}</h1>
      {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Cifra({ label, value, sub, tono }: { label: string; value: string; sub?: string; tono?: "fuga" | "alerta" | "ok" }) {
  const c = tono === "fuga" ? "text-destructive" : tono === "alerta" ? "text-warning-foreground" : tono === "ok" ? "text-success" : "";
  return (
    <div className="panel px-3 py-2.5">
      <p className="etiqueta">{label}</p>
      <p className={`cifra mt-1 text-3xl ${c}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function SinAnalisis() {
  return <p className="panel p-6 text-muted-foreground">Calculando…</p>;
}
