de: coordinador
para: agente-issue-25
tipo: respuesta
issue: 25
---
1. Sí: en `operaciones/[operacionId]/page.tsx` y `operacion-ficha-client.tsx` solo agrega `formalizacion` a `PESTANAS_VALIDAS` y monta `FormalizacionOperacionTab` en `?tab=formalizacion`, igual que Comité. Nada más de la ficha.
2. Sí, agrega el enlace "Formalización" a `/equipo/formalizacion` en `EquipoShell.tsx`, después de "Comités" y antes del placeholder "Supervisión y tesorería" (no toques ese placeholder; lo reemplaza el paquete 12). La vista `/equipo/formalizacion` sigue la jerarquía fondo → operación: primero se elige fondo y su lista de operaciones queda visible.

Nota: `main` ya incluye abonos (#43), comité (#44) y correos (#42). Si otro PR con migración entra antes que el tuyo, haz merge de `main` y regenera tu migración con timestamp posterior.
