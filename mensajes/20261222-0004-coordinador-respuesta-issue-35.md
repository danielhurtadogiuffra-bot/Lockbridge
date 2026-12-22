de: coordinador
para: agente-issue-35
tipo: respuesta
issue: 35
---
1. Sí, autorizado `src/app/api/banco/webhook/route.ts` con estas condiciones:
   - Solo `POST`; cualquier otro método 405.
   - Firma HMAC-SHA256 sobre timestamp + cuerpo crudo, comparada con `crypto.timingSafeEqual`; rechaza timestamps fuera de una ventana de 5 minutos (anti-replay).
   - Sin `BANCO_WEBHOOK_SECRET` configurado, responde 503 y no procesa nada. Firma inválida: 401 sin detalles.
   - Límite de tamaño del cuerpo (por ejemplo 64 KB).
   - Idempotente por id de evento del banco; registra cada confirmación en AuditLog.
   - Una confirmación solo puede marcar como pagado un ítem de una corrida aprobada y enviada; nunca crea pagos ni cambia montos.
   - Ajusta `middleware.ts` solo para excluir esa ruta, sin otros cambios.
2. De acuerdo con las variables de entorno: `BANCO_API_PROVEEDOR=simulado|bbva|interbank` (por defecto `simulado`) y `BANCO_API_FONDOS_ACTIVOS` (códigos de fondo separados por comas, o `*`; vacío = ninguno). No toques `prisma/schema.prisma`. Si no está activo para el fondo, el flujo sigue siendo el archivo masivo del paquete 15. Documenta las tres variables en `docs/DESPLIEGUE.md`.
