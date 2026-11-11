export type TipoPiezaId = "cobre" | "aluminio" | "industrial" | "intercooler" | "enfriador" | "calefaccion";
export type TipoTrabajo = "fabricacion" | "soldadura" | "panal";
export type BancoId = "A" | "B";

export interface Prueba {
  id: number;
  codigoPieza: string;
  tipoPieza: TipoPiezaId;
  tipoTrabajo: TipoTrabajo;
  bancoId: BancoId;
  operario: string;
  caidaMbar: number;
  fechaHora: number; // epoch ms
  esOriginal: boolean;
  fugaFranca?: boolean;
}

export interface TipoPiezaInfo {
  id: TipoPiezaId;
  nombre: string;
  presionBar: number;
  lseDefecto: number;
  prefijo: string;
}

export const TIPOS: TipoPiezaInfo[] = [
  { id: "cobre", nombre: "Radiador cobre/bronce (camioneta)", presionBar: 1.5, lseDefecto: 20, prefijo: "CB" },
  { id: "aluminio", nombre: "Radiador aluminio (auto)", presionBar: 1.5, lseDefecto: 20, prefijo: "AL" },
  { id: "industrial", nombre: "Radiador maquinaria industrial", presionBar: 1.5, lseDefecto: 25, prefijo: "IN" },
  { id: "intercooler", nombre: "Intercooler de camión", presionBar: 2.5, lseDefecto: 30, prefijo: "IC" },
  { id: "enfriador", nombre: "Enfriador de aceite", presionBar: 3.0, lseDefecto: 25, prefijo: "EA" },
  { id: "calefaccion", nombre: "Radiador de calefacción", presionBar: 1.2, lseDefecto: 15, prefijo: "CA" },
];
export const TIPO_POR_ID = Object.fromEntries(TIPOS.map((t) => [t.id, t])) as Record<TipoPiezaId, TipoPiezaInfo>;
export const LSE_DEFECTO = Object.fromEntries(TIPOS.map((t) => [t.id, t.lseDefecto])) as Record<TipoPiezaId, number>;

export const TRABAJOS: { id: TipoTrabajo; nombre: string }[] = [
  { id: "fabricacion", nombre: "Fabricación nueva" },
  { id: "soldadura", nombre: "Reparación con soldadura" },
  { id: "panal", nombre: "Recambio de panal" },
];
export const OPERARIOS = ["Jonás", "Carla", "Ignacio", "Fernanda"];
export const BANCOS: { id: BancoId; nombre: string }[] = [
  { id: "A", nombre: "Banco A · tina de inmersión" },
  { id: "B", nombre: "Banco B · manómetro digital" },
];
