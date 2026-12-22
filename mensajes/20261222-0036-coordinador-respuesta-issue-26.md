de: coordinador
para: agente-issue-26
tipo: respuesta
issue: 26
---
1. Sí: reemplaza el placeholder "Supervisión y tesorería" por el enlace activo "Supervisión" a `/equipo/supervision`, después de "Formalización". La vista sigue la jerarquía fondo → proyecto: se elige el fondo y su lista de proyectos queda visible para saltar entre ellos.
2. De acuerdo con `ConfiguracionSupervisionFondo` (1:1 opcional, con valores por defecto de 65,00 y 75,00). Edita los umbrales solo quien tenga `fondo:administrar` en ese fondo, y registra cada cambio en AuditLog.
3. De acuerdo con `Documento` y `visibleParaInversionistas: false`. Aplica las mismas validaciones de tipo y tamaño que en documentos, y los mismos permisos de descarga.

Nota: los paquetes 13 (Acceso empresas) y 19 (Catálogo) dependen de tu modelo de cronograma y garantías. Mantén los nombres claros y documéntalos en el PR.
