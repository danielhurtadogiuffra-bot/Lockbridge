# [Fase 1 · 7] Documentos por fondo y registro de auditoría

## Objetivo
Que cada fondo tenga su repositorio de documentos (reglamento, contratos, reportes) visible para quien corresponde, y que el administrador consulte el registro de auditoría.

## Mockup de referencia
`docs/mockup/InvPortal.dc.html` (pestaña Documentos: filtro por fondo, filas de documento) y `Backoffice.dc.html` (estilo de tablas).

## Alcance
- `prisma/schema.prisma`: **solo** la sección `// === Documentos ===` (`Documento`: fondo, tipo, nombre, versión, ruta, hash, visible para inversionistas, subido por) y su migración
- `src/integrations/almacenamiento/**` (adaptador: disco local en desarrollo, interfaz lista para S3 compatible)
- `src/server/documentos/**`
- `src/app/(backoffice)/backoffice/documentos/**`, `src/app/(backoffice)/backoffice/auditoria/**`, `src/app/(inversionista)/inversionista/documentos/**`
- `tests/documentos/**`

## Fuera de alcance
Firma electrónica (fase 3).

## Criterios de aceptación
- [ ] Backoffice sube, versiona y marca visibilidad; no se borra, se reemplaza por una nueva versión
- [ ] Hash SHA-256 guardado y verificado al descargar
- [ ] Inversionista ve y descarga solo documentos visibles de fondos donde tiene suscripción
- [ ] Descargas mediante ruta firmada o del servidor, nunca rutas directas al almacenamiento
- [ ] Auditoría: tabla filtrable por usuario, acción, entidad y fechas, solo para `ADMIN`
- [ ] Subir, reemplazar y descargar quedan en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 1 y 2. Paralelo con 3, 4, 5 y 6. Toca `prisma/schema.prisma` (ver nota del paquete 4).
