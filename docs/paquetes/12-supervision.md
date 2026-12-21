# [Fase 2 · 12] Supervisión por proyecto: cronograma, garantías, LTV y alertas

## Objetivo
Que el equipo supervise cada proyecto desembolsado dentro de su fondo: pagos, garantías con LTV, reportes del originador, comentario mensual y alertas.

## Mockup de referencia
`docs/mockup/Backoffice.dc.html`: "Supervisión y tesorería", resumen del fondo (colocado, caja, TIR, próximo pago), "Proyectos del fondo", ficha del proyecto (Cronograma de pagos, Garantías y LTV, Reportes del originador, Comentario de supervisión) y "Alertas de supervisión".

## Alcance
- `src/app/(equipo)/equipo/supervision/**`
- `src/server/supervision/**`, `src/lib/supervision/**`
- `prisma/schema.prisma`: `CuotaProyecto` (n°, vencimiento, capital, interés, pagado el, estado), `Garantia` (tipo, detalle, valor, tasación vigente y fecha, vence o renueva), `ReporteOriginador` (periodo, documento, revisión), `ComentarioSupervision` (mes, texto, autor) y `AlertaSupervision`. Una migración.
- `tests/supervision/**`, `tests/e2e/supervision.spec.ts`

## Fuera de alcance
Conciliación bancaria automática (paquete 22). Publicación de hechos relevantes a partícipes por correo (paquete 14 envía; aquí solo se marca el hecho como publicable).

## Criterios de aceptación
- [ ] Navegación fondo → proyecto, con la lista de proyectos visible
- [ ] Cronograma con estado por cuota y días de atraso; registrar pago recibido
- [ ] LTV = saldo ÷ tasación vigente; alerta al 65% y tope 75% (configurables por fondo)
- [ ] Alertas automáticas: cuota atrasada, LTV sobre alerta, póliza o tasación por vencer en 30 días, reporte del originador faltante
- [ ] Resumen del fondo: colocado, caja, TIR del fondo y próximo pago a partícipes
- [ ] `INVERSIONES` y `BACKOFFICE` asignados al fondo pueden operar; `COMITE` solo lectura
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 11 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Supervisión por proyecto, cada proyecto dentro de un fondo.
