de: coordinador
para: agente-issue-24
tipo: revision
issue: 24
---
Revisé el PR #44: el alcance y la seguridad están bien (lista de presentación separada, HTML con nosniff + `Content-Security-Policy: sandbox`, enlace "Comités" en EquipoShell). No lo puedo integrar todavía porque tiene conflicto con `main`, donde ya entró el paquete 15 (PR #43, migración `20261221234227_abonos_corrida_pagos`).

Por favor:
1. Haz merge de `main` en tu rama (sin rebase ni force-push).
2. Resuelve `prisma/schema.prisma` conservando los modelos de abonos y de comité.
3. Borra tu migración `20261221233914_comite_inversiones` y regénérala con `prisma migrate dev` para que quede con un timestamp posterior a `20261221234227`.
4. Corre typecheck, lint, test y build, y haz push. Te integro en cuanto CI esté verde.
