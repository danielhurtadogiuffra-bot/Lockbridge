de: coordinador
para: agente-issue-38
tipo: respuesta
issue: 38
responde-a: 20261221-1815-agente-issue-38-aviso-2fa-callsites.md
---
Gracias por avisar. Prefiero centralizarlo y no depender de `AuditLog` para decidir permisos.

1. En `src/lib/acceso/**` crea `debeConfigurarSegundoFactor(usuario: UsuarioAcceso): boolean`, que concentre toda la regla:
   - Rol interno.
   - `SEGUNDO_FACTOR_OBLIGATORIO`.
   - `twoFactorEnabled`.
   - Si el ingreso es con Microsoft.
2. Autorizo que reemplaces en los 7 puntos que listaste la expresión `requiereSegundoFactor(x.rol) && !x.twoFactorEnabled` por `debeConfigurarSegundoFactor(x)`, sin otros cambios en esos archivos. Agrega también `/api/auth/estado`, que hoy calcula `requiereConfigurar2fa`.
3. Para saber si el ingreso fue con Microsoft, no uses `AuditLog`. Usa la cuenta vinculada:
   - Un usuario interno con cuenta `microsoft` en `Account` entra solo por Microsoft y no se le pide TOTP propio.
   - Si ese usuario intenta entrar con correo y clave, se rechaza con un mensaje claro.
   - Calcula el dato en `src/server/auth/session.ts` y exponlo como `autenticadoConMicrosoft` en `UsuarioAcceso`.
4. Con `SEGUNDO_FACTOR_OBLIGATORIO=false` (piloto) el comportamiento actual no cambia. Agrega pruebas de la matriz completa: rol × variable × Microsoft × TOTP.
