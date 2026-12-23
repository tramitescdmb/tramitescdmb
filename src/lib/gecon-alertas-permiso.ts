import { CONSULTAS_ANTECEDENTES_ACTIVAS } from "@/lib/gecon-alertas-externas";
import { esServidorDesignado, puedeCrearSolicitudContrato, veTodasLasSolicitudes } from "@/lib/gecon-solicitud";
import { esContratistaGecon, puedeCrearExpedienteContractual, puedeVerRegistroContratistas, type PermisosUsuario } from "@/lib/permisos";

/** Quien ya trabaja con los datos del oferente o contratista: Contratación, Unidad Gestora, Servidor designado y supervisores. Nunca el contratista. */
export function puedeConsultarAlertas(p: PermisosUsuario): boolean {
  if (!CONSULTAS_ANTECEDENTES_ACTIVAS || esContratistaGecon(p)) return false;
  return puedeCrearExpedienteContractual(p) || puedeCrearSolicitudContrato(p) || esServidorDesignado(p) || veTodasLasSolicitudes(p) || puedeVerRegistroContratistas(p);
}
