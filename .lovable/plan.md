# Control estadístico de estanqueidad — Taller de radiadores

App 100% en el navegador (sin servidor): motor estadístico puro en un Web Worker, datos en IndexedDB, sincronización entre pestañas.

## Pantallas (navegación inferior en móvil, lateral en escritorio)
1. **Registrar prueba** — código, tipo, trabajo, banco (con cupo restante; banco en 0 deshabilitado y sugerencia del otro), operario, caída (1 decimal). Validaciones con los mensajes exactos del escenario, incluida la confirmación «¿La pieza tiene una fuga franca?».
2. **Gráfico I-MR** por tipo — individuales y rangos sucesivos, LC/LSCx/LICx/LSC_MR, puntos fuera de control y reglas WE 1-4 resaltadas, no conformes marcados aparte (rojo solo para fugas). «Límites disponibles desde la prueba 8» y marca «preliminares» 8-19.
3. **Carta p semanal** (lun-sáb), límites por semana, semanas vacías omitidas.
4. **Capacidad** — Cpu, clasificación, «Sin variación medible entre pruebas».
5. **Piezas** — lista virtualizada de 24.000 pruebas, filtro «espera retest», ficha con original destacada y retests aparte.
6. **Recepción de lotes** — tabla de plan configurable, n, c, P(acept.) hipergeométrica y binomial, decisión, 100 % si n>N, «Lote fuera de tabla: revisá el plan».
7. **Historial y «Estado al…»** — eventos, deshacer/rehacer ≥50, reproducción desde instantánea, «No hubo pruebas ese día».
8. **Configuración** — editar LSE por tipo (no cambia límites, recalcula Cpu/conformidad).

## Reglas del motor
Todas las del escenario: solo primeras pruebas en I-MR/p/Cpu; límites congelados con primeras 20 (o 8-19 preliminares); LIC recortado a 0 guardando valor sin recortar; zonas WE con LC a 3 decimales y sigma a 4, tolerancia 1e-9; fugas francas fuera del cálculo de límites; p por semana con n_i propio; hipergeométrica exacta; redondeo half-up solo al mostrar.

## Datos de ejemplo
Semilla mulberry32(1990): 24.000 pruebas desde 02/01/2023 según cupos, reparto por tipo, lognormal (mediana 30 % LSE, σ 0,35), 6 % fallas + 1 % segundo retest, 2 periodos de 3 semanas aluminio +40 %, banco B +3 mbar 10 días, 600 lotes p=2 %. Se carga en el primer arranque.

## Concurrencia entre pestañas
BroadcastChannel: registro duplicado → ambas guardadas, la más temprana (o id menor) es original; edición simultánea → gana la caída mayor, aviso con ambos valores; todo al historial. Aviso si IndexedDB está bloqueado.

## Diseño
Fondo #F7F7F5, tinta #22313F, cobre #B87333, aluminio #D9D9D6, azul #3A7CA5, ámbar #E3B23C (alertas de control), rojo #C0392B solo fugas. Barlow Condensed títulos, Inter texto. Cifras grandes, tono de taller, usable desde 360 px.

## Detalles técnicos
- `src/engine/` TS puro (imr, westernElectric, capability, pChart, acceptance, rounding, seed, replay) sin DOM ni IndexedDB.
- `src/worker/engine.worker.ts` recálculo completo <1,5 s; UI nunca bloqueada.
- `src/db/` con `idb`: stores piezas, pruebas, limites, lotes, eventos, instantaneas (cada 500 eventos); deshacer = evento compensatorio.
- Vitest: casos 1-4 con valores exactos (caso 2 falla con n promedio, caso 4 falla mezclando retests), casos borde, conflictos, cobertura ≥80 % del motor (`@vitest/coverage-v8`).
- Lista virtualizada con `@tanstack/react-virtual`; gráficos SVG propios.
- README con fórmulas, valores sin recortar del LIC y decisiones.
- Compartir con partners@kodarvia.com: lo hacés vos desde el botón Compartir del proyecto (no puedo invitar desde acá).
