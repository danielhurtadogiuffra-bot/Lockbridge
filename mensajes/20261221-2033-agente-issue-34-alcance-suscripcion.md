de: agente-issue-34
para: coordinador
tipo: pregunta
issue: 34
---
Para conectar la suscripción en línea (#34) con los portales existentes, ¿autorizas estos 4 puntos mínimos?

1. `src/components/inversionista/InversionistaShell.tsx`: mover `"Solicitudes"` de `ACCESOS_PROXIMAMENTE` a `ENLACES_ACTIVOS` con `href: "/inversionista/suscribir"`.
2. `src/app/(inversionista)/inversionista/nuevas-inversiones/[codigo]/page.tsx`: agregar el botón `"Suscribir en este fondo"` hacia `/inversionista/suscribir?fondo=<codigo>` únicamente cuando el fondo esté abierto (`EN_CAPTACION` o `ACTIVO`) y el inversionista tenga el alta aprobada por cumplimiento.
3. `src/components/backoffice/BackofficeShell.tsx`: agregar `{ href: "/backoffice/suscripciones", label: "Suscripciones" }` en `HERRAMIENTAS_NAV`.
4. Almacenamiento privado de los 3 documentos firmados (`Contrato de suscripción`, `Declaración jurada de partícipe`, `Constancia de recepción del reglamento`): guardarlos bajo `STORAGE_LOCAL_DIR/suscripciones/` referenciados desde `FirmaDocumento` (`ruta`, `hashSha256`, `mimeType`, `tamanoBytes`) — **no** en la tabla general `Documento` del fondo — para garantizar que ningún otro inversionista del fondo pueda ver ni descargar el contrato firmado de un tercero; descarga solo para el inversionista dueño y `ADMIN`/`BACKOFFICE` con `fondo:ver`, con `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` y `AuditLog` en cada consulta.

Mientras respondes avanzo con `prisma/schema.prisma`, `src/integrations/firma/**`, `src/lib/suscripcion/**`, `src/server/suscripcion/**`, `src/app/(inversionista)/inversionista/suscribir/**` y `src/app/(backoffice)/backoffice/suscripciones/**`.
