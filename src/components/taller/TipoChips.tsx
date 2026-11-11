import { TIPOS, type TipoPiezaId } from "@/engine/types";

export function TipoChips({ value, onChange }: { value: TipoPiezaId; onChange: (t: TipoPiezaId) => void }) {
  return (
    <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
      {TIPOS.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={`shrink-0 rounded border px-3 py-1.5 text-sm ${value === t.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
          {t.nombre.split(" (")[0]}
        </button>
      ))}
    </div>
  );
}
