import { analizar, type EntradaAnalisis } from "../engine/analyze";

self.onmessage = (e: MessageEvent<{ id: number; entrada: EntradaAnalisis }>) => {
  const t0 = performance.now();
  const resultado = analizar(e.data.entrada);
  (self as unknown as Worker).postMessage({ id: e.data.id, resultado, ms: performance.now() - t0 });
};
