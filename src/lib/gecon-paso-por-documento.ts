/**
 * GECON · El paso del flujo se completa solo cuando su responsable deja listo el documento de ese paso (decisión del
 * usuario, 26-dic-2026). Por ejemplo, Presupuesto carga el CDP y «Expedir el CDP» pasa a «CDP expedido».
 *
 * - Listo quiere decir: cargado, si no lleva firmas en GECON (CDP, RP); o firmado por todos, si las lleva (certificado
 *   del PAA, estudios previos…). Lo dispara quien carga o quien pone la última firma.
 * - Solo si el paso actual es el de ese documento (gecon-avance-expediente.ts) y quien actúa es su responsable: el
 *   administrador del flujo no completa los pasos de otros por cargar un documento.
 * - Toma la salida normal, si hay una sola que no sea de rechazo y el paso siguiente no se asigna a mano. Para rechazar,
 *   devolver o elegir a alguien se sigue usando «Flujo de trabajo».
 * - Nunca impide la carga ni la firma: si no se puede, el paso queda como estaba.
 */
import { db } from "@/lib/db";
import { avanzarInstancia, esSalidaRechazo, usuarioFlujo } from "@/lib/flujos";
import { destinoDelPaso } from "@/lib/gecon-avance-expediente";
import { numeroFo80 } from "@/lib/gecon-orden-fo80";
import { obtenerPermisosUsuario } from "@/lib/permisos";
import { SELECT_REQUISITO_FO80 } from "@/lib/gecon-vista-por-tarea";

export type TransicionDelPaso = { id: string; etiqueta: string; destinoAsignaAMano: boolean };

/** La salida normal del paso: la única que no es de rechazo ni lleva a un paso que se asigna a mano. */
export function salidaNormal(transiciones: readonly TransicionDelPaso[]): TransicionDelPaso | null {
  const normales = transiciones.filter((t) => !esSalidaRechazo(t.etiqueta));
  if (normales.length !== 1) return null;
  return normales[0]!.destinoAsignaAMano ? null : normales[0]!;
}

/** El paso es el del documento con este n.º del A-BS-FO80. */
export function esPasoDelDocumento(nombrePaso: string, fo80: number | null): boolean {
  if (fo80 === null) return false;
  const destino = destinoDelPaso(nombrePaso);
  return Boolean(destino && "fo80" in destino && destino.fo80 === fo80);
}

/** El documento ya está listo: sin firmas pendientes y, si lleva firmas, con todas hechas. */
function documentoListo(doc: { requiereFirma: boolean; firmas: unknown[]; solicitudesFirma: { estado: string; rol: string }[] }): boolean {
  const pendientes = doc.solicitudesFirma.some((s) => s.estado === "PENDIENTE" && s.rol !== "LECTURA");
  if (pendientes) return false;
  return !doc.requiereFirma || doc.firmas.length > 0;
}

/**
 * Si el documento deja listo el paso actual del flujo del expediente y quien actúa es su responsable, completa el paso
 * con la salida normal. Devuelve el nombre del paso completado, o null.
 */
export async function completarPasoPorDocumento(documentoId: string, actorId: string, ip: string | null = null): Promise<string | null> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      nombre: true,
      expedienteId: true,
      requiereFirma: true,
      requisito: { select: SELECT_REQUISITO_FO80 },
      firmas: { select: { id: true } },
      solicitudesFirma: { select: { estado: true, rol: true } },
    },
  });
  if (!doc?.requisito || !documentoListo(doc)) return null;
  const fo80 = numeroFo80(doc.requisito);
  const instancia = await db.instanciaFlujo.findFirst({
    where: { expedienteContractualId: doc.expedienteId, estado: "EN_CURSO" },
    orderBy: { iniciadoEn: "desc" },
    select: {
      id: true,
      pasoActual: { select: { nombre: true, transiciones: { select: { id: true, etiqueta: true, hacia: { select: { asignacion: true, tipo: true } } } } } },
    },
  });
  const paso = instancia?.pasoActual;
  if (!instancia || !paso || !esPasoDelDocumento(paso.nombre, fo80)) return null;
  const salida = salidaNormal(
    paso.transiciones.map((t) => ({ id: t.id, etiqueta: t.etiqueta, destinoAsignaAMano: t.hacia.asignacion === "MANUAL" && t.hacia.tipo !== "FIN" }))
  );
  if (!salida) return null;
  // Solo su responsable: sin las facultades de administrador del flujo.
  const usuario = { ...(await usuarioFlujo(actorId, await obtenerPermisosUsuario(actorId), "GECON")), esAdministrador: false };
  try {
    await avanzarInstancia(instancia.id, salida.id, usuario, `Se completó solo al quedar listo «${doc.nombre}».`, ip);
    return paso.nombre;
  } catch {
    return null;
  }
}
