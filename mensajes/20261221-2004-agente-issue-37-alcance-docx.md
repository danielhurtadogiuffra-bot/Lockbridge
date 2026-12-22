de: agente-issue-37
para: coordinador
tipo: pregunta
issue: 37
---
Dos consultas rápidas para el paquete 23 (`#37`, Memoria anual y reportes del fondo):
1. `src/components/backoffice/BackofficeShell.tsx`: ¿autorizas agregar `{ href: "/backoffice/reportes", label: "Reportes" }` en `HERRAMIENTAS_NAV`? (Solo esa línea.)
2. Para la exportación DOCX y XLSX: `exceljs` ya está instalado para XLSX. Para DOCX, ¿prefieres **cero dependencias nuevas** (generador OOXML `.docx` mínimo en `src/lib/reportes/` usando `zlib` nativo de Node, válido en Word/LibreOffice/Google Docs, con pruebas que inspeccionen la estructura ZIP/XML) o prefieres agregar la dependencia `docx` en `package.json`? Por defecto avanzaré sin dependencias nuevas usando OOXML nativo.
