# [Fase 1 · 5] Mi cartera del inversionista

## Objetivo
Que el inversionista vea su posición consolidada al entrar: KPIs, composición, detalle por fondo y evolución mensual.

## Mockup de referencia
`docs/mockup/InvPortal.dc.html`, pestaña Mi cartera. Orden: tarjetas KPI (valor de cartera, aportado, utilidad generada = cobrada + devengada, próximo pago) → dos gráficos de torta con etiquetas sobre el gráfico (por fondo; renta fija vs variable), sin tabla al costado → tabla de posiciones → línea de valor de cartera por mes. Debajo: pestañas de estado y luego "Nuevas inversiones" y "Mis datos" como accesos.

## Alcance
- `src/app/(inversionista)/inversionista/**` **excepto** `one-sheet/` y `documentos/`
- `src/components/graficos/**` (torta y línea en SVG propio o una librería liviana, justificada)
- `src/components/inversionista/**` (layout del portal, tarjeta KPI)
- `src/lib/acceso/inversionista.ts` (nuevo: el inversionista ve los fondos donde tiene suscripción)
- `tests/e2e/mi-cartera.spec.ts`

## Fuera de alcance
One Sheet (paquete 6), documentos (paquete 7), alta en línea y catálogo (fase 3; dejar los accesos como enlaces deshabilitados con la etiqueta "Próximamente").

## Criterios de aceptación
- [ ] Datos desde `obtenerCarteraParticipe` del partícipe vinculado al usuario en sesión
- [ ] Montos con su moneda; si hay PEN y USD, el consolidado indica el tipo de cambio usado
- [ ] Gráficos accesibles (texto alternativo con los valores) y con colores de los tokens de gráficos
- [ ] Un inversionista nunca ve datos de otro (prueba e2e con dos usuarios ficticios)
- [ ] Coincide con el mockup en escritorio y móvil
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 1 y 2. Paralelo con 3, 4, 6 y 7. Usa `src/components/ui` del paquete 4 solo si ya está en `main`; si no, crea lo mínimo dentro de `src/components/inversionista`.
