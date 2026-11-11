import type { TipoPiezaId } from "./types";

export const MSG = {
  negativa: "La caída no puede ser negativa, revisá el manómetro",
  decimales: "La caída se carga con un decimal",
  codigo: "Cada pieza necesita un código único sin espacios",
  otroTipo: "Esta pieza está registrada como otro tipo",
  fugaFranca: "¿La pieza tiene una fuga franca?",
  sinLimites: "Límites disponibles desde la prueba 8",
  sinPruebasDia: "No hubo pruebas ese día",
  invalida: "Ingresá la caída en mbar, por ejemplo 5,5",
  cupo: "Este banco no tiene cupo hoy",
};

export function validarCodigo(codigo: string): string | null {
  return !codigo || /\s/.test(codigo) ? MSG.codigo : null;
}

export function parsearCaida(texto: string): { valor: number } | { error: string } {
  const t = texto.trim().replace(",", ".");
  if (t.startsWith("-")) return { error: MSG.negativa };
  if (/^\d+\.\d{2,}$/.test(t)) return { error: MSG.decimales };
  if (!/^\d+(\.\d)?$/.test(t)) return { error: MSG.invalida };
  return { valor: Number(t) };
}

export type ResultadoValidacion =
  | { tipo: "error"; mensaje: string }
  | { tipo: "confirmar"; mensaje: string; valor: number }
  | { tipo: "ok"; valor: number };

export function validarRegistro(args: {
  codigo: string;
  caidaTexto: string;
  tipoPieza: TipoPiezaId;
  lse: number;
  tipoExistente?: TipoPiezaId;
}): ResultadoValidacion {
  const ec = validarCodigo(args.codigo);
  if (ec) return { tipo: "error", mensaje: ec };
  if (args.tipoExistente && args.tipoExistente !== args.tipoPieza) return { tipo: "error", mensaje: MSG.otroTipo };
  const c = parsearCaida(args.caidaTexto);
  if ("error" in c) return { tipo: "error", mensaje: c.error };
  if (c.valor > 10 * args.lse) return { tipo: "confirmar", mensaje: MSG.fugaFranca, valor: c.valor };
  return { tipo: "ok", valor: c.valor };
}

export function cupoDiario(ts: number): number {
  const d = new Date(ts).getDay();
  return d === 0 ? 0 : d === 6 ? 6 : 14;
}

export function mismoDia(a: number, b: number): boolean {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function cupoRestante(pruebas: { bancoId: string; fechaHora: number }[], banco: string, ahora: number): number {
  let usadas = 0;
  for (const p of pruebas) if (p.bancoId === banco && mismoDia(p.fechaHora, ahora)) usadas++;
  return Math.max(0, cupoDiario(ahora) - usadas);
}
