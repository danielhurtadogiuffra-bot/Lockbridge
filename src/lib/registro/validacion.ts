import {
  BANCOS_PERU,
  OPCIONES_MONEDA_CUENTA,
  OPCIONES_ORIGEN_FONDOS,
  OPCIONES_TIPO_CUENTA,
  OPCIONES_TIPO_DOCUMENTO,
} from "./catalogos";
import {
  ErrorRegistro,
  type DatosCuentaPagosValidados,
  type DatosFichaValidados,
  type DatosRegistroValidados,
  type MonedaCuenta,
  type OrigenFondos,
  type TipoCuentaBancaria,
  type TipoDocumentoCliente,
} from "./types";

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_DNI = /^\d{8}$/;
const REGEX_CE = /^[A-Za-z0-9]{8,12}$/;
const REGEX_RUC = /^(10|20)\d{9}$/;

function leerObjeto(entrada: unknown): Record<string, unknown> {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    throw new ErrorRegistro("Los datos enviados no tienen un formato válido.", "VALIDACION", 400);
  }
  return entrada as Record<string, unknown>;
}

function textoLimpio(valor: unknown): string {
  return typeof valor === "string" ? valor.trim().replace(/\s+/g, " ") : "";
}

function textoOpcional(valor: unknown, max: number): string | null {
  const limpio = textoLimpio(valor);
  if (!limpio) {
    return null;
  }
  return limpio.slice(0, max);
}

export function normalizarCorreoRegistro(valor: unknown): string {
  const correo = textoLimpio(valor).toLowerCase();
  if (!correo || correo.length > 180 || !REGEX_CORREO.test(correo)) {
    throw new ErrorRegistro("Ingresa un correo electrónico válido.", "VALIDACION", 400, "email");
  }
  return correo;
}

export function normalizarTelefonoPeru(valor: unknown): string {
  const crudo = textoLimpio(valor);
  const soloDigitos = crudo.replace(/\D/g, "");
  if (soloDigitos.length === 9 && soloDigitos.startsWith("9")) {
    return `+51 ${soloDigitos.slice(0, 3)} ${soloDigitos.slice(3, 6)} ${soloDigitos.slice(6)}`;
  }
  if (soloDigitos.length === 11 && soloDigitos.startsWith("519")) {
    const local = soloDigitos.slice(2);
    return `+51 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  throw new ErrorRegistro(
    "Ingresa un número de celular de Perú válido (9 dígitos).",
    "VALIDACION",
    400,
    "telefono",
  );
}

export function normalizarNombreComparacion(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function obtenerNombreTitularFicha(ficha: {
  tipoDocumento: TipoDocumentoCliente | null;
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
}): string | null {
  if (ficha.tipoDocumento === "RUC") {
    const razon = ficha.razonSocial?.trim();
    if (razon) {
      return razon;
    }
  }
  const combinado = [ficha.nombres?.trim(), ficha.apellidos?.trim()].filter(Boolean).join(" ");
  return combinado || null;
}

export function coincideTitularCuenta(nombreFicha: string, titularIngresado: string): boolean {
  const a = normalizarNombreComparacion(nombreFicha);
  const b = normalizarNombreComparacion(titularIngresado);
  if (!a || !b) {
    return false;
  }
  return a === b;
}

export function validarRegistroEntrada(entrada: unknown): DatosRegistroValidados {
  const datos = leerObjeto(entrada);
  const nombres = textoLimpio(datos.nombres);
  const apellidos = textoLimpio(datos.apellidos);

  if (nombres.length < 2 || nombres.length > 100) {
    throw new ErrorRegistro("Ingresa tus nombres.", "VALIDACION", 400, "nombres");
  }
  if (apellidos.length < 2 || apellidos.length > 120) {
    throw new ErrorRegistro("Ingresa tus apellidos.", "VALIDACION", 400, "apellidos");
  }

  const email = normalizarCorreoRegistro(datos.email);
  const telefono = normalizarTelefonoPeru(datos.telefono);
  const password = typeof datos.password === "string" ? datos.password : "";
  const confirmacion =
    datos.confirmacion === undefined
      ? password
      : typeof datos.confirmacion === "string"
        ? datos.confirmacion
        : "";

  if (password.length < 8) {
    throw new ErrorRegistro(
      "La contraseña debe tener al menos 8 caracteres.",
      "VALIDACION",
      400,
      "password",
    );
  }
  if (password.length > 128) {
    throw new ErrorRegistro(
      "La contraseña no puede superar los 128 caracteres.",
      "VALIDACION",
      400,
      "password",
    );
  }
  if (password !== confirmacion) {
    throw new ErrorRegistro(
      "Las contraseñas ingresadas no coinciden.",
      "VALIDACION",
      400,
      "confirmacion",
    );
  }

  if (datos.aceptaPrivacidad !== true) {
    throw new ErrorRegistro(
      "Debes aceptar el tratamiento de datos personales según la Ley 29733 para crear tu cuenta.",
      "VALIDACION",
      400,
      "aceptaPrivacidad",
    );
  }

  return {
    nombres,
    apellidos,
    email,
    telefono,
    password,
    aceptaPrivacidad: true,
  };
}

function esTipoDocumento(valor: string): valor is TipoDocumentoCliente {
  return OPCIONES_TIPO_DOCUMENTO.some((opcion) => opcion.valor === valor);
}

function esOrigenFondos(valor: string): valor is OrigenFondos {
  return OPCIONES_ORIGEN_FONDOS.some((opcion) => opcion.valor === valor);
}

function esTipoCuenta(valor: string): valor is TipoCuentaBancaria {
  return OPCIONES_TIPO_CUENTA.some((opcion) => opcion.valor === valor);
}

function esMonedaCuenta(valor: string): valor is MonedaCuenta {
  return OPCIONES_MONEDA_CUENTA.some((opcion) => opcion.valor === valor);
}

export function validarFichaClienteEntrada(entrada: unknown): DatosFichaValidados {
  const datos = leerObjeto(entrada);
  const tipoDocumento = textoLimpio(datos.tipoDocumento).toUpperCase();

  if (!esTipoDocumento(tipoDocumento)) {
    throw new ErrorRegistro(
      "Selecciona un tipo de documento válido.",
      "VALIDACION",
      400,
      "tipoDocumento",
    );
  }

  const numeroDocumento = textoLimpio(datos.numeroDocumento).replace(/[\s-]/g, "");
  if (tipoDocumento === "DNI" && !REGEX_DNI.test(numeroDocumento)) {
    throw new ErrorRegistro(
      "Ingresa un número de DNI de 8 dígitos.",
      "VALIDACION",
      400,
      "numeroDocumento",
    );
  }
  if (tipoDocumento === "CE" && !REGEX_CE.test(numeroDocumento)) {
    throw new ErrorRegistro(
      "Ingresa un número de carné de extranjería de 8 a 12 caracteres alfanuméricos.",
      "VALIDACION",
      400,
      "numeroDocumento",
    );
  }
  if (tipoDocumento === "RUC" && !REGEX_RUC.test(numeroDocumento)) {
    throw new ErrorRegistro(
      "Ingresa un número de RUC válido de 11 dígitos (iniciado en 10 o 20).",
      "VALIDACION",
      400,
      "numeroDocumento",
    );
  }

  const nombres = textoLimpio(datos.nombres);
  const apellidos = textoLimpio(datos.apellidos);
  const razonSocial = textoOpcional(datos.razonSocial, 180);

  if (nombres.length < 2 || nombres.length > 100) {
    throw new ErrorRegistro(
      tipoDocumento === "RUC"
        ? "Ingresa los nombres del representante legal."
        : "Ingresa tus nombres completos.",
      "VALIDACION",
      400,
      "nombres",
    );
  }
  if (apellidos.length < 2 || apellidos.length > 120) {
    throw new ErrorRegistro(
      tipoDocumento === "RUC"
        ? "Ingresa los apellidos del representante legal."
        : "Ingresa tus apellidos completos.",
      "VALIDACION",
      400,
      "apellidos",
    );
  }
  if (tipoDocumento === "RUC" && (!razonSocial || razonSocial.length < 3)) {
    throw new ErrorRegistro(
      "Ingresa la razón social asociada al RUC.",
      "VALIDACION",
      400,
      "razonSocial",
    );
  }

  const telefono = normalizarTelefonoPeru(datos.telefono);
  const direccionCompleta = textoLimpio(datos.direccionCompleta);
  if (direccionCompleta.length < 6 || direccionCompleta.length > 220) {
    throw new ErrorRegistro(
      "Ingresa tu dirección completa de domicilio.",
      "VALIDACION",
      400,
      "direccionCompleta",
    );
  }

  const distrito = textoOpcional(datos.distrito, 80);
  const ciudad = textoOpcional(datos.ciudad, 80);

  const ocupacion = textoLimpio(datos.ocupacion);
  if (ocupacion.length < 2 || ocupacion.length > 120) {
    throw new ErrorRegistro(
      "Ingresa tu ocupación o actividad económica principal.",
      "VALIDACION",
      400,
      "ocupacion",
    );
  }

  const origenFondos = textoLimpio(datos.origenFondos).toUpperCase();
  if (!esOrigenFondos(origenFondos)) {
    throw new ErrorRegistro(
      "Selecciona el origen principal de los fondos.",
      "VALIDACION",
      400,
      "origenFondos",
    );
  }

  const origenFondosDetalle = textoOpcional(datos.origenFondosDetalle, 240);
  if (origenFondos === "OTRO" && !origenFondosDetalle) {
    throw new ErrorRegistro(
      "Describe brevemente el origen de los fondos.",
      "VALIDACION",
      400,
      "origenFondosDetalle",
    );
  }

  const esPep = datos.esPep === true;
  const pepDetalle = esPep ? textoOpcional(datos.pepDetalle, 240) : null;
  if (esPep && !pepDetalle) {
    throw new ErrorRegistro(
      "Indica el cargo o vínculo PEP correspondiente.",
      "VALIDACION",
      400,
      "pepDetalle",
    );
  }

  return {
    tipoDocumento,
    numeroDocumento: tipoDocumento === "CE" ? numeroDocumento.toUpperCase() : numeroDocumento,
    nombres,
    apellidos,
    razonSocial: tipoDocumento === "RUC" ? razonSocial : null,
    telefono,
    direccionCompleta,
    distrito,
    ciudad,
    ocupacion,
    origenFondos,
    origenFondosDetalle,
    esPep,
    pepDetalle,
  };
}

export function validarCuentaPagosEntrada(
  entrada: unknown,
  titularEsperado: string | null,
): DatosCuentaPagosValidados {
  if (!titularEsperado) {
    throw new ErrorRegistro(
      "Completa y guarda primero tu ficha de registro de cliente para validar que la cuenta esté a tu nombre.",
      "FICHA_INCOMPLETA",
      400,
    );
  }

  const datos = leerObjeto(entrada);
  const bancoPago = textoLimpio(datos.bancoPago);
  if (!BANCOS_PERU.includes(bancoPago)) {
    throw new ErrorRegistro(
      "Selecciona un banco válido de la lista.",
      "VALIDACION",
      400,
      "bancoPago",
    );
  }

  const tipoCuentaPago = textoLimpio(datos.tipoCuentaPago).toUpperCase();
  if (!esTipoCuenta(tipoCuentaPago)) {
    throw new ErrorRegistro(
      "Selecciona si la cuenta es de ahorros o corriente.",
      "VALIDACION",
      400,
      "tipoCuentaPago",
    );
  }

  const monedaCuentaPago = textoLimpio(datos.monedaCuentaPago).toUpperCase();
  if (!esMonedaCuenta(monedaCuentaPago)) {
    throw new ErrorRegistro(
      "Selecciona la moneda de la cuenta (PEN o USD).",
      "VALIDACION",
      400,
      "monedaCuentaPago",
    );
  }

  const numeroCuentaPago = textoLimpio(datos.numeroCuentaPago);
  const digitosCuenta = numeroCuentaPago.replace(/\D/g, "");
  if (
    !/^[0-9\s-]+$/.test(numeroCuentaPago) ||
    digitosCuenta.length < 10 ||
    digitosCuenta.length > 20
  ) {
    throw new ErrorRegistro(
      "Ingresa un número de cuenta válido (entre 10 y 20 dígitos).",
      "VALIDACION",
      400,
      "numeroCuentaPago",
    );
  }

  const cciCrudo = textoLimpio(datos.cciPago);
  let cciPago: string | null = null;
  if (cciCrudo) {
    const digitosCci = cciCrudo.replace(/\D/g, "");
    if (!/^[0-9\s-]+$/.test(cciCrudo) || digitosCci.length !== 20) {
      throw new ErrorRegistro(
        "El código de cuenta interbancario (CCI) debe tener 20 dígitos.",
        "VALIDACION",
        400,
        "cciPago",
      );
    }
    cciPago = cciCrudo;
  }

  const titularCuentaPago = textoLimpio(datos.titularCuentaPago);
  if (!titularCuentaPago) {
    throw new ErrorRegistro(
      "Ingresa el nombre completo del titular de la cuenta.",
      "VALIDACION",
      400,
      "titularCuentaPago",
    );
  }

  if (!coincideTitularCuenta(titularEsperado, titularCuentaPago)) {
    throw new ErrorRegistro(
      `La cuenta debe estar a nombre del titular registrado en la ficha (${titularEsperado}).`,
      "TITULAR_NO_COINCIDE",
      400,
      "titularCuentaPago",
    );
  }

  if (datos.titularidadConfirmada !== true) {
    throw new ErrorRegistro(
      "Confirma que la cuenta bancaria pertenece al titular registrado.",
      "VALIDACION",
      400,
      "titularidadConfirmada",
    );
  }

  return {
    bancoPago,
    tipoCuentaPago,
    monedaCuentaPago,
    numeroCuentaPago,
    cciPago,
    titularCuentaPago: titularEsperado,
    titularidadConfirmada: true,
  };
}
