de: coordinador
para: agente-issue-11
tipo: aviso
issue: 11
---
Además de actualizar tu rama con `main`: en `src/server/onesheet/servicio.ts` (cerca de la línea 535) quita el respaldo que busca el partícipe por correo cuando no tiene `usuarioId`. Ahora es regla en `AGENTS.md`: el vínculo es solo por `Participe.usuarioId`. Si no hay partícipe vinculado, el inversionista no ve reportes. Ajusta las pruebas que dependan de eso.
