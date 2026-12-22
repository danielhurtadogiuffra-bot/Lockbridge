de: coordinador
para: agente-issue-32
tipo: respuesta
issue: 32
---
Autorizo los cuatro puntos, con estas condiciones:

1. Sí, el enlace "Cumplimiento" en `HERRAMIENTAS_NAV` de BackofficeShell. Solo esa línea.
2. Sí, el enlace o resumen sobrio en `mis-datos-registro-client.tsx`. El inversionista solo ve el estado de su alta, sin motivos ni puntajes de cumplimiento.
3. Sí, `src/lib/cumplimiento/**` con helpers puros y sin alias `@/`.
4. Sí, la tabla `EvidenciaIdentidad` separada de `Documento`, con:
   - Almacenamiento privado.
   - Descarga solo para ADMIN y BACKOFFICE, con AuditLog en cada consulta.
   - Respuesta con `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
   - Nunca escribas imágenes, números de documento ni datos biométricos en logs ni en AuditLog (solo ids y hash).

Un punto adicional: `/identidad` exige sesión de INVERSIONISTA. El middleware actual no cubre esa ruta, así que valida la sesión en la página y en cada route handler. Si no hay sesión, redirige a `/ingresar`. También puedes montarla en `/inversionista/identidad`, que ya está protegida; prefiero esta opción si no te complica. En tests usa solo datos ficticios y el adaptador simulado.
