import { afterEach, describe, expect, it } from "vitest";
import {
  ROLES_INTERNOS,
  ROLES_USUARIO,
  type RolUsuario,
  debeConfigurarSegundoFactor,
  esRolInterno,
  puede,
  requiereSegundoFactor,
} from "../../src/lib/acceso";
import {
  type ConfigMicrosoft,
  construirCallbackMicrosoft,
  debeRechazarClavePorCuentaMicrosoft,
  diagnosticoConfigMicrosoft,
  esCorreoDeDominioPermitido,
  esCorreoVerificadoMicrosoft,
  evaluarAccesoMicrosoft,
  extraerCorreoMicrosoft,
  leerConfigMicrosoft,
  microsoftEstaConfigurado,
  obtenerMensajeErrorMicrosoft,
} from "../../src/server/auth/microsoft";

const TENANT_LOCKBRIDGE = "11111111-2222-3333-4444-555555555555";
const CONFIG_BASE: ConfigMicrosoft = {
  clientId: "client-id-prueba",
  clientSecret: "client-secret-prueba",
  tenantId: TENANT_LOCKBRIDGE,
  allowedDomain: "lockbridge.pe",
};

const ENV_2FA_ORIGINAL = process.env.SEGUNDO_FACTOR_OBLIGATORIO;

afterEach(() => {
  if (ENV_2FA_ORIGINAL === undefined) {
    delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
  } else {
    process.env.SEGUNDO_FACTOR_OBLIGATORIO = ENV_2FA_ORIGINAL;
  }
});

describe("configuración de Microsoft 365", () => {
  it("devuelve null cuando faltan clientId o clientSecret", () => {
    expect(leerConfigMicrosoft({})).toBeNull();
    expect(
      leerConfigMicrosoft({
        MICROSOFT_CLIENT_ID: "solo-id",
        MICROSOFT_TENANT_ID: TENANT_LOCKBRIDGE,
      }),
    ).toBeNull();
    expect(
      leerConfigMicrosoft({
        MICROSOFT_CLIENT_SECRET: "solo-secret",
        MICROSOFT_TENANT_ID: TENANT_LOCKBRIDGE,
      }),
    ).toBeNull();
    expect(microsoftEstaConfigurado({})).toBe(false);
  });

  it("rechaza tenant vacío o multi-tenant (common, organizations, consumers)", () => {
    for (const tenantInvalido of ["", "common", "COMMON", "organizations", "consumers"]) {
      const env = {
        MICROSOFT_CLIENT_ID: "id",
        MICROSOFT_CLIENT_SECRET: "secret",
        MICROSOFT_TENANT_ID: tenantInvalido,
      };
      expect(leerConfigMicrosoft(env)).toBeNull();
      expect(diagnosticoConfigMicrosoft(env)).toBeTruthy();
    }
  });

  it("rechaza dominio inválido y normaliza prefijo @ y mayúsculas", () => {
    expect(
      leerConfigMicrosoft({
        MICROSOFT_CLIENT_ID: "id",
        MICROSOFT_CLIENT_SECRET: "secret",
        MICROSOFT_TENANT_ID: TENANT_LOCKBRIDGE,
        MICROSOFT_ALLOWED_DOMAIN: "dominio invalido",
      }),
    ).toBeNull();

    expect(
      leerConfigMicrosoft({
        MICROSOFT_CLIENT_ID: " id ",
        MICROSOFT_CLIENT_SECRET: " secret ",
        MICROSOFT_TENANT_ID: ` ${TENANT_LOCKBRIDGE} `,
        MICROSOFT_ALLOWED_DOMAIN: " @Lockbridge.PE ",
      }),
    ).toEqual({
      clientId: "id",
      clientSecret: "secret",
      tenantId: TENANT_LOCKBRIDGE,
      allowedDomain: "lockbridge.pe",
    });
  });

  it("usa lockbridge.pe por defecto cuando MICROSOFT_ALLOWED_DOMAIN no está definido", () => {
    const env = {
      MICROSOFT_CLIENT_ID: "id",
      MICROSOFT_CLIENT_SECRET: "secret",
      MICROSOFT_TENANT_ID: TENANT_LOCKBRIDGE,
    };
    expect(leerConfigMicrosoft(env)).toEqual({
      clientId: "id",
      clientSecret: "secret",
      tenantId: TENANT_LOCKBRIDGE,
      allowedDomain: "lockbridge.pe",
    });
    expect(microsoftEstaConfigurado(env)).toBe(true);
    expect(diagnosticoConfigMicrosoft(env)).toBeNull();
  });
});

describe("validación de dominio y perfil Microsoft", () => {
  it("valida igualdad exacta del dominio y rechaza subdominios o dominios engañosos", () => {
    expect(esCorreoDeDominioPermitido("ana@lockbridge.pe", "lockbridge.pe")).toBe(true);
    expect(esCorreoDeDominioPermitido("  ANA@LOCKBRIDGE.PE ", "@Lockbridge.pe")).toBe(true);

    expect(esCorreoDeDominioPermitido("ana@evil-lockbridge.pe", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido("ana@sub.lockbridge.pe", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido("ana@lockbridge.pe.evil.com", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido("ana@lockbridge.pe@evil.com", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido("ana @lockbridge.pe", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido("@lockbridge.pe", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido("", "lockbridge.pe")).toBe(false);
    expect(esCorreoDeDominioPermitido(null, "lockbridge.pe")).toBe(false);
  });

  it("extrae el correo desde email, preferred_username o upn en ese orden", () => {
    expect(
      extraerCorreoMicrosoft({
        email: " Ana@Lockbridge.pe ",
        preferred_username: "otro@lockbridge.pe",
      }),
    ).toBe("ana@lockbridge.pe");
    expect(
      extraerCorreoMicrosoft({
        preferred_username: "Valeria@Lockbridge.pe",
        upn: "upn@lockbridge.pe",
      }),
    ).toBe("valeria@lockbridge.pe");
    expect(extraerCorreoMicrosoft({ upn: "Jorge@Lockbridge.pe" })).toBe("jorge@lockbridge.pe");
    expect(extraerCorreoMicrosoft({})).toBe("");
  });

  it("determina verificación de correo respetando negaciones explícitas e invitados del tenant", () => {
    expect(
      esCorreoVerificadoMicrosoft(
        { tid: TENANT_LOCKBRIDGE, acct: 0, email_verified: false },
        "ana@lockbridge.pe",
        CONFIG_BASE,
      ),
    ).toBe(false);
    expect(
      esCorreoVerificadoMicrosoft(
        { tid: TENANT_LOCKBRIDGE, acct: 0, xms_edov: false },
        "ana@lockbridge.pe",
        CONFIG_BASE,
      ),
    ).toBe(false);
    expect(
      esCorreoVerificadoMicrosoft(
        { tid: TENANT_LOCKBRIDGE, acct: 0, verified_primary_email: ["Ana@Lockbridge.pe"] },
        "ana@lockbridge.pe",
        CONFIG_BASE,
      ),
    ).toBe(true);
    expect(
      esCorreoVerificadoMicrosoft(
        { tid: TENANT_LOCKBRIDGE, acct: 0 },
        "ana@lockbridge.pe",
        CONFIG_BASE,
      ),
    ).toBe(true);
    expect(
      esCorreoVerificadoMicrosoft(
        { tid: TENANT_LOCKBRIDGE, acct: 1 },
        "ana@lockbridge.pe",
        CONFIG_BASE,
      ),
    ).toBe(false);
    expect(
      esCorreoVerificadoMicrosoft(
        { tid: "otro-tenant", acct: 0 },
        "ana@lockbridge.pe",
        CONFIG_BASE,
      ),
    ).toBe(false);
  });
});

describe("evaluarAccesoMicrosoft", () => {
  it("rechaza tenant incorrecto o faltante", () => {
    expect(
      evaluarAccesoMicrosoft({
        correo: "ana@lockbridge.pe",
        tid: "99999999-9999-9999-9999-999999999999",
        acct: 0,
        config: CONFIG_BASE,
        usuarioExistente: { id: "u-1", rol: "ADMIN" },
        invitacionVigente: null,
      }),
    ).toMatchObject({ permitido: false, codigo: "TENANT_NO_AUTORIZADO" });

    expect(
      evaluarAccesoMicrosoft({
        correo: "ana@lockbridge.pe",
        tid: null,
        acct: 0,
        config: CONFIG_BASE,
        usuarioExistente: { id: "u-1", rol: "ADMIN" },
        invitacionVigente: null,
      }),
    ).toMatchObject({ permitido: false, codigo: "TENANT_NO_AUTORIZADO" });
  });

  it("rechaza cuentas externas invitadas dentro del tenant (acct=1)", () => {
    expect(
      evaluarAccesoMicrosoft({
        correo: "ana@lockbridge.pe",
        tid: TENANT_LOCKBRIDGE,
        acct: 1,
        config: CONFIG_BASE,
        usuarioExistente: { id: "u-1", rol: "ADMIN" },
        invitacionVigente: null,
      }),
    ).toMatchObject({ permitido: false, codigo: "INVITADO_TENANT_NO_PERMITIDO" });
  });

  it("rechaza correos fuera del dominio exacto de Lockbridge", () => {
    for (const correo of [
      "externo@ejemplo.pe",
      "ana@evil-lockbridge.pe",
      "ana@sub.lockbridge.pe",
      "ana@lockbridge.pe.evil.com",
    ]) {
      expect(
        evaluarAccesoMicrosoft({
          correo,
          tid: TENANT_LOCKBRIDGE,
          acct: 0,
          config: CONFIG_BASE,
          usuarioExistente: null,
          invitacionVigente: {
            id: "inv-1",
            rol: "INVERSIONES",
            nombre: "Ana",
            fondosIds: ["f-1"],
          },
        }),
      ).toMatchObject({ permitido: false, codigo: "DOMINIO_NO_AUTORIZADO" });
    }
  });

  it("rechaza usuarios del dominio sin cuenta ni invitación vigente", () => {
    expect(
      evaluarAccesoMicrosoft({
        correo: "noinvitado@lockbridge.pe",
        tid: TENANT_LOCKBRIDGE,
        acct: 0,
        config: CONFIG_BASE,
        usuarioExistente: null,
        invitacionVigente: null,
      }),
    ).toMatchObject({ permitido: false, codigo: "NO_INVITADO" });
  });

  it("rechaza rol INVERSIONISTA tanto en usuario existente como en invitación", () => {
    expect(
      evaluarAccesoMicrosoft({
        correo: "cliente@lockbridge.pe",
        tid: TENANT_LOCKBRIDGE,
        acct: 0,
        config: CONFIG_BASE,
        usuarioExistente: { id: "u-inv", rol: "INVERSIONISTA" },
        invitacionVigente: null,
      }),
    ).toMatchObject({ permitido: false, codigo: "ROL_INVERSIONISTA_NO_PERMITIDO" });

    expect(
      evaluarAccesoMicrosoft({
        correo: "cliente@lockbridge.pe",
        tid: TENANT_LOCKBRIDGE,
        acct: 0,
        config: CONFIG_BASE,
        usuarioExistente: null,
        invitacionVigente: {
          id: "inv-cli",
          rol: "INVERSIONISTA",
          nombre: "Cliente",
          fondosIds: [],
        },
      }),
    ).toMatchObject({ permitido: false, codigo: "ROL_INVERSIONISTA_NO_PERMITIDO" });
  });

  it("permite a todos los roles internos existentes", () => {
    for (const rol of ROLES_INTERNOS) {
      expect(
        evaluarAccesoMicrosoft({
          correo: `${rol.toLowerCase()}@lockbridge.pe`,
          tid: TENANT_LOCKBRIDGE.toUpperCase(),
          acct: 0,
          config: CONFIG_BASE,
          usuarioExistente: { id: `u-${rol}`, rol },
          invitacionVigente: null,
        }),
      ).toEqual({
        permitido: true,
        origen: "USUARIO_EXISTENTE",
        usuarioId: `u-${rol}`,
        rol,
      });
    }
  });

  it("permite invitación vigente interna preservando rol, nombre y fondos asignados", () => {
    expect(
      evaluarAccesoMicrosoft({
        correo: "nuevo@lockbridge.pe",
        tid: TENANT_LOCKBRIDGE,
        acct: 0,
        config: CONFIG_BASE,
        usuarioExistente: null,
        invitacionVigente: {
          id: "inv-10",
          rol: "COMITE",
          nombre: "Sofía Delgado",
          fondosIds: ["fnd-1", "fnd-2"],
        },
      }),
    ).toEqual({
      permitido: true,
      origen: "INVITACION_VIGENTE",
      invitacionId: "inv-10",
      rol: "COMITE",
      nombre: "Sofía Delgado",
      fondosIds: ["fnd-1", "fnd-2"],
    });
  });
});

describe("restricción de correo y clave para cuentas Microsoft", () => {
  it("rechaza clave solo para roles internos con cuenta microsoft vinculada", () => {
    for (const rol of ROLES_INTERNOS) {
      expect(debeRechazarClavePorCuentaMicrosoft({ rol, tieneCuentaMicrosoft: true })).toBe(true);
      expect(debeRechazarClavePorCuentaMicrosoft({ rol, tieneCuentaMicrosoft: false })).toBe(false);
    }
    expect(
      debeRechazarClavePorCuentaMicrosoft({ rol: "INVERSIONISTA", tieneCuentaMicrosoft: true }),
    ).toBe(false);
    expect(
      debeRechazarClavePorCuentaMicrosoft({ rol: "INVERSIONISTA", tieneCuentaMicrosoft: false }),
    ).toBe(false);
  });
});

describe("matriz completa de segundo factor: rol × SEGUNDO_FACTOR_OBLIGATORIO × Microsoft × TOTP", () => {
  const valoresVariable: Array<{
    etiqueta: string;
    valor: string | undefined;
    obligatorio: boolean;
  }> = [
    { etiqueta: "true", valor: "true", obligatorio: true },
    { etiqueta: "false", valor: "false", obligatorio: false },
  ];

  const casos: Array<{
    rol: RolUsuario;
    etiquetaVar: string;
    valorVar: string | undefined;
    obligatorio: boolean;
    autenticadoConMicrosoft: boolean;
    twoFactorEnabled: boolean;
  }> = [];

  for (const rol of ROLES_USUARIO) {
    for (const variable of valoresVariable) {
      for (const autenticadoConMicrosoft of [false, true]) {
        for (const twoFactorEnabled of [false, true]) {
          casos.push({
            rol,
            etiquetaVar: variable.etiqueta,
            valorVar: variable.valor,
            obligatorio: variable.obligatorio,
            autenticadoConMicrosoft,
            twoFactorEnabled,
          });
        }
      }
    }
  }

  function accionPortalDeRol(rol: RolUsuario) {
    if (rol === "INVERSIONISTA") {
      return "portal:inversionista" as const;
    }
    if (rol === "EMPRESA") {
      return "portal:empresa" as const;
    }
    if (rol === "INVERSIONES" || rol === "COMITE") {
      return "portal:equipo" as const;
    }
    return "portal:backoffice" as const;
  }

  it.each(casos)(
    "$rol | SEGUNDO_FACTOR_OBLIGATORIO=$etiquetaVar | microsoft=$autenticadoConMicrosoft | totp=$twoFactorEnabled",
    ({ rol, valorVar, obligatorio, autenticadoConMicrosoft, twoFactorEnabled }) => {
      if (valorVar === undefined) {
        delete process.env.SEGUNDO_FACTOR_OBLIGATORIO;
      } else {
        process.env.SEGUNDO_FACTOR_OBLIGATORIO = valorVar;
      }

      const interno = esRolInterno(rol);
      const esperadoRequiere = interno && obligatorio && !autenticadoConMicrosoft;
      const esperadoDebeConfigurar = esperadoRequiere && !twoFactorEnabled;

      expect(requiereSegundoFactor(rol, { autenticadoConMicrosoft })).toBe(esperadoRequiere);
      expect(
        debeConfigurarSegundoFactor({
          rol,
          twoFactorEnabled,
          autenticadoConMicrosoft,
        }),
      ).toBe(esperadoDebeConfigurar);

      const usuario = {
        id: `usr-${rol}`,
        rol,
        twoFactorEnabled,
        autenticadoConMicrosoft,
        asignaciones: [{ fondoId: "fnd-1", rol }],
      };

      expect(puede(usuario, accionPortalDeRol(rol))).toBe(!esperadoDebeConfigurar);
      expect(puede(usuario, "fondo:ver", "fnd-1")).toBe(
        rol === "EMPRESA" ? false : !esperadoDebeConfigurar,
      );
    },
  );
});

describe("mensajes de error y callback de Microsoft", () => {
  it("mapea códigos conocidos y usa mensaje genérico seguro para códigos desconocidos", () => {
    expect(obtenerMensajeErrorMicrosoft("")).toBeNull();
    expect(obtenerMensajeErrorMicrosoft(undefined)).toBeNull();
    expect(obtenerMensajeErrorMicrosoft("DOMINIO_NO_AUTORIZADO")).toContain("dominio autorizado");
    expect(obtenerMensajeErrorMicrosoft("NO_INVITADO")).toContain("invitación vigente");
    expect(obtenerMensajeErrorMicrosoft("USAR_MICROSOFT_365")).toContain("Microsoft 365");
    expect(obtenerMensajeErrorMicrosoft("access_denied")).toContain("Cancelaste");
    const desconocido = obtenerMensajeErrorMicrosoft("<script>alert(1)</script>");
    expect(desconocido).toContain("No se pudo completar el inicio de sesión con Microsoft");
    expect(desconocido).not.toContain("<script>");
  });

  it("construye callbackURL interno sin permitir redirecciones abiertas ni bucles", () => {
    expect(construirCallbackMicrosoft(undefined)).toBe("/ingresar?microsoft=1");
    expect(construirCallbackMicrosoft("https://malicioso.ejemplo")).toBe("/ingresar?microsoft=1");
    expect(construirCallbackMicrosoft("//malicioso.ejemplo")).toBe("/ingresar?microsoft=1");
    expect(construirCallbackMicrosoft("/ingresar")).toBe("/ingresar?microsoft=1");
    expect(construirCallbackMicrosoft("/equipo/fondos")).toBe(
      "/ingresar?microsoft=1&destino=%2Fequipo%2Ffondos",
    );
  });
});
