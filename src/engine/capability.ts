export type ClaseCapacidad = "capaz" | "condicional" | "no capaz";
export type Capacidad =
  | { estado: "ok"; cpu: number; clase: ClaseCapacidad }
  | { estado: "sin-variacion"; mensaje: string };

export const MSG_SIN_VARIACION = "Sin variación medible entre pruebas";

export function clasificarCpu(cpu: number): ClaseCapacidad {
  return cpu >= 1.33 ? "capaz" : cpu >= 1 ? "condicional" : "no capaz";
}

export function capacidad(lse: number, media: number, sigma: number, mrBar: number): Capacidad {
  if (mrBar === 0) return { estado: "sin-variacion", mensaje: MSG_SIN_VARIACION };
  const cpu = (lse - media) / (3 * sigma);
  return { estado: "ok", cpu, clase: clasificarCpu(cpu) };
}
