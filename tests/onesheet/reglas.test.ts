import { describe, expect, it } from "vitest";
import type { UsuarioAcceso } from "../../src/lib/acceso";
import {
  inversionistaPuedeVerReporte,
  usuarioPuedeEditarOneSheet,
  usuarioPuedeListarBackofficeOneSheet,
} from "../../src/lib/onesheet";

const admin2fa: UsuarioAcceso = {
  id: "u-admin",
  email: "admin@ejemplo.pe",
  rol: "ADMIN",
  twoFactorEnabled: true,
  asignaciones: [],
};

const adminSin2fa: UsuarioAcceso = {
  ...admin2fa,
  twoFactorEnabled: false,
};

const backofficeAsignado: UsuarioAcceso = {
  id: "u-bo",
  email: "bo@ejemplo.pe",
  rol: "BACKOFFICE",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f1", rol: "BACKOFFICE" }],
};

const inversiones: UsuarioAcceso = {
  id: "u-inv",
  email: "inv@ejemplo.pe",
  rol: "INVERSIONES",
  twoFactorEnabled: true,
  asignaciones: [{ fondoId: "f1", rol: "INVERSIONES" }],
};

const inversionista: UsuarioAcceso = {
  id: "u-part",
  email: "part@ejemplo.pe",
  rol: "INVERSIONISTA",
  twoFactorEnabled: false,
  asignaciones: [{ fondoId: "f1", rol: "INVERSIONISTA" }],
};

describe("reglas de visibilidad y permisos de One Sheet", () => {
  it("nunca permite al inversionista ver un reporte en BORRADOR aunque tenga suscripción", () => {
    expect(inversionistaPuedeVerReporte({ fondoId: "f1", estado: "BORRADOR" }, ["f1"])).toBe(false);
  });

  it("permite al inversionista ver un reporte PUBLICADO solo si está suscrito al fondo", () => {
    expect(inversionistaPuedeVerReporte({ fondoId: "f1", estado: "PUBLICADO" }, ["f1", "f2"])).toBe(
      true,
    );
    expect(inversionistaPuedeVerReporte({ fondoId: "f3", estado: "PUBLICADO" }, ["f1", "f2"])).toBe(
      false,
    );
    expect(inversionistaPuedeVerReporte({ fondoId: "f1", estado: "PUBLICADO" }, [])).toBe(false);
  });

  it("autoriza edición solo a ADMIN o BACKOFFICE asignado al fondo con 2FA activo", () => {
    expect(usuarioPuedeEditarOneSheet(admin2fa, "f1")).toBe(true);
    expect(usuarioPuedeEditarOneSheet(admin2fa, "f99")).toBe(true);
    expect(usuarioPuedeEditarOneSheet(adminSin2fa, "f1")).toBe(false);
    expect(usuarioPuedeEditarOneSheet(backofficeAsignado, "f1")).toBe(true);
    expect(usuarioPuedeEditarOneSheet(backofficeAsignado, "f2")).toBe(false);
    expect(usuarioPuedeEditarOneSheet(inversiones, "f1")).toBe(false);
    expect(usuarioPuedeEditarOneSheet(inversionista, "f1")).toBe(false);
    expect(usuarioPuedeEditarOneSheet(null, "f1")).toBe(false);
  });

  it("restringe el listado de backoffice a ADMIN y BACKOFFICE con 2FA", () => {
    expect(usuarioPuedeListarBackofficeOneSheet(admin2fa)).toBe(true);
    expect(usuarioPuedeListarBackofficeOneSheet(backofficeAsignado)).toBe(true);
    expect(usuarioPuedeListarBackofficeOneSheet(adminSin2fa)).toBe(false);
    expect(usuarioPuedeListarBackofficeOneSheet(inversiones)).toBe(false);
    expect(usuarioPuedeListarBackofficeOneSheet(inversionista)).toBe(false);
  });
});
