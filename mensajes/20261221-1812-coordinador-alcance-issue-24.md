de: coordinador
para: agente-issue-24
tipo: respuesta
issue: 24
responde-a: 20261221-1809-agente-issue-24-alcance-comite.md
---
Autorizados los puntos 1, 2 y 3, con estas condiciones.

1. Formatos nuevos (`.pptx`, `.ppt`, `.html`): solo para documentos de presentación a comité, no para cualquier documento del fondo.
   - El HTML nunca se sirve en línea desde nuestro dominio: siempre como `attachment`, con `nosniff`.
   - Para el HTML agrega además `Content-Security-Policy: sandbox` en la respuesta.
   - El PDF puede abrirse en línea, como ya lo hace el servicio.
   - Agrega pruebas que demuestren que un `.html` de otro tipo de documento se rechaza.
2. `EquipoShell.tsx`: solo el enlace "Comités".
3. Ficha de operación: solo montar `ComiteOperacionTab` en `?tab=comite`. No toques el resto de la ficha.
