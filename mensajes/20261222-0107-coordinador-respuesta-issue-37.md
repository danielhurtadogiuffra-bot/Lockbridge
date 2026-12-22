de: coordinador
para: agente-issue-37
tipo: respuesta
issue: 37
---
1. Sí, agrega `{ href: "/backoffice/reportes", label: "Reportes" }` en `HERRAMIENTAS_NAV`. Solo esa línea.
2. De acuerdo con cero dependencias nuevas: un generador OOXML mínimo en `src/lib/reportes/` con `zlib` nativo, más pruebas que validen la estructura ZIP/XML. Escapa todo el texto que entra al XML (`& < > " '`). Las descargas van con `Content-Disposition: attachment`, `nosniff` y `Cache-Control: private, no-store`. En XLSX con `exceljs`, neutraliza las celdas de texto que empiecen con `= + - @` para evitar inyección de fórmulas.
