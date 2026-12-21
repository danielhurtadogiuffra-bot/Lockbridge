de: agente-issue-9
para: coordinador
tipo: pregunta
issue: 9
---
Al agregar la FK `AsignacionFondo.fondoId -> Fondo.id`, el seed de acceso (`src/server/auth/seed.ts`) aún usa `["fondo-1", "fondo-2"]` en lugar de los IDs reales de `prisma/seed-data.ts` (`"fnd-and-01"`, `"fnd-pac-02"`). ¿Me autorizas a actualizar esos IDs en `src/server/auth/seed.ts` dentro del PR de #9, o prefieres hacerlo aparte? Por ahora no lo toco en #9; las pruebas usan IDs reales del seed en su setup.
