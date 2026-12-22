import { describe, expect, it } from "vitest";
import {
  type AccionAcceso,
  type UsuarioAcceso,
  portalPrincipalPorRol,
  puede,
  puedeAccederPortal,
  requiereSegundoFactor,
  resolverPortalDeRuta,
  rolesPermitidosParaPortal,
  validarDestinoInterno,
} from "../../src/lib/acceso";

function crearUsuario(parcial: Partial<UsuarioAcceso> & Pick<UsuarioAcceso, "rol">): UsuarioAcceso {
  return {
    id: `user-${parcial.rol.toLowerCase()}`,
    twoFactorEnabled: true,
    asignaciones: [],
    ...parcial,
  };
}

describe("política de roles y portales", () => {
  it("exige segundo factor solo para roles internos", () => {
    expect(requiereSegundoFactor("ADMIN")).toBe(true);
    expect(requiereSegundoFactor("BACKOFFICE")).toBe(true);
    expect(requiereSegundoFactor("INVERSIONES")).toBe(true);
    expect(requiereSegundoFactor("COMITE")).toBe(true);
    expect(requiereSegundoFactor("INVERSIONISTA")).toBe(false);
    expect(requiereSegundoFactor("EMPRESA")).toBe(false);
  });

  it("permite desactivar el segundo factor con SEGUNDO_FACTOR_OBLIGATORIO=false", () => {
    const anterior = process.env.SEGUNDO_FACTOR_OBLIGATORIO;
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = "false";
    try {
      expect(requiereSegundoFactor("ADMIN")).toBe(false);
      expect(requiereSegundoFactor("BACKOFFICE")).toBe(false);
      expect(
        puede(crearUsuario({ rol: "ADMIN", twoFactorEnabled: false }), "portal:backoffice"),
      ).toBe(true);
    } finally {
      if (anterior === undefined) {
        delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
      } else {
        process.env.SEGUNDO_FACTOR_OBLIGATORIO = anterior;
      }
    }
  });

  it("asigna el portal principal correcto por rol", () => {
    expect(portalPrincipalPorRol("INVERSIONISTA")).toBe("/inversionista");
    expect(portalPrincipalPorRol("INVERSIONES")).toBe("/equipo");
    expect(portalPrincipalPorRol("COMITE")).toBe("/equipo");
    expect(portalPrincipalPorRol("BACKOFFICE")).toBe("/backoffice");
    expect(portalPrincipalPorRol("ADMIN")).toBe("/backoffice");
    expect(portalPrincipalPorRol("EMPRESA")).toBe("/empresa");
  });

  it("restringe los roles permitidos por portal", () => {
    expect(rolesPermitidosParaPortal("inversionista")).toEqual(["INVERSIONISTA"]);
    expect(rolesPermitidosParaPortal("equipo")).toEqual(["INVERSIONES", "COMITE", "ADMIN"]);
    expect(rolesPermitidosParaPortal("backoffice")).toEqual(["BACKOFFICE", "ADMIN"]);
    expect(rolesPermitidosParaPortal("empresa")).toEqual(["EMPRESA"]);

    expect(puedeAccederPortal("INVERSIONISTA", "inversionista")).toBe(true);
    expect(puedeAccederPortal("INVERSIONISTA", "equipo")).toBe(false);
    expect(puedeAccederPortal("INVERSIONISTA", "backoffice")).toBe(false);
    expect(puedeAccederPortal("INVERSIONISTA", "empresa")).toBe(false);
    expect(puedeAccederPortal("EMPRESA", "empresa")).toBe(true);
    expect(puedeAccederPortal("EMPRESA", "inversionista")).toBe(false);
    expect(puedeAccederPortal("EMPRESA", "equipo")).toBe(false);
    expect(puedeAccederPortal("EMPRESA", "backoffice")).toBe(false);
    expect(puedeAccederPortal("COMITE", "equipo")).toBe(true);
    expect(puedeAccederPortal("INVERSIONES", "backoffice")).toBe(false);
    expect(puedeAccederPortal("BACKOFFICE", "inversionista")).toBe(false);
    expect(puedeAccederPortal("ADMIN", "backoffice")).toBe(true);
    expect(puedeAccederPortal("ADMIN", "equipo")).toBe(true);
    expect(puedeAccederPortal("ADMIN", "inversionista")).toBe(false);
    expect(puedeAccederPortal("ADMIN", "empresa")).toBe(false);
  });

  it("resuelve el portal a partir de la ruta", () => {
    expect(resolverPortalDeRuta("/inversionista")).toBe("inversionista");
    expect(resolverPortalDeRuta("/inversionista/documentos")).toBe("inversionista");
    expect(resolverPortalDeRuta("/equipo")).toBe("equipo");
    expect(resolverPortalDeRuta("/equipo/comite")).toBe("equipo");
    expect(resolverPortalDeRuta("/backoffice/fondos")).toBe("backoffice");
    expect(resolverPortalDeRuta("/empresa")).toBe("empresa");
    expect(resolverPortalDeRuta("/empresa/operaciones/op-1")).toBe("empresa");
    expect(resolverPortalDeRuta("/empresas")).toBeNull();
    expect(resolverPortalDeRuta("/ingresar")).toBeNull();
    expect(resolverPortalDeRuta("/inversionistas")).toBeNull();
  });

  it("valida destinos internos para evitar redirecciones abiertas o bucles", () => {
    expect(validarDestinoInterno("/backoffice", "/")).toBe("/backoffice");
    expect(validarDestinoInterno("/equipo/fondos?id=1", "/")).toBe("/equipo/fondos?id=1");
    expect(validarDestinoInterno("https://ejemplo.com", "/backoffice")).toBe("/backoffice");
    expect(validarDestinoInterno("//ejemplo.com", "/backoffice")).toBe("/backoffice");
    expect(validarDestinoInterno("/\\ejemplo.com", "/backoffice")).toBe("/backoffice");
    expect(validarDestinoInterno("/ingresar", "/inversionista")).toBe("/inversionista");
    expect(validarDestinoInterno("/salir", "/inversionista")).toBe("/inversionista");
    expect(validarDestinoInterno(undefined, "/equipo")).toBe("/equipo");
  });
});

describe("puede(usuario, accion, fondoId?)", () => {
  const todasLasAcciones: AccionAcceso[] = [
    "portal:inversionista",
    "portal:equipo",
    "portal:backoffice",
    "portal:empresa",
    "fondo:ver",
    "fondo:evaluar",
    "fondo:votar_comite",
    "fondo:administrar",
    "participe:gestionar",
    "auditoria:ver",
  ];

  it("deniega todo sin usuario autenticado", () => {
    for (const accion of todasLasAcciones) {
      expect(puede(null, accion)).toBe(false);
      expect(puede(undefined, accion, "fondo-1")).toBe(false);
    }
  });

  it("deniega todas las acciones a roles internos sin 2FA habilitado", () => {
    const rolesInternos: UsuarioAcceso["rol"][] = ["ADMIN", "BACKOFFICE", "INVERSIONES", "COMITE"];
    for (const rol of rolesInternos) {
      const usuario = crearUsuario({
        rol,
        twoFactorEnabled: false,
        asignaciones: [{ fondoId: "fondo-1", rol }],
      });
      for (const accion of todasLasAcciones) {
        expect(puede(usuario, accion, "fondo-1")).toBe(false);
      }
    }
  });

  it("permite a INVERSIONISTA operar sin 2FA y con 2FA solo en fondos asignados", () => {
    const sin2fa = crearUsuario({
      rol: "INVERSIONISTA",
      twoFactorEnabled: false,
      asignaciones: [{ fondoId: "fondo-1", rol: "INVERSIONISTA" }],
    });

    expect(puede(sin2fa, "portal:inversionista")).toBe(true);
    expect(puede(sin2fa, "portal:equipo")).toBe(false);
    expect(puede(sin2fa, "portal:backoffice")).toBe(false);
    expect(puede(sin2fa, "fondo:ver", "fondo-1")).toBe(true);
    expect(puede(sin2fa, "fondo:ver", "fondo-2")).toBe(false);
    expect(puede(sin2fa, "fondo:ver")).toBe(false);
    expect(puede(sin2fa, "fondo:evaluar", "fondo-1")).toBe(false);
    expect(puede(sin2fa, "fondo:votar_comite", "fondo-1")).toBe(false);
    expect(puede(sin2fa, "fondo:administrar", "fondo-1")).toBe(false);
    expect(puede(sin2fa, "participe:gestionar", "fondo-1")).toBe(false);
    expect(puede(sin2fa, "auditoria:ver")).toBe(false);

    const conAsignacionIncorrecta = crearUsuario({
      rol: "INVERSIONISTA",
      twoFactorEnabled: true,
      asignaciones: [{ fondoId: "fondo-1", rol: "COMITE" }],
    });
    expect(puede(conAsignacionIncorrecta, "fondo:ver", "fondo-1")).toBe(false);
  });

  it("permite a ADMIN con 2FA ejecutar acciones de fondo y auditoría, restringido a su portal", () => {
    const admin = crearUsuario({
      rol: "ADMIN",
      twoFactorEnabled: true,
      asignaciones: [],
    });

    expect(puede(admin, "portal:backoffice")).toBe(true);
    expect(puede(admin, "portal:equipo")).toBe(true);
    expect(puede(admin, "portal:inversionista")).toBe(false);
    expect(puede(admin, "auditoria:ver")).toBe(true);
    expect(puede(admin, "fondo:ver", "fondo-99")).toBe(true);
    expect(puede(admin, "fondo:evaluar", "fondo-99")).toBe(true);
    expect(puede(admin, "fondo:votar_comite", "fondo-99")).toBe(true);
    expect(puede(admin, "fondo:administrar", "fondo-99")).toBe(true);
    expect(puede(admin, "participe:gestionar", "fondo-99")).toBe(true);
    expect(puede(admin, "fondo:administrar")).toBe(true);
  });

  it("aplica permisos por fondo a BACKOFFICE", () => {
    const backoffice = crearUsuario({
      rol: "BACKOFFICE",
      twoFactorEnabled: true,
      asignaciones: [
        { fondoId: "fondo-1", rol: "BACKOFFICE" },
        { fondoId: "fondo-2", rol: "ADMIN" },
        { fondoId: "fondo-3", rol: "COMITE" },
      ],
    });

    expect(puede(backoffice, "portal:backoffice")).toBe(true);
    expect(puede(backoffice, "portal:equipo")).toBe(false);
    expect(puede(backoffice, "portal:inversionista")).toBe(false);
    expect(puede(backoffice, "auditoria:ver")).toBe(false);

    expect(puede(backoffice, "fondo:ver")).toBe(true);
    expect(puede(backoffice, "fondo:administrar")).toBe(true);
    expect(puede(backoffice, "participe:gestionar")).toBe(true);
    expect(puede(backoffice, "fondo:evaluar")).toBe(false);
    expect(puede(backoffice, "fondo:votar_comite")).toBe(false);

    expect(puede(backoffice, "fondo:ver", "fondo-1")).toBe(true);
    expect(puede(backoffice, "fondo:administrar", "fondo-1")).toBe(true);
    expect(puede(backoffice, "participe:gestionar", "fondo-1")).toBe(true);
    expect(puede(backoffice, "fondo:administrar", "fondo-2")).toBe(true);
    expect(puede(backoffice, "fondo:administrar", "fondo-3")).toBe(false);
    expect(puede(backoffice, "fondo:ver", "fondo-4")).toBe(false);
  });

  it("aplica permisos por fondo a INVERSIONES", () => {
    const inversiones = crearUsuario({
      rol: "INVERSIONES",
      twoFactorEnabled: true,
      asignaciones: [
        { fondoId: "fondo-1", rol: "INVERSIONES" },
        { fondoId: "fondo-2", rol: "COMITE" },
      ],
    });

    expect(puede(inversiones, "portal:equipo")).toBe(true);
    expect(puede(inversiones, "portal:backoffice")).toBe(false);
    expect(puede(inversiones, "portal:inversionista")).toBe(false);
    expect(puede(inversiones, "auditoria:ver")).toBe(false);

    expect(puede(inversiones, "fondo:ver")).toBe(false);
    expect(puede(inversiones, "fondo:ver", "fondo-1")).toBe(true);
    expect(puede(inversiones, "fondo:evaluar", "fondo-1")).toBe(true);
    expect(puede(inversiones, "fondo:votar_comite", "fondo-1")).toBe(false);
    expect(puede(inversiones, "fondo:administrar", "fondo-1")).toBe(false);
    expect(puede(inversiones, "participe:gestionar", "fondo-1")).toBe(false);
    expect(puede(inversiones, "fondo:ver", "fondo-2")).toBe(false);
    expect(puede(inversiones, "fondo:evaluar", "fondo-3")).toBe(false);
  });

  it("aplica permisos por fondo a COMITE", () => {
    const comite = crearUsuario({
      rol: "COMITE",
      twoFactorEnabled: true,
      asignaciones: [
        { fondoId: "fondo-1", rol: "COMITE" },
        { fondoId: "fondo-2", rol: "INVERSIONES" },
      ],
    });

    expect(puede(comite, "portal:equipo")).toBe(true);
    expect(puede(comite, "portal:backoffice")).toBe(false);
    expect(puede(comite, "portal:inversionista")).toBe(false);
    expect(puede(comite, "auditoria:ver")).toBe(false);

    expect(puede(comite, "fondo:ver")).toBe(false);
    expect(puede(comite, "fondo:ver", "fondo-1")).toBe(true);
    expect(puede(comite, "fondo:votar_comite", "fondo-1")).toBe(true);
    expect(puede(comite, "fondo:evaluar", "fondo-1")).toBe(false);
    expect(puede(comite, "fondo:administrar", "fondo-1")).toBe(false);
    expect(puede(comite, "participe:gestionar", "fondo-1")).toBe(false);
    expect(puede(comite, "fondo:votar_comite", "fondo-2")).toBe(false);
    expect(puede(comite, "fondo:ver", "fondo-3")).toBe(false);
  });
});
