import { Prisma } from "@prisma/client";
import type {
  EstadoAbonoCodigo,
  EstadoFondoCodigo,
  EstadoOperacionCodigo,
  MonedaCodigo,
  TipoAbonoCodigo,
  TipoOperacionCodigo,
  TipoPersonaCodigo,
  TipoRentaCodigo,
} from "../src/lib/fondos/types";

const MODO_REDONDEO = Prisma.Decimal.ROUND_HALF_UP;

export interface SeedFondo {
  id: string;
  codigo: string;
  nombre: string;
  moneda: MonedaCodigo;
  tipoRenta: TipoRentaCodigo;
  estado: EstadoFondoCodigo;
  fechaInicio: Date;
  plazoMeses: number;
  tasaObjetivo: string;
}

export interface SeedCuentaBancaria {
  id: string;
  fondoId: string;
  banco: string;
  moneda: MonedaCodigo;
  numeroEnmascarado: string;
}

export interface SeedOperacion {
  id: string;
  fondoId: string;
  nombre: string;
  tipo: TipoOperacionCodigo;
  monto: string;
  moneda: MonedaCodigo;
  estado: EstadoOperacionCodigo;
}

export interface SeedParticipe {
  id: string;
  tipoPersona: TipoPersonaCodigo;
  nombre: string;
  documentoEnmascarado: string;
  correo: string;
}

export interface SeedValorCuota {
  id: string;
  fondoId: string;
  fecha: Date;
  moneda: MonedaCodigo;
  valor: string;
}

export interface SeedAporte {
  id: string;
  suscripcionId: string;
  fecha: Date;
  moneda: MonedaCodigo;
  monto: string;
  cuotasEmitidas: string;
  valorCuotaUsado: string;
}

export interface SeedSuscripcion {
  id: string;
  participeId: string;
  fondoId: string;
  fecha: Date;
  moneda: MonedaCodigo;
  montoComprometido: string;
  cuotas: string;
}

export interface SeedAbono {
  id: string;
  suscripcionId: string;
  fechaProgramada: Date;
  fechaPagada: Date | null;
  tipo: TipoAbonoCodigo;
  moneda: MonedaCodigo;
  monto: string;
  estado: EstadoAbonoCodigo;
}

export interface SeedMovimientoBancario {
  id: string;
  cuentaId: string;
  fecha: Date;
  descripcion: string;
  monto: string;
  moneda: MonedaCodigo;
  aporteId: string | null;
  abonoId: string | null;
}

function fechaUtc(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export const FECHAS_CIERRE_MENSUAL: readonly string[] = [
  "2025-12-31",
  "2026-01-31",
  "2026-02-28",
  "2026-03-31",
  "2026-04-30",
  "2026-05-31",
  "2026-06-30",
  "2026-07-31",
  "2026-08-31",
  "2026-09-30",
  "2026-10-31",
  "2026-11-30",
];

export const SEED_FONDOS: readonly SeedFondo[] = [
  {
    id: "fnd-and-01",
    codigo: "FND-AND-01",
    nombre: "Fondo Andino Renta Fija I",
    moneda: "PEN",
    tipoRenta: "FIJA",
    estado: "ACTIVO",
    fechaInicio: fechaUtc("2025-01-15"),
    plazoMeses: 36,
    tasaObjetivo: "14.50",
  },
  {
    id: "fnd-pac-02",
    codigo: "FND-PAC-02",
    nombre: "Fondo Pacífico Inmobiliario II",
    moneda: "USD",
    tipoRenta: "VARIABLE",
    estado: "ACTIVO",
    fechaInicio: fechaUtc("2025-03-01"),
    plazoMeses: 48,
    tasaObjetivo: "16.20",
  },
  {
    id: "fnd-cor-01",
    codigo: "FND-COR-01",
    nombre: "Fondo Cordillera Empresarial I",
    moneda: "USD",
    tipoRenta: "FIJA",
    estado: "ACTIVO",
    fechaInicio: fechaUtc("2025-06-15"),
    plazoMeses: 24,
    tasaObjetivo: "12.80",
  },
  {
    id: "fnd-alt-01",
    codigo: "FND-ALT-01",
    nombre: "Fondo Altiplano Infraestructura I",
    moneda: "PEN",
    tipoRenta: "VARIABLE",
    estado: "EN_CAPTACION",
    fechaInicio: fechaUtc("2025-11-01"),
    plazoMeses: 60,
    tasaObjetivo: "15.40",
  },
  {
    id: "fnd-cni-02",
    codigo: "FND-CNI-02",
    nombre: "Fondo Costa Norte Comercial II",
    moneda: "USD",
    tipoRenta: "FIJA",
    estado: "LIQUIDADO",
    fechaInicio: fechaUtc("2024-06-01"),
    plazoMeses: 18,
    tasaObjetivo: "11.50",
  },
];

export const SEED_CUENTAS_BANCARIAS: readonly SeedCuentaBancaria[] = [
  {
    id: "cta-and-01",
    fondoId: "fnd-and-01",
    banco: "BCP",
    moneda: "PEN",
    numeroEnmascarado: "BCP ···4102",
  },
  {
    id: "cta-and-02",
    fondoId: "fnd-and-01",
    banco: "Interbank",
    moneda: "PEN",
    numeroEnmascarado: "Interbank ···8391",
  },
  {
    id: "cta-pac-01",
    fondoId: "fnd-pac-02",
    banco: "BBVA",
    moneda: "USD",
    numeroEnmascarado: "BBVA ···2745",
  },
  {
    id: "cta-pac-02",
    fondoId: "fnd-pac-02",
    banco: "Scotiabank",
    moneda: "USD",
    numeroEnmascarado: "Scotiabank ···6018",
  },
  {
    id: "cta-cor-01",
    fondoId: "fnd-cor-01",
    banco: "BCP",
    moneda: "USD",
    numeroEnmascarado: "BCP ···5534",
  },
  {
    id: "cta-alt-01",
    fondoId: "fnd-alt-01",
    banco: "Interbank",
    moneda: "PEN",
    numeroEnmascarado: "Interbank ···7280",
  },
  {
    id: "cta-cni-01",
    fondoId: "fnd-cni-02",
    banco: "BBVA",
    moneda: "USD",
    numeroEnmascarado: "BBVA ···9126",
  },
];

export const SEED_OPERACIONES: readonly SeedOperacion[] = [
  {
    id: "opr-001",
    fondoId: "fnd-and-01",
    nombre: "Capital de trabajo Textil Valle Sur",
    tipo: "PRESTAMO",
    monto: "1200000.00",
    moneda: "PEN",
    estado: "VIGENTE",
  },
  {
    id: "opr-002",
    fondoId: "fnd-and-01",
    nombre: "Descuento de facturas Agroindustria Mantaro",
    tipo: "TITULIZACION_FIJA",
    monto: "850000.00",
    moneda: "PEN",
    estado: "VIGENTE",
  },
  {
    id: "opr-003",
    fondoId: "fnd-pac-02",
    nombre: "Desarrollo residencial Mirador Barranco",
    tipo: "TITULIZACION_VARIABLE_CASCADA",
    monto: "1800000.00",
    moneda: "USD",
    estado: "VIGENTE",
  },
  {
    id: "opr-004",
    fondoId: "fnd-pac-02",
    nombre: "Parque logístico Lurín Norte",
    tipo: "TITULIZACION_VARIABLE_PURA",
    monto: "1400000.00",
    moneda: "USD",
    estado: "EN_VIGILANCIA",
  },
  {
    id: "opr-005",
    fondoId: "fnd-cor-01",
    nombre: "Expansión de flota Logística Santa Clara",
    tipo: "PRESTAMO",
    monto: "650000.00",
    moneda: "USD",
    estado: "VIGENTE",
  },
  {
    id: "opr-006",
    fondoId: "fnd-cor-01",
    nombre: "Bono estructurado Clínicas del Sur",
    tipo: "TITULIZACION_FIJA",
    monto: "900000.00",
    moneda: "USD",
    estado: "EN_COMITE",
  },
  {
    id: "opr-007",
    fondoId: "fnd-alt-01",
    nombre: "Concesión vial Tramo Puno Este",
    tipo: "TITULIZACION_VARIABLE_CASCADA",
    monto: "2100000.00",
    moneda: "PEN",
    estado: "EN_EVALUACION",
  },
  {
    id: "opr-008",
    fondoId: "fnd-cni-02",
    nombre: "Centro comercial Paseo Piura",
    tipo: "TITULIZACION_FIJA",
    monto: "1100000.00",
    moneda: "USD",
    estado: "PAGADA",
  },
];

export const SEED_PARTICIPES: readonly SeedParticipe[] = [
  {
    id: "prt-01",
    tipoPersona: "NATURAL",
    nombre: "Diego Morales Salas",
    documentoEnmascarado: "DNI ····4821",
    correo: "inversionista@ejemplo.pe",
  },
  {
    id: "prt-02",
    tipoPersona: "NATURAL",
    nombre: "Lucía Paredes Quispe",
    documentoEnmascarado: "DNI ····3194",
    correo: "lucia.paredes@ejemplo.pe",
  },
  {
    id: "prt-03",
    tipoPersona: "JURIDICA",
    nombre: "Inversiones Rímac Norte SAC",
    documentoEnmascarado: "RUC 20······142",
    correo: "tesoreria.rimacnorte@ejemplo.pe",
  },
  {
    id: "prt-04",
    tipoPersona: "NATURAL",
    nombre: "Martín Cabrera Huamán",
    documentoEnmascarado: "DNI ····5602",
    correo: "martin.cabrera@ejemplo.pe",
  },
  {
    id: "prt-05",
    tipoPersona: "NATURAL",
    nombre: "Valeria Mendoza Torres",
    documentoEnmascarado: "DNI ····7743",
    correo: "valeria.mendoza@ejemplo.pe",
  },
  {
    id: "prt-06",
    tipoPersona: "JURIDICA",
    nombre: "Grupo Patrimonial Miraflores SAC",
    documentoEnmascarado: "RUC 20······289",
    correo: "finanzas.miraflores@ejemplo.pe",
  },
  {
    id: "prt-07",
    tipoPersona: "NATURAL",
    nombre: "Andrés Rojas Vega",
    documentoEnmascarado: "DNI ····2158",
    correo: "andres.rojas@ejemplo.pe",
  },
  {
    id: "prt-08",
    tipoPersona: "NATURAL",
    nombre: "Camila Navarro Delgado",
    documentoEnmascarado: "DNI ····6309",
    correo: "camila.navarro@ejemplo.pe",
  },
  {
    id: "prt-09",
    tipoPersona: "JURIDICA",
    nombre: "Asesoría Financiera Sur EIRL",
    documentoEnmascarado: "RUC 20······354",
    correo: "contacto.asesoriasur@ejemplo.pe",
  },
  {
    id: "prt-10",
    tipoPersona: "NATURAL",
    nombre: "Jorge Castillo Benítez",
    documentoEnmascarado: "DNI ····8417",
    correo: "jorge.castillo@ejemplo.pe",
  },
  {
    id: "prt-11",
    tipoPersona: "NATURAL",
    nombre: "Sofía Herrera Luján",
    documentoEnmascarado: "DNI ····1946",
    correo: "sofia.herrera@ejemplo.pe",
  },
  {
    id: "prt-12",
    tipoPersona: "JURIDICA",
    nombre: "Constructora Horizonte Callao SAC",
    documentoEnmascarado: "RUC 20······417",
    correo: "contabilidad.horizonte@ejemplo.pe",
  },
  {
    id: "prt-13",
    tipoPersona: "NATURAL",
    nombre: "Ricardo Flores Peña",
    documentoEnmascarado: "DNI ····9275",
    correo: "ricardo.flores@ejemplo.pe",
  },
  {
    id: "prt-14",
    tipoPersona: "NATURAL",
    nombre: "Elena Quispe Aguilar",
    documentoEnmascarado: "DNI ····4530",
    correo: "elena.quispe@ejemplo.pe",
  },
  {
    id: "prt-15",
    tipoPersona: "JURIDICA",
    nombre: "Holding Comercial Trujillo SA",
    documentoEnmascarado: "RUC 20······528",
    correo: "inversiones.trujillo@ejemplo.pe",
  },
  {
    id: "prt-16",
    tipoPersona: "NATURAL",
    nombre: "Fernando Díaz Campos",
    documentoEnmascarado: "DNI ····3864",
    correo: "fernando.diaz@ejemplo.pe",
  },
  {
    id: "prt-17",
    tipoPersona: "NATURAL",
    nombre: "Mariana Soto Espinoza",
    documentoEnmascarado: "DNI ····7120",
    correo: "mariana.soto@ejemplo.pe",
  },
  {
    id: "prt-18",
    tipoPersona: "JURIDICA",
    nombre: "Servicios Integrales Arequipa SAC",
    documentoEnmascarado: "RUC 20······603",
    correo: "tesoreria.arequipa@ejemplo.pe",
  },
  {
    id: "prt-19",
    tipoPersona: "NATURAL",
    nombre: "Gabriel Romero Chávez",
    documentoEnmascarado: "DNI ····5081",
    correo: "gabriel.romero@ejemplo.pe",
  },
  {
    id: "prt-20",
    tipoPersona: "NATURAL",
    nombre: "Natalia León Ramos",
    documentoEnmascarado: "DNI ····6492",
    correo: "natalia.leon@ejemplo.pe",
  },
  {
    id: "prt-21",
    tipoPersona: "JURIDICA",
    nombre: "Distribuidora Cusco Valle SAC",
    documentoEnmascarado: "RUC 20······719",
    correo: "finanzas.cuscovalle@ejemplo.pe",
  },
  {
    id: "prt-22",
    tipoPersona: "NATURAL",
    nombre: "Pablo Vega Ordóñez",
    documentoEnmascarado: "DNI ····2734",
    correo: "pablo.vega@ejemplo.pe",
  },
  {
    id: "prt-23",
    tipoPersona: "NATURAL",
    nombre: "Daniela Silva Fuentes",
    documentoEnmascarado: "DNI ····8856",
    correo: "daniela.silva@ejemplo.pe",
  },
  {
    id: "prt-24",
    tipoPersona: "JURIDICA",
    nombre: "Agropecuaria Chiclayo Verde SAC",
    documentoEnmascarado: "RUC 20······831",
    correo: "gerencia.chiclayoverde@ejemplo.pe",
  },
  {
    id: "prt-25",
    tipoPersona: "NATURAL",
    nombre: "Héctor Cruz Medina",
    documentoEnmascarado: "DNI ····1529",
    correo: "hector.cruz@ejemplo.pe",
  },
  {
    id: "prt-26",
    tipoPersona: "NATURAL",
    nombre: "Paola Guzmán Bravo",
    documentoEnmascarado: "DNI ····4378",
    correo: "paola.guzman@ejemplo.pe",
  },
  {
    id: "prt-27",
    tipoPersona: "JURIDICA",
    nombre: "Estudio Consultor San Borja SRL",
    documentoEnmascarado: "RUC 20······946",
    correo: "administracion.sanborja@ejemplo.pe",
  },
  {
    id: "prt-28",
    tipoPersona: "NATURAL",
    nombre: "Álvaro Méndez Cortez",
    documentoEnmascarado: "DNI ····7912",
    correo: "alvaro.mendez@ejemplo.pe",
  },
  {
    id: "prt-29",
    tipoPersona: "NATURAL",
    nombre: "Claudia Reyes Lozano",
    documentoEnmascarado: "DNI ····3405",
    correo: "claudia.reyes@ejemplo.pe",
  },
  {
    id: "prt-30",
    tipoPersona: "NATURAL",
    nombre: "Renato Pinedo Arce",
    documentoEnmascarado: "DNI ····6183",
    correo: "renato.pinedo@ejemplo.pe",
  },
];

const VALORES_POR_FONDO: Record<string, readonly string[]> = {
  "fnd-and-01": [
    "100.00000000",
    "101.14000000",
    "102.29000000",
    "103.46000000",
    "104.64000000",
    "105.83000000",
    "107.04000000",
    "108.26000000",
    "109.49000000",
    "110.74000000",
    "112.00000000",
    "113.28000000",
  ],
  "fnd-pac-02": [
    "100.00000000",
    "101.65000000",
    "103.40000000",
    "102.95000000",
    "104.80000000",
    "106.75000000",
    "108.50000000",
    "107.90000000",
    "110.15000000",
    "112.30000000",
    "114.10000000",
    "115.85000000",
  ],
  "fnd-cor-01": [
    "100.00000000",
    "101.01000000",
    "102.03000000",
    "103.06000000",
    "104.10000000",
    "105.15000000",
    "106.21000000",
    "107.28000000",
    "108.36000000",
    "109.45000000",
    "110.55000000",
    "111.66000000",
  ],
  "fnd-alt-01": [
    "100.00000000",
    "100.55000000",
    "101.20000000",
    "102.05000000",
    "103.10000000",
    "102.85000000",
    "104.15000000",
    "105.45000000",
    "106.90000000",
    "108.25000000",
    "109.75000000",
    "111.30000000",
  ],
  "fnd-cni-02": [
    "108.20000000",
    "109.10000000",
    "110.00000000",
    "110.90000000",
    "111.80000000",
    "112.70000000",
    "113.60000000",
    "114.50000000",
    "115.40000000",
    "115.40000000",
    "115.40000000",
    "115.40000000",
  ],
};

export const SEED_VALORES_CUOTA: readonly SeedValorCuota[] = SEED_FONDOS.flatMap((fondo) => {
  const serie = VALORES_POR_FONDO[fondo.id] ?? [];
  return FECHAS_CIERRE_MENSUAL.map((isoFecha, index) => ({
    id: `vc-${fondo.id.replace("fnd-", "")}-${isoFecha.slice(0, 7).replace("-", "")}`,
    fondoId: fondo.id,
    fecha: fechaUtc(isoFecha),
    moneda: fondo.moneda,
    valor: serie[index] ?? "100.00000000",
  }));
});

const VALOR_CUOTA_LOOKUP = new Map<string, string>(
  SEED_VALORES_CUOTA.map((vc) => [
    `${vc.fondoId}|${vc.fecha.toISOString().slice(0, 10)}`,
    vc.valor,
  ]),
);

const FONDO_BY_ID = new Map<string, SeedFondo>(SEED_FONDOS.map((f) => [f.id, f]));

const CUENTA_PRINCIPAL_POR_FONDO: Record<string, string> = {
  "fnd-and-01": "cta-and-01",
  "fnd-pac-02": "cta-pac-01",
  "fnd-cor-01": "cta-cor-01",
  "fnd-alt-01": "cta-alt-01",
  "fnd-cni-02": "cta-cni-01",
};

interface SuscripcionSpec {
  id: string;
  participeId: string;
  fondoId: string;
  fecha: string;
  montoComprometido: string;
  aportes: readonly { id: string; fecha: string; monto: string }[];
}

const SUSCRIPCION_SPECS: readonly SuscripcionSpec[] = [
  // Showcase investor: inversionista@ejemplo.pe (PEN + USD, FIJA + VARIABLE)
  {
    id: "sus-001",
    participeId: "prt-01",
    fondoId: "fnd-and-01",
    fecha: "2025-12-31",
    montoComprometido: "150000.00",
    aportes: [
      { id: "apo-001", fecha: "2025-12-31", monto: "100000.00" },
      { id: "apo-002", fecha: "2026-03-31", monto: "50000.00" },
    ],
  },
  {
    id: "sus-002",
    participeId: "prt-01",
    fondoId: "fnd-pac-02",
    fecha: "2026-01-31",
    montoComprometido: "60000.00",
    aportes: [
      { id: "apo-003", fecha: "2026-01-31", monto: "40000.00" },
      { id: "apo-004", fecha: "2026-06-30", monto: "20000.00" },
    ],
  },
  {
    id: "sus-003",
    participeId: "prt-01",
    fondoId: "fnd-cor-01",
    fecha: "2026-02-28",
    montoComprometido: "35000.00",
    aportes: [{ id: "apo-005", fecha: "2026-02-28", monto: "35000.00" }],
  },
  {
    id: "sus-004",
    participeId: "prt-01",
    fondoId: "fnd-alt-01",
    fecha: "2026-07-31",
    montoComprometido: "45000.00",
    aportes: [{ id: "apo-006", fecha: "2026-07-31", monto: "45000.00" }],
  },
  // Remaining 29 partícipes distributed across the 5 funds
  ...SEED_PARTICIPES.slice(1).map((participe, idx): SuscripcionSpec => {
    const fondoOrder = ["fnd-and-01", "fnd-pac-02", "fnd-cor-01", "fnd-alt-01", "fnd-cni-02"];
    const fondoId = fondoOrder[idx % fondoOrder.length] ?? "fnd-and-01";
    const fechaIso = FECHAS_CIERRE_MENSUAL[idx % 7] ?? "2025-12-31";
    const baseNum = 25000 + (idx % 6) * 15000;
    const monto = `${baseNum}.00`;
    const susNum = String(idx + 5).padStart(3, "0");
    const apoNum = String(idx + 7).padStart(3, "0");
    return {
      id: `sus-${susNum}`,
      participeId: participe.id,
      fondoId,
      fecha: fechaIso,
      montoComprometido: monto,
      aportes: [{ id: `apo-${apoNum}`, fecha: fechaIso, monto }],
    };
  }),
  // Extra second subscriptions for select juridical investors
  {
    id: "sus-034",
    participeId: "prt-03",
    fondoId: "fnd-pac-02",
    fecha: "2026-03-31",
    montoComprometido: "80000.00",
    aportes: [{ id: "apo-036", fecha: "2026-03-31", monto: "80000.00" }],
  },
  {
    id: "sus-035",
    participeId: "prt-06",
    fondoId: "fnd-and-01",
    fecha: "2026-02-28",
    montoComprometido: "120000.00",
    aportes: [{ id: "apo-037", fecha: "2026-02-28", monto: "120000.00" }],
  },
  {
    id: "sus-036",
    participeId: "prt-12",
    fondoId: "fnd-cni-02",
    fecha: "2025-12-31",
    montoComprometido: "50000.00",
    aportes: [{ id: "apo-038", fecha: "2025-12-31", monto: "50000.00" }],
  },
];

function construirSuscripcionesYAportes(): {
  suscripciones: SeedSuscripcion[];
  aportes: SeedAporte[];
} {
  const suscripciones: SeedSuscripcion[] = [];
  const aportes: SeedAporte[] = [];

  for (const spec of SUSCRIPCION_SPECS) {
    const fondo = FONDO_BY_ID.get(spec.fondoId);
    if (!fondo) {
      throw new Error(`Fondo no encontrado en seed: ${spec.fondoId}`);
    }

    let cuotasAcumuladas = new Prisma.Decimal(0);

    for (const apo of spec.aportes) {
      const valorCuotaUsado = VALOR_CUOTA_LOOKUP.get(`${spec.fondoId}|${apo.fecha}`);
      if (!valorCuotaUsado) {
        throw new Error(`Valor cuota no encontrado para ${spec.fondoId} en ${apo.fecha}`);
      }
      const cuotasEmitidas = new Prisma.Decimal(apo.monto)
        .div(new Prisma.Decimal(valorCuotaUsado))
        .toDecimalPlaces(8, MODO_REDONDEO);

      cuotasAcumuladas = cuotasAcumuladas.add(cuotasEmitidas);

      aportes.push({
        id: apo.id,
        suscripcionId: spec.id,
        fecha: fechaUtc(apo.fecha),
        moneda: fondo.moneda,
        monto: apo.monto,
        cuotasEmitidas: cuotasEmitidas.toFixed(8),
        valorCuotaUsado,
      });
    }

    suscripciones.push({
      id: spec.id,
      participeId: spec.participeId,
      fondoId: spec.fondoId,
      fecha: fechaUtc(spec.fecha),
      moneda: fondo.moneda,
      montoComprometido: spec.montoComprometido,
      cuotas: cuotasAcumuladas.toDecimalPlaces(8, MODO_REDONDEO).toFixed(8),
    });
  }

  return { suscripciones, aportes };
}

const { suscripciones: SUSCRIPCIONES_GEN, aportes: APORTES_GEN } = construirSuscripcionesYAportes();

export const SEED_SUSCRIPCIONES: readonly SeedSuscripcion[] = SUSCRIPCIONES_GEN;
export const SEED_APORTES: readonly SeedAporte[] = APORTES_GEN;

function construirAbonos(): SeedAbono[] {
  const abonos: SeedAbono[] = [
    // Showcase investor: PRT-01 (PAGADO INTERES/DIVIDENDO/CAPITAL + PROGRAMADO a futuro)
    {
      id: "abn-001",
      suscripcionId: "sus-001",
      fechaProgramada: fechaUtc("2026-03-31"),
      fechaPagada: fechaUtc("2026-03-31"),
      tipo: "INTERES",
      moneda: "PEN",
      monto: "3500.00",
      estado: "PAGADO",
    },
    {
      id: "abn-002",
      suscripcionId: "sus-001",
      fechaProgramada: fechaUtc("2026-06-30"),
      fechaPagada: fechaUtc("2026-06-30"),
      tipo: "INTERES",
      moneda: "PEN",
      monto: "5250.00",
      estado: "PAGADO",
    },
    {
      id: "abn-003",
      suscripcionId: "sus-001",
      fechaProgramada: fechaUtc("2026-09-30"),
      fechaPagada: fechaUtc("2026-09-30"),
      tipo: "INTERES",
      moneda: "PEN",
      monto: "5250.00",
      estado: "PAGADO",
    },
    {
      id: "abn-004",
      suscripcionId: "sus-001",
      fechaProgramada: fechaUtc("2026-09-30"),
      fechaPagada: fechaUtc("2026-09-30"),
      tipo: "CAPITAL",
      moneda: "PEN",
      monto: "15000.00",
      estado: "PAGADO",
    },
    {
      id: "abn-005",
      suscripcionId: "sus-001",
      fechaProgramada: fechaUtc("2026-12-31"),
      fechaPagada: null,
      tipo: "INTERES",
      moneda: "PEN",
      monto: "4800.00",
      estado: "PROGRAMADO",
    },
    {
      id: "abn-006",
      suscripcionId: "sus-002",
      fechaProgramada: fechaUtc("2026-06-30"),
      fechaPagada: fechaUtc("2026-06-30"),
      tipo: "DIVIDENDO",
      moneda: "USD",
      monto: "1600.00",
      estado: "PAGADO",
    },
    {
      id: "abn-007",
      suscripcionId: "sus-002",
      fechaProgramada: fechaUtc("2026-10-31"),
      fechaPagada: fechaUtc("2026-10-31"),
      tipo: "DIVIDENDO",
      moneda: "USD",
      monto: "2400.00",
      estado: "PAGADO",
    },
    {
      id: "abn-008",
      suscripcionId: "sus-002",
      fechaProgramada: fechaUtc("2027-01-15"),
      fechaPagada: null,
      tipo: "DIVIDENDO",
      moneda: "USD",
      monto: "2550.00",
      estado: "PROGRAMADO",
    },
    {
      id: "abn-009",
      suscripcionId: "sus-003",
      fechaProgramada: fechaUtc("2026-05-31"),
      fechaPagada: fechaUtc("2026-05-31"),
      tipo: "INTERES",
      moneda: "USD",
      monto: "1100.00",
      estado: "PAGADO",
    },
    {
      id: "abn-010",
      suscripcionId: "sus-003",
      fechaProgramada: fechaUtc("2026-11-30"),
      fechaPagada: fechaUtc("2026-11-30"),
      tipo: "INTERES",
      moneda: "USD",
      monto: "1100.00",
      estado: "PAGADO",
    },
    {
      id: "abn-011",
      suscripcionId: "sus-003",
      fechaProgramada: fechaUtc("2027-02-28"),
      fechaPagada: null,
      tipo: "INTERES",
      moneda: "USD",
      monto: "1100.00",
      estado: "PROGRAMADO",
    },
    {
      id: "abn-012",
      suscripcionId: "sus-004",
      fechaProgramada: fechaUtc("2027-01-31"),
      fechaPagada: null,
      tipo: "DIVIDENDO",
      moneda: "PEN",
      monto: "1350.00",
      estado: "PROGRAMADO",
    },
    {
      id: "abn-013",
      suscripcionId: "sus-004",
      fechaProgramada: fechaUtc("2026-10-31"),
      fechaPagada: null,
      tipo: "DIVIDENDO",
      moneda: "PEN",
      monto: "900.00",
      estado: "ANULADO",
    },
  ];

  let nextId = 14;
  for (const sus of SEED_SUSCRIPCIONES.slice(4)) {
    const fondo = FONDO_BY_ID.get(sus.fondoId);
    if (!fondo) continue;

    const tipoRentaAbono: TipoAbonoCodigo = fondo.tipoRenta === "FIJA" ? "INTERES" : "DIVIDENDO";
    const montoBase = new Prisma.Decimal(sus.montoComprometido);
    const rentaTrimestral = montoBase
      .mul(new Prisma.Decimal(fondo.tasaObjetivo))
      .div(new Prisma.Decimal(400))
      .toDecimalPlaces(2, MODO_REDONDEO)
      .toFixed(2);

    if (fondo.estado === "LIQUIDADO") {
      abonos.push({
        id: `abn-${String(nextId++).padStart(3, "0")}`,
        suscripcionId: sus.id,
        fechaProgramada: fechaUtc("2026-06-30"),
        fechaPagada: fechaUtc("2026-06-30"),
        tipo: "INTERES",
        moneda: sus.moneda,
        monto: rentaTrimestral,
        estado: "PAGADO",
      });
      abonos.push({
        id: `abn-${String(nextId++).padStart(3, "0")}`,
        suscripcionId: sus.id,
        fechaProgramada: fechaUtc("2026-08-31"),
        fechaPagada: fechaUtc("2026-08-31"),
        tipo: "CAPITAL",
        moneda: sus.moneda,
        monto: sus.montoComprometido,
        estado: "PAGADO",
      });
    } else {
      abonos.push({
        id: `abn-${String(nextId++).padStart(3, "0")}`,
        suscripcionId: sus.id,
        fechaProgramada: fechaUtc("2026-09-30"),
        fechaPagada: fechaUtc("2026-09-30"),
        tipo: tipoRentaAbono,
        moneda: sus.moneda,
        monto: rentaTrimestral,
        estado: "PAGADO",
      });
      abonos.push({
        id: `abn-${String(nextId++).padStart(3, "0")}`,
        suscripcionId: sus.id,
        fechaProgramada: fechaUtc("2026-12-31"),
        fechaPagada: null,
        tipo: tipoRentaAbono,
        moneda: sus.moneda,
        monto: rentaTrimestral,
        estado: "PROGRAMADO",
      });
    }
  }

  return abonos;
}

export const SEED_ABONOS: readonly SeedAbono[] = construirAbonos();

function construirMovimientosBancarios(): SeedMovimientoBancario[] {
  const susById = new Map<string, SeedSuscripcion>(SEED_SUSCRIPCIONES.map((s) => [s.id, s]));
  const movimientos: SeedMovimientoBancario[] = [];

  for (const aporte of SEED_APORTES) {
    const sus = susById.get(aporte.suscripcionId);
    if (!sus) continue;
    const cuentaId = CUENTA_PRINCIPAL_POR_FONDO[sus.fondoId];
    if (!cuentaId) continue;

    movimientos.push({
      id: `mov-${aporte.id}`,
      cuentaId,
      fecha: aporte.fecha,
      descripcion: `Aporte recibido suscripción ${sus.id.toUpperCase()}`,
      monto: aporte.monto,
      moneda: aporte.moneda,
      aporteId: aporte.id,
      abonoId: null,
    });
  }

  for (const abono of SEED_ABONOS) {
    if (abono.estado !== "PAGADO" || !abono.fechaPagada) continue;
    const sus = susById.get(abono.suscripcionId);
    if (!sus) continue;
    const cuentaId = CUENTA_PRINCIPAL_POR_FONDO[sus.fondoId];
    if (!cuentaId) continue;

    const egreso = new Prisma.Decimal(abono.monto).negated().toFixed(2);
    movimientos.push({
      id: `mov-${abono.id}`,
      cuentaId,
      fecha: abono.fechaPagada,
      descripcion: `Pago ${abono.tipo.toLowerCase()} suscripción ${sus.id.toUpperCase()}`,
      monto: egreso,
      moneda: abono.moneda,
      aporteId: null,
      abonoId: abono.id,
    });
  }

  // Movimientos bancarios pendientes sin conciliar
  movimientos.push(
    {
      id: "mov-pen-001",
      cuentaId: "cta-and-01",
      fecha: fechaUtc("2026-11-28"),
      descripcion: "Transferencia recibida por identificar ref. 44019",
      monto: "12500.00",
      moneda: "PEN",
      aporteId: null,
      abonoId: null,
    },
    {
      id: "mov-pen-002",
      cuentaId: "cta-and-02",
      fecha: fechaUtc("2026-11-30"),
      descripcion: "Comisión mantenimiento de cuenta corriente",
      monto: "-45.00",
      moneda: "PEN",
      aporteId: null,
      abonoId: null,
    },
    {
      id: "mov-pen-003",
      cuentaId: "cta-pac-01",
      fecha: fechaUtc("2026-11-29"),
      descripcion: "Intereses ganados en cuenta recaudadora",
      monto: "312.40",
      moneda: "USD",
      aporteId: null,
      abonoId: null,
    },
    {
      id: "mov-pen-004",
      cuentaId: "cta-cor-01",
      fecha: fechaUtc("2026-12-02"),
      descripcion: "Transferencia en tránsito por conciliar ref. 88120",
      monto: "5000.00",
      moneda: "USD",
      aporteId: null,
      abonoId: null,
    },
    {
      id: "mov-pen-005",
      cuentaId: "cta-alt-01",
      fecha: fechaUtc("2026-12-03"),
      descripcion: "Comisión bancaria por transferencias interbancarias",
      monto: "-28.50",
      moneda: "PEN",
      aporteId: null,
      abonoId: null,
    },
  );

  return movimientos;
}

export const SEED_MOVIMIENTOS_BANCARIOS: readonly SeedMovimientoBancario[] =
  construirMovimientosBancarios();
