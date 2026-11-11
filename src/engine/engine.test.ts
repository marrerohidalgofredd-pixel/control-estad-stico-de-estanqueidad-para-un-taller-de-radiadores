import { describe, expect, it } from "vitest";
import { roundHalfUp, fmt } from "./rounding";
import { calcularLimites, estadisticosIMR, evaluarReglas } from "./imr";
import { capacidad, clasificarCpu, MSG_SIN_VARIACION } from "./capability";
import { cartaP, claveSemana } from "./pchart";
import { evaluarLote, pAceptBinom, pAceptHiper, MSG_FUERA_TABLA, MSG_DEF_MUESTRA } from "./acceptance";
import { MSG, validarRegistro, parsearCaida, cupoRestante, cupoDiario } from "./validation";
import { separarOriginales, agruparPorPieza, estadoPieza, originalesInconsistentes } from "./pieces";
import { analizar } from "./analyze";
import { estadoAl, inversa, aplicarEvento, type Evento } from "./replay";
import { generarSemilla, mulberry32 } from "./seed";
import { LSE_DEFECTO, type Prueba, type TipoPiezaId } from "./types";

const r = roundHalfUp;
let nid = 1;
const T0 = new Date(2025, 5, 2, 10).getTime();
function pr(codigo: string, caida: number, i: number, tipo: TipoPiezaId = "aluminio", extra: Partial<Prueba> = {}): Prueba {
  return { id: nid++, codigoPieza: codigo, tipoPieza: tipo, tipoTrabajo: "soldadura", bancoId: "A", operario: "Carla", caidaMbar: caida, fechaHora: T0 + i * 60000, esOriginal: true, ...extra };
}

describe("redondeo half-up", () => {
  it("redondea 0,5 hacia arriba", () => {
    expect(r(2.345, 2)).toBe(2.35);
    expect(r(0.18255, 4)).toBe(0.1826);
    expect(r(-1.1385, 3)).toBe(-1.139);
    expect(fmt(0, 3)).toBe("0,000");
  });
});

describe("Caso 1: LIC negativo", () => {
  const v = [6.0, 4.5, 7.5, 5.0, 3.0, 8.0, 6.5, 4.0, 5.5, 9.5, 5.0, 6.0];
  const L = calcularLimites(v)!;
  it("límites exactos", () => {
    expect(r(L.media, 3)).toBe(5.875);
    expect(r(L.mrBar, 4)).toBe(2.6364);
    expect(r(L.lscX, 3)).toBe(12.888);
    expect(r(L.licX, 3)).toBe(0);
    expect(r(L.licXSinRecortar, 3)).toBe(-1.138);
    expect(r(L.lscMR, 3)).toBe(8.613);
    expect(r(L.sigma, 4)).toBe(2.3372);
    expect(L.preliminares).toBe(true);
  });
  it("Cpu 2,01 capaz", () => {
    const c = capacidad(20, L.media, L.sigma, L.mrBar);
    expect(c.estado === "ok" && r(c.cpu, 2)).toBe(2.01);
    expect(c.estado === "ok" && c.clase).toBe("capaz");
  });
  it("sin reglas disparadas", () => {
    expect(evaluarReglas(v, L.media, L.sigma).flat()).toEqual([]);
  });
});

describe("Caso 2: carta p con n por semana", () => {
  const s = [[40, 2], [55, 3], [30, 1], [62, 4], [25, 5], [48, 2]].map(([n, d], i) => ({ semana: `S${i + 1}`, n, d }));
  const c = cartaP(s);
  it("p-barra y LSC por semana", () => {
    expect(r(c.pBar, 4)).toBe(0.0654);
    expect(c.semanas.map((x) => r(x.lsc, 4))).toEqual([0.1826, 0.1654, 0.2008, 0.1596, 0.2137, 0.1724]);
    expect(c.semanas.every((x) => x.lic === 0)).toBe(true);
  });
  it("semana 5 dentro de su límite (un n promedio la marcaría)", () => {
    expect(r(c.semanas[4].p, 4)).toBe(0.2);
    expect(c.semanas[4].fuera).toBe(false);
    expect(c.semanas.some((x) => x.fuera)).toBe(false);
    const lscPromedio = c.pBar + 3 * Math.sqrt((c.pBar * (1 - c.pBar)) / (260 / 6));
    expect(r(lscPromedio, 4)).toBe(0.178);
    expect(c.semanas[4].p > lscPromedio).toBe(true);
  });
  it("semanas vacías se omiten sin cortar el cálculo", () => {
    const c2 = cartaP([...s.slice(0, 2), { semana: "vacía", n: 0, d: 0 }, ...s.slice(2)]);
    expect(c2.semanas.length).toBe(6);
    expect(c2.semanas.map((x) => r(x.lsc, 4))).toEqual(c.semanas.map((x) => r(x.lsc, 4)));
  });
  it("la semana va de lunes a sábado", () => {
    expect(claveSemana(new Date(2025, 5, 7, 12).getTime())).toBe("2025-06-02");
    expect(claveSemana(new Date(2025, 5, 2, 12).getTime())).toBe("2025-06-02");
  });
});

describe("Caso 3: hipergeométrica en lotes chicos", () => {
  it.each([[50, 2, 0.7029, 0.7214], [50, 5, 0.4015, 0.4305], [200, 8, 0.7171, 0.7214]])("N=%i D=%i", (N, D, h, b) => {
    expect(r(pAceptHiper(N, D, 8, 0), 4)).toBe(h);
    expect(r(pAceptBinom(8, D / N, 0), 4)).toBe(b);
  });
  it("plan de tabla y decisiones", () => {
    const a = evaluarLote(50, 2);
    expect(a.estado === "ok" && [a.n, a.c, r(a.pHiper, 4)]).toEqual([8, 0, 0.7029]);
    expect(evaluarLote(1001, 0)).toEqual({ estado: "fuera-tabla", mensaje: MSG_FUERA_TABLA });
    expect(evaluarLote(50, 2, undefined, 9)).toEqual({ estado: "error", mensaje: MSG_DEF_MUESTRA });
    const b = evaluarLote(300, 10, undefined, 1);
    expect(b.estado === "ok" && b.decision).toBe("aceptar");
    const c = evaluarLote(300, 10, undefined, 2);
    expect(c.estado === "ok" && c.decision).toBe("rechazar");
  });
  it("lote más chico que la muestra: 100 %", () => {
    const plan = [{ min: 2, max: 50, n: 8, c: 0 }];
    const a = evaluarLote(5, 0, plan);
    expect(a.estado === "ok" && [a.n, a.cienPorCiento, a.decision, a.pHiper]).toEqual([5, true, "aceptar", 1]);
    const b = evaluarLote(5, 1, plan);
    expect(b.estado === "ok" && b.decision).toBe("rechazar");
  });
});

describe("Caso 4: retests y especificación contra control", () => {
  const reg = [["R-201", 5], ["R-202", 22], ["R-203", 6], ["R-202", 7], ["R-204", 4], ["R-205", 6], ["R-203", 5.5], ["R-206", 5]] as const;
  const pruebas = reg.map(([c, x], i) => pr(c, x, i));
  const { originales, retests } = separarOriginales(pruebas);
  it("separa originales y retests", () => {
    expect(originales.map((p) => [p.codigoPieza, p.caidaMbar])).toEqual([["R-201", 5], ["R-202", 22], ["R-203", 6], ["R-204", 4], ["R-205", 6], ["R-206", 5]]);
    expect(retests.map((p) => [p.codigoPieza, p.caidaMbar])).toEqual([["R-202", 7], ["R-203", 5.5]]);
  });
  it("estadísticos con primeras pruebas", () => {
    const e = estadisticosIMR(originales.map((p) => p.caidaMbar));
    expect([r(e.media, 3), r(e.mrBar, 4), r(e.lscX, 3), r(e.licX, 3), r(e.lscMR, 3)]).toEqual([8, 7.6, 28.216, 0, 24.829]);
    expect(e.lscX > 22).toBe(true);
    const mezcla = estadisticosIMR(pruebas.map((p) => p.caidaMbar));
    expect([r(mezcla.media, 3), r(mezcla.mrBar, 4)]).toEqual([7.563, 5.7143]);
  });
  it("R-202 espera retest hasta su 7,0", () => {
    const g = agruparPorPieza(pruebas.slice(0, 3));
    expect(estadoPieza(g.get("R-202")!, 20)).toBe("espera retest");
    expect(estadoPieza(agruparPorPieza(pruebas).get("R-202")!, 20)).toBe("conforme");
  });
  it("en pantalla con 6 primeras no hay límites", () => {
    const a = analizar({ pruebas, lse: LSE_DEFECTO });
    expect(a.porTipo.aluminio.limites).toBeNull();
    expect(a.porTipo.aluminio.puntos.length).toBe(6);
    expect(a.porTipo.aluminio.puntos[1].noConforme).toBe(true);
  });
});

describe("Western Electric", () => {
  it("regla 1, 2, 3 y 4", () => {
    const m = 10, s = 1;
    expect(evaluarReglas([13.5], m, s)[0]).toContain(1);
    expect(evaluarReglas([12.5, 9, 12.5], m, s)[2]).toContain(2);
    expect(evaluarReglas([11.5, 11.5, 9, 11.5, 11.5], m, s)[4]).toContain(3);
    expect(evaluarReglas(Array(8).fill(10.2), m, s)[7]).toContain(4);
    expect(evaluarReglas(Array(7).fill(10.2), m, s).flat()).toEqual([]);
    expect(evaluarReglas([13], m, s)[0]).toEqual([2].filter(() => false)); // exactamente 3σ no es «más allá»
  });
  it("lado inferior usa zonas sin recortar", () => {
    expect(evaluarReglas([-0.1, 0.5, -0.1], 2, 1)[2]).toContain(2);
  });
});

describe("capacidad", () => {
  it("clasificación sin redondear", () => {
    expect(clasificarCpu(1.329999)).toBe("condicional");
    expect(clasificarCpu(1.33)).toBe("capaz");
    expect(clasificarCpu(0.9999)).toBe("no capaz");
    expect(capacidad(20, 5, 0, 0)).toEqual({ estado: "sin-variacion", mensaje: MSG_SIN_VARIACION });
  });
});

describe("validaciones borde", () => {
  const base = { codigo: "R-1", tipoPieza: "aluminio" as const, lse: 20 };
  it("mensajes exactos", () => {
    expect(validarRegistro({ ...base, caidaTexto: "-1" })).toEqual({ tipo: "error", mensaje: "La caída no puede ser negativa, revisá el manómetro" });
    expect(validarRegistro({ ...base, caidaTexto: "5,25" })).toEqual({ tipo: "error", mensaje: "La caída se carga con un decimal" });
    expect(validarRegistro({ ...base, codigo: "", caidaTexto: "5" })).toEqual({ tipo: "error", mensaje: "Cada pieza necesita un código único sin espacios" });
    expect(validarRegistro({ ...base, codigo: "R 1", caidaTexto: "5" }).tipo).toBe("error");
    expect(validarRegistro({ ...base, caidaTexto: "5", tipoExistente: "cobre" })).toEqual({ tipo: "error", mensaje: "Esta pieza está registrada como otro tipo" });
    expect(validarRegistro({ ...base, caidaTexto: "201" })).toEqual({ tipo: "confirmar", mensaje: "¿La pieza tiene una fuga franca?", valor: 201 });
    expect(validarRegistro({ ...base, caidaTexto: "5,5" })).toEqual({ tipo: "ok", valor: 5.5 });
    expect(parsearCaida("abc")).toEqual({ error: MSG.invalida });
  });
  it("cupos 14 L-V, 6 sábado, 0 domingo", () => {
    const lun = new Date(2025, 5, 2, 11).getTime();
    expect(cupoDiario(lun)).toBe(14);
    expect(cupoDiario(new Date(2025, 5, 7).getTime())).toBe(6);
    expect(cupoDiario(new Date(2025, 5, 8).getTime())).toBe(0);
    const usadas = Array.from({ length: 14 }, () => ({ bancoId: "A", fechaHora: lun }));
    expect(cupoRestante(usadas, "A", lun)).toBe(0);
    expect(cupoRestante(usadas, "B", lun)).toBe(14);
  });
  it("fuga franca excluida de los límites pero en el gráfico", () => {
    const v = [5, 6, 5, 6, 5, 6, 5, 6];
    const ps = [...v.map((x, i) => pr(`F-${i}`, x, i)), pr("F-X", 250, 3.5, "aluminio", { fugaFranca: true })];
    const a = analizar({ pruebas: ps, lse: LSE_DEFECTO });
    expect(a.porTipo.aluminio.limites!.media).toBe(5.5);
    expect(a.porTipo.aluminio.puntos.find((p) => p.fuga)?.noConforme).toBe(true);
  });
  it("editar LSE no cambia límites y recalcula conformidad", () => {
    const ps = [5, 6, 5, 6, 5, 6, 5, 18].map((x, i) => pr(`L-${i}`, x, i));
    const a = analizar({ pruebas: ps, lse: LSE_DEFECTO });
    const b = analizar({ pruebas: ps, lse: { ...LSE_DEFECTO, aluminio: 15 } });
    expect(b.porTipo.aluminio.limites).toEqual(a.porTipo.aluminio.limites);
    expect(a.esperaRetest.length).toBe(0);
    expect(b.esperaRetest.map((x) => x.codigo)).toEqual(["L-7"]);
  });
  it("límites se congelan en 20", () => {
    const v = Array.from({ length: 30 }, (_, i) => (i < 20 ? 5 + (i % 2) : 50));
    const L = calcularLimites(v)!;
    expect([L.n, L.congelado, L.preliminares, L.media]).toEqual([20, true, false, 5.5]);
    expect(calcularLimites(v.slice(0, 7))).toBeNull();
  });
});

describe("conflictos entre pestañas", () => {
  it("la más temprana queda original; a igual ms, id menor", () => {
    const a = pr("D-1", 5, 0, "aluminio", { id: 900 });
    const b = pr("D-1", 6, 0, "aluminio", { id: 901 });
    const fix = originalesInconsistentes([b, a]);
    expect(fix.map((p) => [p.id, p.esOriginal])).toEqual([[901, false]]);
    const c = pr("D-2", 5, 2, "aluminio", { id: 1000 });
    const d = pr("D-2", 6, 1, "aluminio", { id: 1001 });
    expect(separarOriginales([c, d]).originales[0].id).toBe(1001);
  });
});

describe("historial", () => {
  const p1 = pr("H-1", 5, 0);
  const ev = (id: number, tipo: Evento["tipo"], fechaHora: number, valorAnterior: unknown, valorNuevo: unknown): Evento => ({ id, usuario: "Carla", fechaHora, tipo, entidad: "x", valorAnterior, valorNuevo });
  it("estado al… reproduce desde la instantánea y filtra por fecha", () => {
    const snap = { id: 1, eventoId: 1, fechaHora: 0, pruebas: [p1, pr("H-1", 4, 100000)], lse: LSE_DEFECTO };
    const e = [ev(2, "editarCaida", T0 + 1000, p1, { ...p1, caidaMbar: 7 })];
    const s = estadoAl([snap], e, T0 + 5000);
    expect(s.pruebas.map((p) => p.caidaMbar)).toEqual([7]);
    expect(s.mensaje).toBeNull();
    expect(estadoAl([snap], e, T0 - 86400000 * 2).mensaje).toBe(MSG.sinPruebasDia);
  });
  it("eventos compensatorios", () => {
    const crear = ev(1, "crearPrueba", 1, null, p1);
    const inv = inversa(crear)!;
    expect(inv.tipo).toBe("borrarPrueba");
    const st = { pruebas: new Map<number, Prueba>(), lse: LSE_DEFECTO };
    aplicarEvento(st, crear);
    aplicarEvento(st, { ...crear, ...inv, id: 2 });
    expect(st.pruebas.size).toBe(0);
    aplicarEvento(st, ev(3, "editarLSE", 1, { tipo: "aluminio", lse: 20 }, { tipo: "aluminio", lse: 18 }));
    expect(st.lse.aluminio).toBe(18);
    expect(inversa(ev(4, "editarLSE", 1, 1, 2))!.valorNuevo).toBe(1);
    expect(inversa(ev(5, "semilla", 1, 1, 2))).toBeNull();
    expect(inversa(ev(6, "borrarPrueba", 1, p1, null))!.tipo).toBe("crearPrueba");
  });
});

describe("semilla y rendimiento", () => {
  it("mulberry32 es determinista", () => {
    const a = mulberry32(1990), b = mulberry32(1990);
    expect([a(), a()]).toEqual([b(), b()]);
  });
  it("24.000 pruebas reproducibles, 600 lotes, análisis completo < 1,5 s", () => {
    const { pruebas, lotes } = generarSemilla();
    expect(pruebas.length).toBe(24000);
    expect(lotes.length).toBe(600);
    expect(pruebas[0].fechaHora).toBeGreaterThanOrEqual(new Date(2023, 0, 2).getTime());
    expect(generarSemilla().pruebas[12345]).toEqual(pruebas[12345]);
    const t = performance.now();
    const a = analizar({ pruebas, lse: LSE_DEFECTO });
    expect(performance.now() - t).toBeLessThan(1500);
    const fallas = a.cartaP.semanas.reduce((s, w) => s + w.d, 0) / a.cartaP.semanas.reduce((s, w) => s + w.n, 0);
    expect(fallas).toBeGreaterThan(0.04);
    expect(fallas).toBeLessThan(0.1);
    expect(Object.values(a.porTipo).every((t) => t.limites && t.limites.licX >= 0)).toBe(true);
  });
});
