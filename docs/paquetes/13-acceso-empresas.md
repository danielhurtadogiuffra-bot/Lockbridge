# [Fase 2 · 13] Acceso de empresas originadoras para subir información

## Objetivo
Que la empresa originadora entre con su propio acceso y suba los ítems de la solicitud de información y sus reportes mensuales, sin ver nada más.

## Mockup de referencia
`docs/mockup/Originacion.dc.html` ("La empresa sube cada ítem desde su acceso") con el estilo de `InvPortal.dc.html`.

## Alcance
- Nuevo rol `EMPRESA` en `src/lib/acceso/**` y en el enum `RolUsuario` de `prisma/schema.prisma`, con vínculo `Originador.usuarioId` (mismo criterio que partícipes: solo por id). Una migración.
- `src/app/(empresa)/empresa/**`, `src/server/empresa/**`
- Invitación de usuarios `EMPRESA` desde `src/app/(backoffice)/backoffice/usuarios/**` (solo el selector de originador)
- `src/middleware.ts` solo para el portal `/empresa`
- `tests/empresa/**`, `tests/e2e/empresa.spec.ts`

## Fuera de alcance
Firma de documentos (paquete 20).

## Criterios de aceptación
- [ ] La empresa ve solo sus operaciones y sus ítems pendientes, sube archivos y ve el estado de revisión
- [ ] Sube reportes mensuales del proyecto que aparecen en Supervisión
- [ ] No ve fondos, partícipes, evaluación interna ni comité
- [ ] Los ítems subidos aparecen en la Bandeja de revisión del equipo
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 9, 12 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
Copy sobrio; la empresa no debe ver métricas internas ni el rating.
