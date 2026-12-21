export {
  type AccionAcceso,
  type AsignacionFondoAcceso,
  type UsuarioAcceso,
  puede,
} from "./permisos";
export {
  ETIQUETA_ROL,
  ROLES_INTERNOS,
  ROLES_USUARIO,
  type PortalId,
  type RolUsuario,
  esRolUsuario,
  portalPrincipalPorRol,
  puedeAccederPortal,
  requiereSegundoFactor,
  segundoFactorObligatorio,
  resolverPortalDeRuta,
  rolesPermitidosParaPortal,
  validarDestinoInterno,
} from "./roles";
