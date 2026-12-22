"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud } from "lucide-react";
import { comprimirParaContratacion } from "@/lib/compresion-cliente";
import { subirArchivoContrato, sha256Hex } from "@/lib/uploads-client";
import { ACCEPT_DOCUMENTOS, TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";

type EtapaContratacion = "PRECONTRACTUAL" | "CONTRACTUAL" | "POSTCONTRACTUAL";

export function SubirDocumentoRequisitoForm({
  expedienteId,
  etapa,
  requisitoId,
  requisitoNombre,
  periodoMes,
  periodoEventualId,
  sinFirma = false,
  requiereFirmaInicial = false,
}: {
  expedienteId: string;
  etapa: EtapaContratacion;
  requisitoId: string;
  requisitoNombre: string;
  periodoMes?: string;
  periodoEventualId?: string;
  /** Ya viene firmado, es externo o no lleva firma: solo se valida, sin la casilla «Requiere firma». */
  sinFirma?: boolean;
  /** Se firma en GECON: la casilla «Requiere firma» viene marcada. */
  requiereFirmaInicial?: boolean;
}) {
  const router = useRouter();
  const [requiereFirma, setRequiereFirma] = useState(requiereFirmaInicial && !sinFirma);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subir(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setSubiendo(true);
    setError(null);
    try {
      const comprimido = await comprimirParaContratacion(file);
      if (comprimido.size > TAMANO_MAXIMO_CONTRATACION_BYTES) {
        throw new Error(mensajeArchivoDemasiadoGrandeContratacion(file.name));
      }
      const subido = await subirArchivoContrato(expedienteId, comprimido);
      const hashSha256 = await sha256Hex(comprimido);
      const res = await fetch(`/api/contratacion/expedientes/${expedienteId}/documentos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          etapa,
          requisitoId,
          nombre: requisitoNombre,
          storagePath: subido.path,
          mimeType: subido.mimeType,
          tamanoBytes: subido.tamanoBytes,
          hashSha256,
          requiereFirma,
          periodoMes,
          periodoEventualId,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "No se pudo registrar el documento.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocurrió un error inesperado.");
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {!sinFirma && (
        <div className="flex items-center gap-2 text-[10px] text-stone-500">
          <label className="flex items-center gap-1" title="El Jefe de Contratación o el Supervisor asignado podrá revisarlo y estamparle la firma electrónica">
            <input type="checkbox" checked={requiereFirma} onChange={(e) => setRequiereFirma(e.target.checked)} />
            Requiere firma
          </label>
        </div>
      )}
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-cdmb-200 bg-cdmb-50 px-2.5 py-1 text-xs font-medium text-cdmb-700 hover:bg-cdmb-100">
        <UploadCloud className="h-3.5 w-3.5" aria-hidden />
        {subiendo ? "Subiendo…" : "Subir"}
        <input
          type="file"
          className="hidden"
          accept={ACCEPT_DOCUMENTOS}
          disabled={subiendo}
          onChange={(e) => {
            void subir(e.target.files);
            // Para poder elegir otra vez el mismo archivo después de un error.
            e.target.value = "";
          }}
        />
      </label>
      {error && <span className="max-w-[220px] text-right text-[11px] text-red-700">{error}</span>}
    </div>
  );
}
