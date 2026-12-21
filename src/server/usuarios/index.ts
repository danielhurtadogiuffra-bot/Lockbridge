import { ETIQUETA_ROL } from "../../lib/acceso";
import { formatearFechaHoraLimaCorreo } from "../../lib/correo";
import { prisma } from "../auth/prisma";
import { servicioCorreo } from "../correo";
import { crearRepositorioUsuariosPrisma } from "./repositorio-prisma";
import { crearServicioUsuarios } from "./servicio";

export * from "./types";
export * from "./tokens";
export * from "./validacion";
export * from "./http";
export { crearRepositorioUsuariosPrisma } from "./repositorio-prisma";
export { crearServicioUsuarios, type DependenciasServicioUsuarios } from "./servicio";

export const servicioUsuarios = crearServicioUsuarios({
  repositorio: crearRepositorioUsuariosPrisma(prisma),
  async enviarCorreoInvitacion(input) {
    const res = await servicioCorreo.enviarCorreoPlantilla({
      plantilla: "INVITACION_USUARIO",
      destinatario: input.email,
      datos: {
        nombre: input.nombre,
        rolLabel: ETIQUETA_ROL[input.rol],
        enlaceActivacion: input.enlaceActivacion,
        expiraEnTexto: `${formatearFechaHoraLimaCorreo(input.expiraEn)} (hora de Lima)`,
      },
      urlBase: input.baseUrl,
      claveIdempotencia: `INVITACION_USUARIO:${input.invitacionId}`,
      actor: input.actor,
      ipAddress: input.ipAddress ?? null,
    });
    return {
      enviado: res.estado === "ENVIADO",
      proveedor: res.proveedor,
      envioId: res.envioId,
      error: res.error,
    };
  },
});
