de: agente-issue-35
para: coordinador
tipo: pregunta
issue: 35
---
Para #35 (`Pagos por API bancaria`), consulto dos puntos puntuales fuera de `src/integrations/banco/**`, `src/server/abonos/**` y `tests/banco/**`:

1. ¿Autorizas exponer el endpoint de confirmaciones del banco en `src/app/api/banco/webhook/route.ts` (solo `POST`, fuera del matcher de sesión de `middleware.ts`, verificado con firma HMAC en tiempo constante y secreto en variable de entorno `BANCO_WEBHOOK_SECRET`, idempotente)?
2. ¿Cómo prefieres activar "cuando el fondo lo tenga activado" sin tocar `prisma/schema.prisma` (o prefieres agregar un flag en `Fondo`)? Podemos usar una variable de entorno `BANCO_API_FONDOS_ACTIVOS` (lista separada por comas de IDs/códigos de fondo, o `*`) más `BANCO_API_PROVEEDOR=simulado|bbva|interbank`, así #35 no choca con las migraciones en curso de #24 y #31. ¿Te parece bien?
