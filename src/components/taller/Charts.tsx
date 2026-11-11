import type { Punto } from "@/engine/analyze";
import type { Limites } from "@/engine/imr";
import type { SemanaP } from "@/engine/pchart";
import { fmt } from "@/engine/rounding";

const W = 800, H = 240, PL = 44, PR = 70, PT = 12, PB = 22;

function escala(min: number, max: number) {
  const span = max - min || 1;
  return (v: number) => PT + (H - PT - PB) * (1 - (v - min) / span);
}

function Linea({ y, label, valor, clase, dash }: { y: number; label: string; valor: string; clase: string; dash?: boolean }) {
  return (
    <g>
      <line x1={PL} x2={W - PR} y1={y} y2={y} className={clase} strokeWidth={1.2} strokeDasharray={dash ? "5 4" : undefined} />
      <text x={W - PR + 4} y={y + 3} className="fill-foreground" fontSize={10}>{label} {valor}</text>
    </g>
  );
}

export function GraficoI({ puntos, limites, lse }: { puntos: Punto[]; limites: Limites | null; lse: number }) {
  const vals = puntos.map((p) => Math.min(p.x, lse * 1.6));
  const max = Math.max(lse * 1.05, limites?.lscX ?? 0, ...vals) * 1.05;
  const y = escala(0, max);
  const x = (i: number) => PL + ((W - PL - PR) * (i + 0.5)) / Math.max(1, puntos.length);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Gráfico de valores individuales">
      <rect x={PL} y={PT} width={W - PL - PR} height={H - PT - PB} className="fill-muted/40" />
      {[0, max / 2, max].map((v) => <text key={v} x={PL - 6} y={y(v) + 3} textAnchor="end" fontSize={10} className="fill-muted-foreground">{fmt(v, 0)}</text>)}
      <Linea y={y(lse)} label="LSE" valor={fmt(lse, 1)} clase="stroke-destructive" dash />
      {limites && <>
        <Linea y={y(limites.lscX)} label="LSCx" valor={fmt(limites.lscX, 3)} clase="stroke-accent" dash />
        <Linea y={y(limites.media)} label="LC" valor={fmt(limites.media, 3)} clase="stroke-foreground" />
        <Linea y={y(limites.licX)} label="LICx" valor={fmt(limites.licX, 3)} clase="stroke-accent" dash />
      </>}
      <polyline fill="none" className="stroke-muted-foreground" strokeWidth={1} points={puntos.map((p, i) => `${x(i)},${y(Math.min(p.x, max))}`).join(" ")} />
      {puntos.map((p, i) => {
        const alerta = p.fueraControl || p.reglas.length > 0;
        const cls = p.noConforme ? "fill-destructive stroke-destructive" : alerta ? "fill-warning stroke-foreground" : "fill-card stroke-foreground";
        return (
          <g key={p.id}>
            {alerta && <circle cx={x(i)} cy={y(Math.min(p.x, max))} r={7} className="fill-none stroke-warning" strokeWidth={2.5} />}
            <circle cx={x(i)} cy={y(Math.min(p.x, max))} r={p.fuga ? 5 : 3.2} className={cls} strokeWidth={1.2}>
              <title>{`${p.codigo}: ${fmt(p.x, 1)} mbar${p.reglas.length ? ` · regla ${p.reglas.join(", ")}` : ""}${p.noConforme ? " · no conforme" : ""}${p.fuga ? " · fuga franca" : ""}`}</title>
            </circle>
          </g>
        );
      })}
    </svg>
  );
}

export function GraficoMR({ puntos, limites }: { puntos: Punto[]; limites: Limites | null }) {
  const mrs = puntos.map((p) => p.mr ?? 0);
  const max = Math.max(limites?.lscMR ?? 0, ...mrs.map((m) => Math.min(m, (limites?.lscMR ?? m) * 2))) * 1.1 || 1;
  const y = escala(0, max);
  const x = (i: number) => PL + ((W - PL - PR) * (i + 0.5)) / Math.max(1, puntos.length);
  return (
    <svg viewBox={`0 0 ${W} ${H * 0.75}`} className="w-full" role="img" aria-label="Gráfico de rangos sucesivos">
      <g transform="scale(1,0.75)">
        <rect x={PL} y={PT} width={W - PL - PR} height={H - PT - PB} className="fill-muted/40" />
        {limites && <>
          <Linea y={y(limites.lscMR)} label="LSC MR" valor={fmt(limites.lscMR, 3)} clase="stroke-accent" dash />
          <Linea y={y(limites.mrBar)} label="MR̄" valor={fmt(limites.mrBar, 4)} clase="stroke-foreground" />
        </>}
        <polyline fill="none" className="stroke-muted-foreground" points={puntos.map((p, i) => (p.mr === null ? "" : `${x(i)},${y(Math.min(p.mr, max))}`)).join(" ")} />
        {puntos.map((p, i) => p.mr !== null && (
          <circle key={p.id} cx={x(i)} cy={y(Math.min(p.mr, max))} r={3} className={p.mrFuera ? "fill-warning stroke-foreground" : "fill-card stroke-foreground"}>
            <title>{`${p.codigo}: MR ${fmt(p.mr, 1)}`}</title>
          </circle>
        ))}
      </g>
    </svg>
  );
}

export function GraficoP({ semanas, pBar }: { semanas: SemanaP[]; pBar: number }) {
  const max = Math.max(...semanas.map((s) => Math.max(s.lsc, s.p)), 0.05) * 1.1;
  const y = escala(0, max);
  const w = (W - PL - PR) / Math.max(1, semanas.length);
  const x = (i: number) => PL + w * (i + 0.5);
  const escalon = (k: "lsc" | "lic") => semanas.map((s, i) => `${PL + w * i},${y(s[k])} ${PL + w * (i + 1)},${y(s[k])}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Carta p semanal">
      <rect x={PL} y={PT} width={W - PL - PR} height={H - PT - PB} className="fill-muted/40" />
      {[0, max / 2, max].map((v) => <text key={v} x={PL - 6} y={y(v) + 3} textAnchor="end" fontSize={10} className="fill-muted-foreground">{fmt(v, 2)}</text>)}
      <polyline fill="none" className="stroke-accent" strokeWidth={1.2} points={escalon("lsc")} />
      <polyline fill="none" className="stroke-accent" strokeWidth={1.2} points={escalon("lic")} />
      <Linea y={y(pBar)} label="p̄" valor={fmt(pBar, 4)} clase="stroke-foreground" />
      <polyline fill="none" className="stroke-muted-foreground" points={semanas.map((s, i) => `${x(i)},${y(s.p)}`).join(" ")} />
      {semanas.map((s, i) => (
        <circle key={s.semana} cx={x(i)} cy={y(s.p)} r={s.fuera ? 5 : 3} className={s.fuera ? "fill-warning stroke-foreground" : "fill-card stroke-foreground"}>
          <title>{`Semana ${s.semana}: p ${fmt(s.p, 4)} · n ${s.n} · LSC ${fmt(s.lsc, 4)}`}</title>
        </circle>
      ))}
    </svg>
  );
}
