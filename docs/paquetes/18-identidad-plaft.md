# [Fase 3 · 18] Identidad, prueba de vida y revisión de cumplimiento

## Objetivo
Que la identidad del inversionista se valide contra RENIEC con prueba de vida y que cumplimiento revise y apruebe cada alta.

## Mockup de referencia
`docs/mockup/InvOnboarding.dc.html`: "Valida tu identidad" y "Revisión de cumplimiento"; `Backoffice.dc.html` para la bandeja.

## Alcance
- `src/integrations/identidad/**`: interfaz `ProveedorIdentidad` con versión simulada; los proveedores en evaluación son Didit, Veridas, Autentikar y Sovos
- `src/app/(publico)/**` solo el paso de identidad, y `src/app/(backoffice)/backoffice/cumplimiento/**`
- `src/server/cumplimiento/**`
- `prisma/schema.prisma`: `VerificacionIdentidad` (proveedor, resultado, puntaje, evidencias como documentos) y `RevisionCumplimiento` (listas, PEP, nivel de riesgo, decisión, revisor). Una migración.
- `tests/cumplimiento/**`

## Fuera de alcance
Contratar el proveedor (lo decide Daniel). Firma (20).

## Criterios de aceptación
- [ ] Flujo de identidad funciona completo con el simulado y cambia de proveedor por variable de entorno
- [ ] Bandeja de cumplimiento: pendientes, observados y aprobados; aprobar crea el partícipe
- [ ] Evidencias guardadas con hash y acceso solo para `ADMIN` y `BACKOFFICE`
- [ ] El inversionista ve el estado de su alta sin detalles internos
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 17 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
PLAFT y datos personales: mínimo necesario, cifrado en reposo del almacenamiento, auditoría de cada consulta.
