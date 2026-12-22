import { db } from "@/lib/db";
import { esContratista, type ModuloFirma } from "@/lib/jerarquia-firma";
import { calcularIdentidadAlFirmar, SELECT_IDENTIDAD_AL_FIRMAR } from "@/lib/identidad-al-firmar";
import { identidadFirmante } from "@/lib/contratacion";
import { textoIdentificacionFirma } from "@/lib/identificacion-firma";
import { supervisoresDelExpediente } from "@/lib/firmantes-gecon";

export type IdentidadParaFirmar = {
  nombre: string;
  cargo: string;
  actoAdministrativo: string | null;
  identificacion: string | null;
  dependencia: string | null;
  encargo: boolean;
  faltantes: string[];
  /** Contratista sin contrato vigente en un documento de GECON: firma solo con nombre e identificación. */
  sinContrato: boolean;
};

export function esModuloFirma(v: unknown): v is ModuloFirma {
  return v === "SGDEA" || v === "TRAMITES" || v === "GECON";
}

export async function identidadParaFirmar(
  usuarioId: string,
  opciones: { modulo: ModuloFirma; solicitudId?: string | null }
): Promise<IdentidadParaFirmar | null> {
  let modulo = opciones.modulo;
  let supervisaElExpediente = false;
  let expedienteContractualId: string | null = null;
  if (opciones.solicitudId) {
    const s = await db.solicitudFirma.findUnique({
      where: { id: opciones.solicitudId },
      select: { usuarioAsignadoId: true, documentoExpedienteId: true, documentoContrato: { select: { expedienteId: true } } },
    });
    if (s && s.usuarioAsignadoId === usuarioId) {
      modulo = s.documentoContrato ? "GECON" : s.documentoExpedienteId ? "TRAMITES" : "SGDEA";
      if (s.documentoContrato) {
        expedienteContractualId = s.documentoContrato.expedienteId;
        supervisaElExpediente = (await supervisoresDelExpediente(s.documentoContrato.expedienteId)).has(usuarioId);
      }
    }
  }

  const u = await db.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      ...SELECT_IDENTIDAD_AL_FIRMAR,
      nombre: true,
      cedulaONit: true,
      tipoIdentificacionFirma: true,
    },
  });
  if (!u) return null;

  // Solo en GECON se completa la identificación con la ficha de contratista de GECON.
  const contratistaGecon =
    modulo === "GECON"
      ? await db.contratista.findUnique({ where: { usuarioId }, select: { identificacion: true, contactoEmail: true, tipoPersona: true } })
      : null;
  const identidad = identidadFirmante({ ...u, contratista: contratistaGecon });
  const identificacion = textoIdentificacionFirma(identidad.cedulaONit, identidad.tipoIdentificacion);
  const contratista = esContratista(u);
  const congelada = await calcularIdentidadAlFirmar(u, modulo, { supervisaElExpediente, expedienteContractualId });
  const sinContrato = contratista && congelada.cargoAlFirmar === "";
  const faltantes: string[] = [];
  if (!identificacion) faltantes.push("número de identificación");
  if (!contratista && !u.denominacionEmpleo) faltantes.push("denominación del empleo (cargo)");
  if (!contratista && !u.dependencia) faltantes.push("dependencia");

  return {
    nombre: u.nombre,
    cargo: congelada.cargoAlFirmar,
    actoAdministrativo: congelada.actoAdministrativoAlFirmar,
    identificacion,
    dependencia: congelada.dependenciaAlFirmar || null,
    encargo: u.denominacionEncargo,
    faltantes,
    sinContrato,
  };
}
