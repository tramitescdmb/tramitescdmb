import { getConfiguracionSitio } from "@/lib/config-sitio";
import { verificarSesion } from "@/lib/permisos";

export const MENSAJE_PQRSD_CERRADO = "La radicación de PQRSD por este sitio no está disponible en este momento.";

/** ¿Se ofrece el formulario público de PQRSD? Casilla «PQRSD — Formulario público» de /admin/modulos. */
export async function pqrsdPublicoVisible(): Promise<boolean> {
  return (await getConfiguracionSitio()).pqrsdSitioPublico !== false;
}

/**
 * Con la casilla apagada solo el administrador entra al formulario, en vista previa. La consulta de
 * estado (/pqrsd/consultar) no pasa por aquí: los correos de las PQRSD ya radicadas enlazan a ella.
 */
export async function accesoRadicarPqrsd(): Promise<{ abierto: boolean; vistaPrevia: boolean }> {
  if (await pqrsdPublicoVisible()) return { abierto: true, vistaPrevia: false };
  const sesion = await verificarSesion();
  return { abierto: false, vistaPrevia: sesion?.rol === "ADMIN" };
}
