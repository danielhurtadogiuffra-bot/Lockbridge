# [Fase 3 · 20] Suscripción en línea con firma electrónica

## Objetivo
Que el inversionista aprobado elija fondo y monto, firme sus documentos electrónicamente y reciba las instrucciones para su aporte.

## Mockup de referencia
`docs/mockup/InvOnboarding.dc.html`: "Revisa y firma tus documentos", "Realiza tu aporte" y "Tu inversión está registrada".

## Alcance
- `src/integrations/firma/**`: interfaz `ProveedorFirma` con versión simulada; proveedores en evaluación Keynua, Sovos y Ecert
- `src/app/(inversionista)/inversionista/suscribir/**`
- `src/server/suscripcion/**`, `src/lib/suscripcion/**` (generación de contrato de suscripción, DJ de partícipe y constancia de reglamento a partir de plantillas)
- `src/app/(backoffice)/backoffice/suscripciones/**` para confirmar aportes recibidos
- `prisma/schema.prisma`: `SolicitudSuscripcion` (fondo, monto, moneda, estado, documentos firmados) y `FirmaDocumento`. Una migración.
- `tests/suscripcion/**`, `tests/e2e/suscripcion.spec.ts`

## Fuera de alcance
Recibir dinero: la plataforma solo muestra la cuenta del fondo. Conciliación automática (22).

## Criterios de aceptación
- [ ] Repetible: un inversionista puede suscribir varios fondos y varias veces
- [ ] Documentos generados con sus datos, firmados con el simulado y guardados con hash
- [ ] Instrucciones de aporte con la cuenta bancaria del fondo en su moneda
- [ ] Backoffice confirma el aporte y recién ahí se crean `Suscripcion` y `Aporte`
- [ ] Monto mínimo y fondo abierto validados en servidor
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 18, 19 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
La plataforma nunca recibe ni guarda dinero.
