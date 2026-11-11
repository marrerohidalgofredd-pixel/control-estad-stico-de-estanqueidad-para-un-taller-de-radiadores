import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Titulo } from "@/components/taller/Shell";
import { useTaller } from "@/components/taller/TallerProvider";
import { fmt } from "@/engine/rounding";
import { BANCOS, TIPOS, TIPO_POR_ID, TRABAJOS, type BancoId, type TipoPiezaId, type TipoTrabajo } from "@/engine/types";
import { cupoDiario, cupoRestante, validarRegistro, MSG } from "@/engine/validation";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Registrar prueba · Estanqueidad" },
      { name: "description", content: "Cargá la caída de presión de cada pieza con el cupo de cada banco a la vista." },
      { property: "og:title", content: "Registrar prueba · Estanqueidad" },
      { property: "og:description", content: "Registro de pruebas de estanqueidad del taller de radiadores." },
    ],
  }),
  component: Registrar,
});

function Registrar() {
  const t = useTaller();
  const [codigo, setCodigo] = useState("");
  const [tipo, setTipo] = useState<TipoPiezaId>("aluminio");
  const [trabajo, setTrabajo] = useState<TipoTrabajo>("soldadura");
  const [banco, setBanco] = useState<BancoId>("A");
  const [caida, setCaida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<number | null>(null);
  const [ultimoId, setUltimoId] = useState<number | null>(null);
  const ahora = Date.now();

  const tipoPorCodigo = useMemo(() => {
    const m = new Map<string, TipoPiezaId>();
    for (const p of t.pruebas) if (!m.has(p.codigoPieza)) m.set(p.codigoPieza, p.tipoPieza);
    return m;
  }, [t.pruebas]);
  const cupos = { A: cupoRestante(t.pruebas, "A", ahora), B: cupoRestante(t.pruebas, "B", ahora) };
  const otro: BancoId = banco === "A" ? "B" : "A";
  const existente = tipoPorCodigo.get(codigo.trim());
  const lse = t.lse[tipo];

  async function guardar(valor: number, fuga: boolean) {
    if (cupos[banco] === 0) { setError(MSG.cupo); return; }
    const p = await t.registrar({ codigoPieza: codigo, tipoPieza: tipo, tipoTrabajo: trabajo, bancoId: banco, operario: t.usuario, caidaMbar: valor, fugaFranca: fuga || undefined });
    setUltimoId(p.id);
    toast.success(`${p.codigoPieza} registrada: ${fmt(valor, 1)} mbar`, { description: valor > lse ? "No conforme: queda en espera de retest." : "Conforme." });
    setCodigo(""); setCaida("");
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = validarRegistro({ codigo, caidaTexto: caida, tipoPieza: tipo, lse, tipoExistente: existente });
    if (r.tipo === "error") return setError(r.mensaje);
    if (r.tipo === "confirmar") return setConfirmar(r.valor);
    void guardar(r.valor, false);
  }

  const ultimo = ultimoId && t.analisis ? Object.values(t.analisis.porTipo).flatMap((x) => x.puntos).find((p) => p.id === ultimoId) : null;
  const ultimaPrueba = t.pruebas.find((p) => p.id === ultimoId);
  const recientes = useMemo(() => [...t.pruebas].sort((a, b) => b.fechaHora - a.fechaHora || b.id - a.id).slice(0, 6), [t.pruebas]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section>
        <Titulo sub={cupoDiario(ahora) === 0 ? "Hoy el taller no prueba. Los bancos vuelven a tener cupo el lunes." : "Presión durante 5 minutos, caída en mbar con un decimal."}>Registrar prueba</Titulo>
        <form onSubmit={enviar} className="panel grid gap-4 p-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5">
              <span className="etiqueta">Código de pieza</span>
              <input className="campo font-mono" value={codigo} onChange={(e) => { setCodigo(e.target.value); if (tipoPorCodigo.get(e.target.value.trim())) setTipo(tipoPorCodigo.get(e.target.value.trim())!); }} placeholder="AL-010001" autoCapitalize="characters" />
              {existente && <span className="text-xs text-muted-foreground">Ya tiene pruebas: esta será un retest.</span>}
            </label>
            <label className="grid gap-1.5">
              <span className="etiqueta">Tipo de pieza</span>
              <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPiezaId)}>
                {TIPOS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
              <span className="text-xs text-muted-foreground">{fmt(TIPO_POR_ID[tipo].presionBar, 1)} bar · LSE {fmt(lse, 0)} mbar</span>
            </label>
            <label className="grid gap-1.5">
              <span className="etiqueta">Tipo de trabajo</span>
              <select className="campo" value={trabajo} onChange={(e) => setTrabajo(e.target.value as TipoTrabajo)}>
                {TRABAJOS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className="etiqueta">Operario</span>
              <input className="campo" value={t.usuario} readOnly aria-describedby="op-ayuda" />
              <span id="op-ayuda" className="text-xs text-muted-foreground">Se cambia arriba a la derecha.</span>
            </label>
          </div>
          <fieldset>
            <legend className="etiqueta mb-1.5">Banco</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {BANCOS.map((b) => (
                <label key={b.id} className={`panel flex cursor-pointer items-center justify-between gap-3 p-3 ${banco === b.id ? "ring-2 ring-ring" : ""} ${cupos[b.id] === 0 ? "cursor-not-allowed opacity-50" : ""}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="banco" value={b.id} checked={banco === b.id} disabled={cupos[b.id] === 0} onChange={() => setBanco(b.id)} />
                    <span className="text-sm">{b.nombre}</span>
                  </span>
                  <span className="text-right"><span className="cifra text-3xl">{cupos[b.id]}</span><span className="block text-xs text-muted-foreground">cupo hoy</span></span>
                </label>
              ))}
            </div>
            {cupos[banco] === 0 && cupos[otro] > 0 && (
              <p className="mt-2 text-sm">El banco {banco} no tiene cupo hoy. <button type="button" className="font-semibold text-accent underline" onClick={() => setBanco(otro)}>Usá el banco {otro} ({cupos[otro]} libres)</button></p>
            )}
          </fieldset>
          <label className="grid gap-1.5">
            <span className="etiqueta">Caída de presión (mbar)</span>
            <input className="campo cifra h-16 text-4xl" inputMode="decimal" value={caida} onChange={(e) => setCaida(e.target.value)} placeholder="0,0" />
          </label>
          {error && <p role="alert" className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{error}</p>}
          <button type="submit" disabled={cupos[banco] === 0} className="franja-cobre h-12 rounded font-display text-xl font-semibold text-primary-foreground disabled:opacity-50">Registrar prueba</button>
        </form>
      </section>
      <aside className="grid content-start gap-4">
        {ultimaPrueba && (
          <div className="panel p-4">
            <p className="etiqueta">Última registrada</p>
            <p className="mt-1 font-mono text-sm">{ultimaPrueba.codigoPieza}</p>
            <p className={`cifra mt-1 text-5xl ${ultimaPrueba.caidaMbar > t.lse[ultimaPrueba.tipoPieza] ? "text-destructive" : ""}`}>{fmt(ultimaPrueba.caidaMbar, 1)}<span className="text-xl"> mbar</span></p>
            <p className="mt-2 text-sm"><b>Especificación:</b> {ultimaPrueba.caidaMbar > t.lse[ultimaPrueba.tipoPieza] ? "no conforme, va a retest" : "conforme"}</p>
            <p className="text-sm"><b>Control:</b> {!ultimo ? (ultimaPrueba.esOriginal ? "calculando…" : "retest, no entra al gráfico") : ultimo.reglas.length || ultimo.fueraControl ? `alerta (regla ${ultimo.reglas.join(", ")})` : "dentro de control"}</p>
            <Link to="/pieza/$codigo" params={{ codigo: ultimaPrueba.codigoPieza }} className="mt-2 inline-block text-sm text-accent underline">Ver ficha</Link>
          </div>
        )}
        <div className="panel p-4">
          <p className="etiqueta mb-2">Últimas pruebas</p>
          <ul className="divide-y divide-border text-sm">
            {recientes.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-1.5">
                <Link to="/pieza/$codigo" params={{ codigo: p.codigoPieza }} className="font-mono">{p.codigoPieza}</Link>
                <span className={`cifra text-lg ${p.caidaMbar > t.lse[p.tipoPieza] ? "text-destructive" : ""}`}>{fmt(p.caidaMbar, 1)}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <AlertDialog open={confirmar !== null} onOpenChange={(o) => !o && setConfirmar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{MSG.fugaFranca}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmar !== null && `${fmt(confirmar, 1)} mbar es más de 10 veces la LSE (${fmt(lse, 0)}). Si confirmás, se guarda como no conforme y no entra al cálculo de límites.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Revisar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const v = confirmar!; setConfirmar(null); void guardar(v, true); }}>Sí, fuga franca</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
