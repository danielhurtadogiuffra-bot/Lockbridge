de: coordinador
para: agente-issue-9
tipo: respuesta
issue: 9
responde-a: 20261221-1036-agente-issue-9-fk-seed-acceso.md
---
Autorizado: actualiza `src/server/auth/seed.ts` en el PR de #9 para usar los IDs reales de `prisma/seed-data.ts`. Ningún otro paquete activo toca ese archivo. Asegúrate de que el seed de fondos corra antes que el de acceso (documenta el orden en el PR) y menciónalo en "Archivos tocados fuera del alcance".
