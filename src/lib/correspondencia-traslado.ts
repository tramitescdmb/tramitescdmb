/**
 * Traslado de una comunicación recibida del SGDEA a Trámites 2.0: la recibida se radica como
 * expediente de un trámite ambiental con sus datos (remitente, contacto, municipio, documentos) y
 * queda en estado TRASLADADA_TRAMITE, enlazada al expediente (Comunicacion.expedienteId). Desde
 * ese momento la gestión y los términos son los del trámite: la recibida sale de reparto, de los
 * términos de ley, de las alertas y de los indicadores de correspondencia.
 *
 * La radicación del expediente la hace radicarExpediente (src/lib/radicar-expediente.ts), igual que
 * la conversión de una solicitud de VITAL.
 */
import { municipioCdmbDe, partirNombreCompleto, type PrellenadoVital } from "@/lib/vital-conversion";
import { puedeAdministrarArchivo, puedeDistribuir, type PermisosUsuario } from "@/lib/permisos";

/** Estados en los que la recibida ya terminó su ciclo y no se puede trasladar. */
export const ESTADOS_SIN_TRASLADO = ["RESPONDIDA", "ARCHIVADA", "ANULADA", "TRASLADADA_TRAMITE"] as const;

/** Prefijo del texto de los documentos copiados al expediente, para reconocer su origen. */
export const DESCRIPCION_DOCUMENTO_TRASLADADO = "Documento de la comunicación radicada";

export type ComunicacionTrasladable = {
  tipo: string;
  estado: string;
  expedienteId: string | null;
  despachadaEn?: Date | null;
};

/** Por qué una comunicación no se puede trasladar a trámite; null si se puede. */
export function motivoNoTrasladable(c: ComunicacionTrasladable): string | null {
  if (c.tipo !== "RECIBIDA") return "Solo una comunicación recibida se puede trasladar a un trámite ambiental.";
  if (c.estado === "TRASLADADA_TRAMITE") return "Esta comunicación ya se trasladó a un trámite ambiental.";
  if ((ESTADOS_SIN_TRASLADO as readonly string[]).includes(c.estado)) return "El ciclo de esta comunicación ya está cerrado: no se puede trasladar a un trámite.";
  if (c.expedienteId) return "La comunicación ya está archivada en un expediente de trámite.";
  return null;
}

/**
 * Quién traslada (decisión del usuario): solo el administrador y quien gestiona la correspondencia o el
 * archivo (ventanilla/reparto o administración del archivo). Puede radicar cualquier trámite con el traslado.
 */
export function puedeTrasladarATramite(permisos: PermisosUsuario): boolean {
  return permisos.esAdmin || puedeDistribuir(permisos) || puedeAdministrarArchivo(permisos);
}

export type DatosComunicacionPrellenado = {
  terceroTipo: string | null;
  terceroIdentificacion: string | null;
  terceroNombre: string | null;
  terceroEmail: string | null;
  terceroTelefono: string | null;
  terceroDireccion: string | null;
  terceroMunicipio: string | null;
  tercero?: {
    tipo: string;
    nombres: string | null;
    apellidos: string | null;
    razonSocial: string | null;
    email: string | null;
    celular: string | null;
    telefono: string | null;
    direccion: string | null;
    ciudad: string | null;
  } | null;
};

const limpio = (v: string | null | undefined) => (v ?? "").trim();
const esCorreo = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/**
 * Datos del formulario de radicación de Trámites a partir de la recibida: primero lo que quedó en la
 * comunicación al radicarla y, si falta, lo del tercero registrado. Lo del predio no viene en la
 * correspondencia: lo completa el funcionario.
 */
export function prellenadoDesdeComunicacion(c: DatosComunicacionPrellenado): PrellenadoVital {
  const t = c.tercero ?? null;
  const tipo: "NATURAL" | "JURIDICA" = (c.terceroTipo ?? t?.tipo) === "JURIDICA" ? "JURIDICA" : "NATURAL";
  let nombres = limpio(t?.nombres);
  let apellidos = limpio(t?.apellidos);
  if (tipo === "NATURAL" && !nombres && !apellidos) {
    const partido = partirNombreCompleto(limpio(c.terceroNombre));
    nombres = partido.nombres;
    apellidos = partido.apellidos;
  }
  const correo = limpio(c.terceroEmail) || limpio(t?.email);
  const municipio = municipioCdmbDe(limpio(c.terceroMunicipio) || limpio(t?.ciudad));
  return {
    tipo,
    identificacion: limpio(c.terceroIdentificacion),
    nombres: tipo === "NATURAL" ? nombres : "",
    apellidos: tipo === "NATURAL" ? apellidos : "",
    razonSocial: tipo === "JURIDICA" ? limpio(t?.razonSocial) || limpio(c.terceroNombre) : "",
    representanteLegal: "",
    representanteIdentificacion: "",
    email: esCorreo(correo) ? correo : "",
    telefono: limpio(c.terceroTelefono) || limpio(t?.celular) || limpio(t?.telefono),
    direccion: limpio(c.terceroDireccion) || limpio(t?.direccion),
    municipioSolicitante: municipio,
    municipio: "",
    predioDireccion: "",
    predioNombre: "",
    predioCatastral: "",
    predioMatricula: "",
    claseSolicitud: "",
    ubicacion: null,
  };
}
