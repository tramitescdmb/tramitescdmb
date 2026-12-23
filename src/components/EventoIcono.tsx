import { FilePlus, RefreshCw, ArrowRight, Paperclip, Trash2, MessageSquare, Users, MapPin, Circle, FilePen, FileSignature, CheckCircle2, FileX2, Send, ThumbsUp, FolderTree, ShieldCheck, Archive, LockOpen, CalendarClock, Unlink, Undo2, FileCheck2, type LucideIcon } from "lucide-react";

const EVENTOS: Record<string, { icono: LucideIcon; etiqueta: string; clase: string }> = {
  CREACION: { icono: FilePlus, etiqueta: "Creación del expediente", clase: "bg-cdmb-100 text-cdmb-700" },
  CAMBIO_ESTADO: { icono: RefreshCw, etiqueta: "Cambio de estado", clase: "bg-amber-100 text-amber-700" },
  AVANCE_PASO: { icono: ArrowRight, etiqueta: "Avance de paso", clase: "bg-sky-100 text-sky-700" },
  DOCUMENTO_SUBIDO: { icono: Paperclip, etiqueta: "Documento adjuntado", clase: "bg-violet-100 text-violet-700" },
  DOCUMENTO_EDITADO: { icono: FilePen, etiqueta: "Documento editado", clase: "bg-stone-200 text-stone-600" },
  DOCUMENTO_ELIMINADO: { icono: Trash2, etiqueta: "Documento eliminado", clase: "bg-red-100 text-red-700" },
  DOCUMENTO_FIRMADO: { icono: FileSignature, etiqueta: "Documento firmado", clase: "bg-emerald-100 text-emerald-700" },
  DOCUMENTO_VALIDADO: { icono: CheckCircle2, etiqueta: "Documento validado", clase: "bg-emerald-100 text-emerald-700" },
  DOCUMENTO_VALIDACION_QUITADA: { icono: Undo2, etiqueta: "Validación quitada", clase: "bg-amber-100 text-amber-800" },
  DOCUMENTO_REGISTRO_DATOS: { icono: FilePen, etiqueta: "Datos de registro de la hoja de vida", clase: "bg-cdmb-50 text-cdmb-700" },
  DOCUMENTO_RECHAZADO: { icono: FileX2, etiqueta: "Documento rechazado", clase: "bg-red-100 text-red-700" },
  FIRMA_SOLICITADA: { icono: Send, etiqueta: "Firma o visto bueno solicitado", clase: "bg-cdmb-100 text-cdmb-700" },
  VISTO_BUENO_DADO: { icono: ThumbsUp, etiqueta: "Visto bueno dado", clase: "bg-emerald-100 text-emerald-700" },
  COMENTARIO: { icono: MessageSquare, etiqueta: "Nota interna", clase: "bg-stone-200 text-stone-600" },
  ASIGNACION_CAMBIADA: { icono: Users, etiqueta: "Asignación cambiada", clase: "bg-teal-100 text-teal-700" },
  VISITA_REGISTRADA: { icono: MapPin, etiqueta: "Visita técnica registrada", clase: "bg-emerald-100 text-emerald-700" },
  TRD_RECLASIFICADA: { icono: FolderTree, etiqueta: "Clasificación TRD", clase: "bg-cdmb-100 text-cdmb-700" },
  NIVEL_ACCESO_CAMBIADO: { icono: ShieldCheck, etiqueta: "Nivel de acceso", clase: "bg-amber-100 text-amber-700" },
  EXPEDIENTE_ARCHIVADO: { icono: Archive, etiqueta: "Expediente cerrado y archivado", clase: "bg-stone-200 text-stone-700" },
  EXPEDIENTE_REABIERTO: { icono: LockOpen, etiqueta: "Expediente reabierto", clase: "bg-amber-100 text-amber-700" },
  MODIFICACION_CONTRATO: { icono: CalendarClock, etiqueta: "Modificación del contrato", clase: "bg-orange-100 text-orange-700" },
  SECOP_SINCRONIZADO: { icono: RefreshCw, etiqueta: "Sincronizado con SECOP II", clase: "bg-cdmb-100 text-cdmb-700" },
  SECOP_DESVINCULADO: { icono: Unlink, etiqueta: "Desvinculado de SECOP II", clase: "bg-amber-100 text-amber-700" },
  ETAPA_SIN_ENLACE_SECOP: { icono: Unlink, etiqueta: "Precontractual cerrada sin el enlace con SECOP II", clase: "bg-amber-100 text-amber-700" },
  VISITA_PROGRAMADA: { icono: CalendarClock, etiqueta: "Visita técnica programada", clase: "bg-sky-100 text-sky-700" },
  CORRECCION_SOLICITADA: { icono: Undo2, etiqueta: "Devuelta al solicitante para corrección", clase: "bg-amber-100 text-amber-700" },
  CORRECCION_RECIBIDA: { icono: FileCheck2, etiqueta: "Corrección recibida del solicitante", clase: "bg-emerald-100 text-emerald-700" },
  INVITACION_AVISADA: { icono: Send, etiqueta: "Invitación avisada al oferente", clase: "bg-cdmb-100 text-cdmb-700" },
  CUENTA_DOMINIO_SOLICITADA: { icono: Send, etiqueta: "Cuenta de dominio pedida a la Mesa de Ayuda", clase: "bg-cdmb-100 text-cdmb-700" },
  CUENTA_DOMINIO_NO_SOLICITADA: { icono: FileX2, etiqueta: "No se pudo pedir la cuenta de dominio", clase: "bg-amber-100 text-amber-700" },
  PROPUESTA_CARGADA: { icono: FileSignature, etiqueta: "Propuesta cargada por el oferente", clase: "bg-violet-100 text-violet-700" },
  PROPUESTA_ENVIADA: { icono: FileCheck2, etiqueta: "Propuesta enviada por el oferente (con constancia)", clase: "bg-emerald-100 text-emerald-700" },
  OBSERVACION_OFERENTE: { icono: MessageSquare, etiqueta: "Observación del oferente sobre un documento", clase: "bg-amber-100 text-amber-700" },
};
const EVENTO_DEFECTO = { icono: Circle, clase: "bg-stone-200 text-stone-600" };

export function infoEvento(tipo: string) {
  return EVENTOS[tipo] ?? { ...EVENTO_DEFECTO, etiqueta: tipo };
}
