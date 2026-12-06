// GECON · Cuenta de dominio del contratista: el SIC pide a la Mesa de Ayuda que la cree, para que el contratista
// cargue y firme su propuesta. Primero por la API de GLPI; si GLPI no está configurado o no responde, por correo a
// la Mesa de Ayuda (aviso «Cuenta de dominio» de la matriz de Administración → Correo y MESA_AYUDA_CORREO en la VM).
//
// Se pide sola al aceptar una solicitud de prestación de servicios y se puede pedir desde el expediente. Solo aplica
// a personas naturales sin cuenta en el SIC, y una vez pedida no se repite. Queda en el historial del expediente.

import { db } from "@/lib/db";
import { claveMatriz, correoValido, enviarAvisos, escaparHtml, parametros, urlBasePlataforma, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { resumirObjeto, rutaExpedienteContractual } from "@/lib/gecon-solicitudes-avisos";
import { configGlpi, crearCasoGlpi, ErrorGlpi, type ConfigGlpi } from "@/lib/glpi";
import { esSuPropioContrato, puedeEditarDatosContrato, type PermisosUsuario } from "@/lib/permisos";
import { esServidorDesignado } from "@/lib/gecon-solicitud";

/** Comienzo del título del caso: la regla de negocio de GLPI lo asigna a «1. SOPORTE TI» por este texto. */
export const PREFIJO_CASO_CUENTA = "[SIC] Cuenta de dominio";
export const EVENTO_CUENTA_PEDIDA = "CUENTA_DOMINIO_SOLICITADA";
export const EVENTO_CUENTA_NO_PEDIDA = "CUENTA_DOMINIO_NO_SOLICITADA";

export type DatosCuentaDominio = {
  nombre: string;
  documento: string;
  expediente: string;
  codigoProceso: string | null;
  objeto: string;
  dependencia: string | null;
  profesional: string | null;
  enlace: string | null;
};

export function tituloCasoCuenta(d: Pick<DatosCuentaDominio, "nombre" | "documento">): string {
  return `${PREFIJO_CASO_CUENTA} para contratista: ${d.nombre} (${d.documento})`;
}

export function contenidoCasoCuenta(d: DatosCuentaDominio): string {
  const p = (t: string) => `<p>${t}</p>`;
  const e = escaparHtml;
  return [
    p(`El SIC solicita crear la cuenta de dominio de <strong>${e(d.nombre)}</strong>, documento <strong>${e(d.documento)}</strong>, para que cargue y firme su propuesta en la plataforma.`),
    p(`Expediente: <strong>${e(d.expediente)}</strong>${d.codigoProceso ? ` · Proceso: <strong>${e(d.codigoProceso)}</strong>` : ""}.`),
    d.objeto.trim() ? p(`Objeto: ${e(resumirObjeto(d.objeto))}`) : "",
    d.dependencia ? p(`Dependencia solicitante: ${e(d.dependencia)}.`) : "",
    d.profesional ? p(`Profesional líder (Oficina de Contratación): ${e(d.profesional)}.`) : "",
    p(`Al crear la cuenta, registre el documento sin puntos (<strong>${e(d.documento)}</strong>) en el campo «ID de empleado» (employeeID) del directorio activo: con él, el SIC vincula la cuenta con el contratista.`),
    d.enlace ? p(`Expediente en el SIC: <a href="${e(d.enlace)}">${e(d.enlace)}</a>`) : "",
  ].join("");
}

export function mensajeCuentaDominio(d: DatosCuentaDominio, ruta: string): Mensaje {
  return componerMensaje(
    "CUENTA_DOMINIO_SOLICITADA",
    {
      NOMBRE: d.nombre,
      DOCUMENTO: d.documento,
      EXPEDIENTE: d.expediente,
      CODIGO_PROCESO: d.codigoProceso ?? "",
      OBJETO: d.objeto.trim() ? resumirObjeto(d.objeto) : "",
      DEPENDENCIA: d.dependencia ?? "",
      PROFESIONAL: d.profesional ?? "",
    },
    ruta
  );
}

export function correoMesaAyuda(env: Record<string, string | undefined> = process.env): string | null {
  const c = env.MESA_AYUDA_CORREO?.trim().toLowerCase();
  return correoValido(c) ? c : null;
}

/** Pide la cuenta quien gestiona el expediente (profesional líder, Jefe de la Oficina de Contratación) o el Servidor designado. */
export function puedePedirCuentaDominio(p: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): boolean {
  if (esSuPropioContrato(p, expediente)) return false;
  return puedeEditarDatosContrato(p, expediente) || esServidorDesignado(p);
}

export type EstadoCuentaDominio =
  | { aplica: false; motivo: string }
  | { aplica: true; pedida: { detalle: string; fecha: Date } | null; ultimoFallo: { detalle: string; fecha: Date } | null };

type ContratistaParaCuenta = { identificacion: string; tipoPersona: string; usuarioId: string | null } | null;

/** Por qué no hace falta pedir la cuenta, o null si hace falta. */
async function motivoSinCuenta(contratista: ContratistaParaCuenta): Promise<string | null> {
  if (!contratista) return "El expediente no tiene contratista.";
  if (contratista.tipoPersona !== "NATURAL") return "La cuenta de dominio se pide solo para personas naturales.";
  if (contratista.usuarioId) return "El contratista ya tiene cuenta en el SIC.";
  const usuario = await db.usuario.findFirst({ where: { cedulaONit: contratista.identificacion, activo: true }, select: { id: true } });
  return usuario ? "El contratista ya tiene cuenta en el SIC." : null;
}

export async function estadoCuentaDominio(expedienteId: string): Promise<EstadoCuentaDominio> {
  const exp = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      cerrado: true,
      contratista: { select: { identificacion: true, tipoPersona: true, usuarioId: true } },
      eventos: {
        where: { tipo: { in: [EVENTO_CUENTA_PEDIDA, EVENTO_CUENTA_NO_PEDIDA] } },
        orderBy: { createdAt: "desc" },
        select: { tipo: true, detalle: true, createdAt: true },
      },
    },
  });
  if (!exp) return { aplica: false, motivo: "El expediente no existe." };
  const pedida = exp.eventos.find((e) => e.tipo === EVENTO_CUENTA_PEDIDA);
  const motivo = exp.cerrado ? "El expediente está cerrado." : await motivoSinCuenta(exp.contratista);
  if (motivo && !pedida) return { aplica: false, motivo };
  const fallo = exp.eventos.find((e) => e.tipo === EVENTO_CUENTA_NO_PEDIDA);
  return {
    aplica: true,
    pedida: pedida ? { detalle: pedida.detalle ?? "", fecha: pedida.createdAt } : null,
    ultimoFallo: !pedida && fallo ? { detalle: fallo.detalle ?? "", fecha: fallo.createdAt } : null,
  };
}

export type ResultadoCuentaDominio =
  | { estado: "PEDIDA_GLPI"; caso: number; mensaje: string }
  | { estado: "PEDIDA_CORREO"; correo: string; mensaje: string }
  | { estado: "YA_PEDIDA" | "NO_APLICA" | "FALLIDA"; mensaje: string };

// Un pedido a la vez por expediente (la plataforma corre en un solo proceso en la VM).
const enCurso = new Set<string>();

type Dependencias = { glpi: ConfigGlpi | null; correo: string | null; crearCaso: typeof crearCasoGlpi };

/**
 * Pide la cuenta de dominio del contratista del expediente a la Mesa de Ayuda y lo deja en el historial.
 * `usuarioId` null = la pidió el SIC al aceptar la solicitud.
 */
export async function pedirCuentaDominio(
  expedienteId: string,
  usuarioId: string | null,
  dep: Dependencias = { glpi: configGlpi(), correo: correoMesaAyuda(), crearCaso: crearCasoGlpi }
): Promise<ResultadoCuentaDominio> {
  if (enCurso.has(expedienteId)) return { estado: "YA_PEDIDA", mensaje: "La cuenta de dominio se está pidiendo en este momento." };
  enCurso.add(expedienteId);
  try {
    return await pedir(expedienteId, usuarioId, dep);
  } finally {
    enCurso.delete(expedienteId);
  }
}

async function pedir(expedienteId: string, usuarioId: string | null, dep: Dependencias): Promise<ResultadoCuentaDominio> {
  const exp = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      numero: true,
      codigoProceso: true,
      objeto: true,
      cerrado: true,
      eliminado: true,
      esSolicitud: true,
      dependenciaSolicitante: { select: { nombre: true } },
      contratista: { select: { nombreORazonSocial: true, identificacion: true, tipoPersona: true, usuarioId: true } },
      asignados: { orderBy: { asignadoEn: "asc" }, select: { usuario: { select: { nombre: true } } } },
      eventos: { where: { tipo: EVENTO_CUENTA_PEDIDA }, take: 1, select: { detalle: true } },
    },
  });
  if (!exp || exp.eliminado || exp.esSolicitud) return { estado: "NO_APLICA", mensaje: "El expediente no existe." };
  if (exp.eventos.length > 0) return { estado: "YA_PEDIDA", mensaje: exp.eventos[0].detalle ?? "La cuenta de dominio ya se pidió." };
  if (exp.cerrado) return { estado: "NO_APLICA", mensaje: "El expediente está cerrado." };
  const motivo = await motivoSinCuenta(exp.contratista);
  if (motivo || !exp.contratista) return { estado: "NO_APLICA", mensaje: motivo ?? "El expediente no tiene contratista." };

  const base = urlBasePlataforma((await parametros()).urlPlataforma);
  const ruta = rutaExpedienteContractual(expedienteId);
  const datos: DatosCuentaDominio = {
    nombre: exp.contratista.nombreORazonSocial,
    documento: exp.contratista.identificacion,
    expediente: exp.numero,
    codigoProceso: exp.codigoProceso,
    objeto: exp.objeto ?? "",
    dependencia: exp.dependenciaSolicitante?.nombre ?? null,
    profesional: exp.asignados.map((a) => a.usuario.nombre).join(", ") || null,
    enlace: base ? `${base}${ruta}` : null,
  };
  const quien = `${datos.nombre} (${datos.documento})`;
  const fallos: string[] = [];

  if (dep.glpi) {
    try {
      const { id } = await dep.crearCaso({ titulo: tituloCasoCuenta(datos), contenido: contenidoCasoCuenta(datos) }, dep.glpi);
      const mensaje = `Caso n.º ${id} abierto en la Mesa de Ayuda (GLPI) para la cuenta de dominio de ${quien}.`;
      await registrar(expedienteId, EVENTO_CUENTA_PEDIDA, mensaje, usuarioId);
      return { estado: "PEDIDA_GLPI", caso: id, mensaje };
    } catch (e) {
      fallos.push(e instanceof ErrorGlpi ? e.message : "GLPI respondió con un error inesperado.");
      if (!(e instanceof ErrorGlpi)) console.error("Caso de cuenta de dominio en GLPI falló:", e);
    }
  } else {
    fallos.push("GLPI no está configurado en la plataforma.");
  }

  if (dep.correo) {
    const { activos } = await parametros();
    if (!activos.has(claveMatriz("GECON", "CUENTA_DOMINIO_SOLICITADA"))) {
      fallos.push("El aviso «Cuenta de dominio para un contratista» está apagado en Administración → Correo.");
    } else {
      const enviados = await enviarAvisos([
        {
          ...mensajeCuentaDominio(datos, ruta),
          evento: "CUENTA_DOMINIO_SOLICITADA",
          modulo: "GECON",
          clave: `cuenta-dominio:${expedienteId}:${Date.now()}`,
          correos: [dep.correo],
        },
      ]);
      if (enviados > 0) {
        const mensaje = `Cuenta de dominio de ${quien} pedida por correo a la Mesa de Ayuda (${dep.correo}). ${fallos.join(" ")}`.trim();
        await registrar(expedienteId, EVENTO_CUENTA_PEDIDA, mensaje, usuarioId);
        return { estado: "PEDIDA_CORREO", correo: dep.correo, mensaje };
      }
      fallos.push(`El correo a ${dep.correo} no salió (ver Administración → Correo).`);
    }
  } else {
    fallos.push("No hay correo de la Mesa de Ayuda configurado.");
  }

  const mensaje = `No se pudo pedir la cuenta de dominio de ${quien}. ${fallos.join(" ")}`;
  await registrar(expedienteId, EVENTO_CUENTA_NO_PEDIDA, mensaje, usuarioId);
  return { estado: "FALLIDA", mensaje };
}

async function registrar(expedienteId: string, tipo: string, detalle: string, usuarioId: string | null) {
  await db.eventoContratacion.create({ data: { expedienteId, tipo, detalle: detalle.slice(0, 2000), usuarioId } });
}
