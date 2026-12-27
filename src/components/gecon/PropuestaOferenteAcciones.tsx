"use client";

// GECON · Portal del oferente (E5): cargar la propuesta, aceptar sus documentos y enviar.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Send, UploadCloud } from "lucide-react";
import { comprimirParaContratacion } from "@/lib/compresion-cliente";
import { subirAUrlFirmada } from "@/lib/almacen-cliente";
import { sha256Hex } from "@/lib/uploads-client";
import { TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";

const boton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";

async function enviar(url: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((datos as { error?: string }).error || "No se pudo completar la acción.");
  return datos as Record<string, unknown>;
}

function MensajeError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{texto}</p>;
}

/** Paso 14: carga la propuesta en PDF y lleva a firmarla. */
export function CargarPropuesta({ expedienteId, hayPropuesta }: { expedienteId: string; hayPropuesta: boolean }) {
  const router = useRouter();
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function subir(files: FileList | null) {
    const original = files?.[0];
    if (!original) return;
    setError(null);
    try {
      if (!/\.pdf$/i.test(original.name)) throw new Error("La propuesta debe ser un PDF, para poder firmarla en el SIC.");
      setSubiendo(`Preparando "${original.name}"…`);
      const archivo = await comprimirParaContratacion(original);
      if (archivo.size > TAMANO_MAXIMO_CONTRATACION_BYTES) throw new Error(mensajeArchivoDemasiadoGrandeContratacion(original.name));
      setSubiendo(`Subiendo "${original.name}"…`);
      const firma = await enviar(`/api/contratacion/propuesta/${expedienteId}/upload-sign`, { fileName: original.name });
      const { error: fallo } = await subirAUrlFirmada("documentos", firma.path as string, firma.token as string, archivo);
      if (fallo) throw new Error(`Falló la subida de "${original.name}": ${fallo.message}`);
      const r = await enviar(`/api/contratacion/propuesta/${expedienteId}/documento`, {
        nombre: original.name,
        storagePath: firma.path,
        mimeType: archivo.type || "application/pdf",
        tamanoBytes: archivo.size,
        hashSha256: await sha256Hex(archivo),
      });
      if (r.solicitudFirmaId) router.push(`/contratacion/firmar/${r.solicitudFirmaId as string}`);
      else router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la propuesta.");
    } finally {
      setSubiendo(null);
    }
  }

  return (
    <div>
      <label className={`${boton} cursor-pointer border border-cdmb-200 bg-white text-cdmb-700 hover:bg-cdmb-50 ${subiendo ? "pointer-events-none opacity-60" : ""}`}>
        <UploadCloud className="h-3.5 w-3.5" aria-hidden />
        {subiendo ?? (hayPropuesta ? "Cargar nueva versión de la propuesta (PDF)" : "Cargar mi propuesta (PDF)")}
        <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={Boolean(subiendo)} onChange={(e) => subir(e.target.files)} />
      </label>
      <MensajeError texto={error} />
    </div>
  );
}

/** Paso 15: acepta un documento cargado a su nombre, con observación opcional. */
export function AceptarDocumentoOferente({
  expedienteId,
  documentoId,
  aceptado,
  observacion,
  editable,
}: {
  expedienteId: string;
  documentoId: string;
  aceptado: boolean;
  observacion: string | null;
  editable: boolean;
}) {
  const router = useRouter();
  const [nota, setNota] = useState(observacion ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!editable) {
    return observacion ? <p className="mt-1 text-xs text-stone-600">Su observación: {observacion}</p> : null;
  }

  async function aceptar() {
    setGuardando(true);
    setError(null);
    try {
      await enviar(`/api/contratacion/propuesta/${expedienteId}/aceptar`, { documentoId, observacion: nota });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo aceptar el documento.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="mt-1.5 space-y-1.5">
      <input
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        maxLength={1000}
        placeholder="Observación (opcional)"
        className="block w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
      />
      <button type="button" onClick={aceptar} disabled={guardando} className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
        {guardando ? "Guardando…" : aceptado ? "Guardar la observación" : "Acepto este documento"}
      </button>
      <MensajeError texto={error} />
    </div>
  );
}

/** Envía la propuesta firmada y la aceptación de sus documentos. */
export function EnviarPropuesta({ expedienteId, faltan }: { expedienteId: string; faltan: string[] }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviarTodo() {
    if (!window.confirm("¿Enviar su propuesta firmada y la aceptación de sus documentos a la Oficina de Contratación? Después no podrá cambiarlas, salvo que se la devuelvan.")) return;
    setEnviando(true);
    setError(null);
    try {
      await enviar(`/api/contratacion/propuesta/${expedienteId}/enviar`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la propuesta.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={enviarTodo} disabled={enviando || faltan.length > 0} className={`${boton} bg-acento-200 text-acento-950 hover:bg-acento-300`}>
        <Send className="h-3.5 w-3.5" aria-hidden />
        {enviando ? "Enviando…" : "Enviar mi propuesta y mi aceptación"}
      </button>
      <MensajeError texto={error} />
    </div>
  );
}
