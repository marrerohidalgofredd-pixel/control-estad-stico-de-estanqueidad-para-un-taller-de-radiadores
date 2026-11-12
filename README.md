# Estanqueidad — control estadístico del taller de radiadores

App web 100 % en el navegador para un taller de Gran Concepción: registra pruebas de estanqueidad y controla el proceso con I-MR, Western Electric, carta p semanal, Cpu y recepción de lotes.

## Pantallas
Registrar · Gráfico I-MR · Carta p · Capacidad · Piezas (lista virtualizada + espera retest + ficha) · Lotes · Historial / «Estado al…» · Ajustes (LSE).

## Motor (`src/engine`, TypeScript puro, corre en `src/worker/engine.worker.ts`)
- Solo primeras pruebas (orden: fecha y hora, desempate id menor) entran a I-MR, Cpu y carta p.
- MR_i = |x_i − x_(i−1)|; LSCx = x̄ + 2,66·MR̄; LICx = máx(0, x̄ − 2,66·MR̄) (se guarda el valor sin recortar); LSC_MR = 3,267·MR̄; σ = MR̄/1,128.
- Límites con las primeras 20 de cada tipo (8–19 = preliminares), se congelan en IndexedDB. Fugas francas (>10×LSE confirmadas) quedan fuera del cálculo.
- Western Electric 1–4 con LC a 3 decimales, σ a 4, tolerancia 1e-9, zonas inferiores sin recortar.
- Cpu = (LSE − x̄)/(3σ): ≥1,33 capaz, ≥1 condicional, <1 no capaz. MR̄ = 0 → «Sin variación medible entre pruebas».
- Carta p: semana lunes–sábado, LSC_i/LIC_i con el n de cada semana.
- Lotes: plan configurable (2–50: 8/0, 51–200: 13/0, 201–1000: 20/1), hipergeométrica exacta, binomial de comparación, 100 % si n > N, >1000 fuera de tabla.
- Redondeo half-up solo al mostrar.

### Valores de los casos (verificados en `src/engine/engine.test.ts`)
| Caso | Resultado |
|---|---|
| 1 | x̄ 5,875 · MR̄ 2,6364 · LSCx 12,888 · LICx 0,000 (sin recortar −1,138) · LSC_MR 8,613 · σ 2,3372 · Cpu 2,01 capaz |
| 2 | p̄ 0,0654 · LSC 0,1826/0,1654/0,2008/0,1596/0,2137/0,1724 (con n promedio daría 0,1780) |
| 3 | 50/2: 0,7029 vs 0,7214 · 50/5: 0,4015 vs 0,4305 · 200/8: 0,7171 vs 0,7214 |
| 4 | x̄ 8,000 · MR̄ 7,6000 · LSCx 28,216 · LICx 0,000 (sin recortar −12,216) · LSC_MR 24,829 |

## Datos
IndexedDB (`taller-estanqueidad`): piezas, pruebas, límites, lotes, eventos, instantáneas, config. Cada cambio es un evento inmutable; deshacer/rehacer genera eventos compensatorios; instantánea cada 500 eventos. Semilla mulberry32(1990): 24.000 pruebas desde 02/01/2023, 600 lotes.

## Dos pestañas (BroadcastChannel)
Registro simultáneo de la misma pieza: se guardan ambas, la más temprana (o id menor) queda original. Edición simultánea: gana la caída mayor y ambas pestañas ven un aviso. Todo queda en el historial.

## Pruebas
`bunx vitest run --coverage` (umbral 80 % sobre el motor).
