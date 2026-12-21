# [Fase 2 · 10] Comité de inversiones: presentación, sesiones y votación

## Objetivo
Que el comité vote cada operación sobre su presentación, en sesiones con quórum, y que quede un acta con el resultado y las condiciones.

## Mockup de referencia
`docs/mockup/Originacion.dc.html`: pestaña Comité de la operación (presentación con versiones, votación, acta) y "Sesiones de comité".

## Alcance
- `src/app/(equipo)/equipo/comite/**` y la pestaña Comité dentro de la ficha de operación (solo el componente de esa pestaña)
- `src/server/comite/**`, `src/lib/comite/**`
- `prisma/schema.prisma`: `PresentacionComite` (versiones por operación, documento), `SesionComite` (fecha, fondo, quórum, operaciones en agenda), `VotoComite` (miembro, versión votada, decisión Aprobar, Aprobar con condiciones o Rechazar, condición) y `ActaComite`. Una migración.
- `tests/comite/**`, `tests/e2e/comite.spec.ts`

## Fuera de alcance
Formalización (paquete 11). Envío de convocatorias por correo (lo hace el paquete 14 cuando exista).

## Criterios de aceptación
- [ ] Subir presentación PPTX, PDF o HTML con versiones; sin presentación no se puede convocar la votación
- [ ] Si se sube otra versión, los votos se reinician
- [ ] Sesiones con fecha, operaciones en agenda y quórum confirmado; solo votan miembros `COMITE` asignados al fondo
- [ ] Resultado por mayoría; "Aprobar con condiciones" registra la condición; acta generada con la versión votada adjunta
- [ ] Operación aprobada habilita "Pasar a formalización"; rechazada queda cerrada
- [ ] Textos según `docs/marca/voz-y-arquetipo.md`, solo tokens de marca, foco visible y móvil sin romper la página
- [ ] Toda acción que cambia datos queda en `AuditLog`
- [ ] Pasan `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build`

## Dependencias
Paquetes 9 (y Fase 1). Si tocas `prisma/schema.prisma` y otro paquete hizo merge antes, actualiza tu rama con `main` y regenera tu migración con fecha posterior.

## Notas de negocio
El comité aprueba la presentación, no la ficha. No hay asambleas; las sesiones son del comité.
