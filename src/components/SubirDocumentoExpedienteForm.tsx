"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, X, Loader2 } from "lucide-react";
import { subirArchivoExpediente, sha256Hex } from "@/lib/uploads-client";
import { ACCEPT_DOCUMENTOS } from "@/lib/uploads-config";
import { filtrarLoteSGDEA, MAX_ARCHIVOS_LOTE, TAMANO_MAXIMO_SGDEA_MB } from "@/lib/uploads-sgdea";

export function SubirDocumentoExpedienteForm({
  expedienteId,
  tiposDocumentales = [],
  documentosExistentes = [],
}: {
  expedienteId: string;
  tiposDocumentales?: { id: string; nombre: string }[];
  documentosExistentes?: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [archivos, setArchivos] = useState<File[]>([]);
  const [fechaDocumento, setFechaDocumento] = useState("");
  const [tipoDocumentalId, setTipoDocumentalId] = useState("");
  const [reemplazaId, setReemplazaId] = useState("");
  const [numeroFolios, setNumeroFolios] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function agregarArchivos(lista: FileList | null) {
    if (!lista) return;
    const { validos, error: err } = filtrarLoteSGDEA(Array.from(lista), archivos.length);
    if (err) setError(err);
    if (validos.length) setArchivos((prev) => [...prev, ...validos]);
  }

  async function subir() {
    if (archivos.length === 0) return setError("Elija al menos un archivo.");
    setError(null);
    setSubiendo(true);
    try {
      const documentos = [];
      for (let i = 0; i < archivos.length; i++) {
        const file = archivos[i]!;
        setProgreso(`Subiendo "${file.name}" (${i + 1} de ${archivos.length})…`);
        const subido = await subirArchivoExpediente(expedienteId, file);
        const hashSha256 = await sha256Hex(file);
        documentos.push({ ...subido, hashSha256 });
      }
      setProgreso("Agregando al índice electrónico…");
      const resp = await fetch(`/api/correspondencia/expedientes/${expedienteId}/documentos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentos,
          fechaDocumento: fechaDocumento || undefined,
          tipoDocumentalId: tipoDocumentalId || undefined,
          reemplazaId: reemplazaId || undefined,
          numeroFolios: numeroFolios ? Number(numeroFolios) : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "No se pudieron agregar los documentos.");
      setArchivos([]);
      setFechaDocumento("");
      setTipoDocumentalId("");
      setReemplazaId("");
      setNumeroFolios("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron agregar los documentos.");
    } finally {
      setSubiendo(false);
      setProgreso(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <p className="text-xs text-stone-400">Hasta {MAX_ARCHIVOS_LOTE} archivos, cada uno de máximo {TAMANO_MAXIMO_SGDEA_MB} MB.</p>
      <label className="flex w-fit cursor-pointer items-center gap-2 rounded-md border border-dashed border-stone-200 px-3 py-2 text-sm text-stone-600 hover:bg-stone-50">
        <Upload className="h-4 w-4" aria-hidden />
        Agregar archivos
        <input type="file" multiple accept={ACCEPT_DOCUMENTOS} className="hidden" onChange={(e) => agregarArchivos(e.target.files)} />
      </label>
      {archivos.length > 0 && (
        <ul className="space-y-1.5">
          {archivos.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 rounded-md border border-stone-200 px-3 py-1.5 text-sm">
              <span className="truncate text-stone-700" title={f.name}>{f.name}</span>
              <button type="button" onClick={() => setArchivos((prev) => prev.filter((_, j) => j !== i))} className="flex-none text-stone-400 hover:text-red-600">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {archivos.length > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-stone-600">
          Fecha del documento
          <input
            type="date"
            value={fechaDocumento}
            onChange={(e) => setFechaDocumento(e.target.value)}
            className="rounded-md border border-stone-200 px-2 py-1.5 text-sm"
          />
          <span className="text-xs text-stone-400">Opcional — solo si es distinta de hoy</span>
        </label>
      )}
      {archivos.length === 1 && (
        <label className="flex w-fit items-center gap-2 text-sm text-stone-600">
          Número de folios (hojas)
          <input
            type="number"
            min={1}
            step={1}
            value={numeroFolios}
            onChange={(e) => setNumeroFolios(e.target.value)}
            placeholder="1"
            className="w-20 rounded-md border border-stone-200 px-2 py-1.5 text-sm"
          />
          <span className="text-xs text-stone-400">Opcional — para el índice foliado; si no se indica, cuenta como 1</span>
        </label>
      )}
      {archivos.length > 0 && tiposDocumentales.length > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-stone-600">
          Tipo documental
          <select
            value={tipoDocumentalId}
            onChange={(e) => setTipoDocumentalId(e.target.value)}
            className="rounded-md border border-stone-200 px-2 py-1.5 text-sm"
          >
            <option value="">— Sin especificar —</option>
            {tiposDocumentales.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
          <span className="text-xs text-stone-400">Opcional — según la TRD de este expediente, aplica a todos estos archivos</span>
        </label>
      )}
      {archivos.length === 1 && documentosExistentes.length > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-stone-600">
          ¿Es una nueva versión de un documento ya en el índice?
          <select
            value={reemplazaId}
            onChange={(e) => setReemplazaId(e.target.value)}
            className="max-w-[240px] rounded-md border border-stone-200 px-2 py-1.5 text-sm"
          >
            <option value="">— No, es un documento nuevo —</option>
            {documentosExistentes.map((d) => (
              <option key={d.id} value={d.id}>{d.nombre}</option>
            ))}
          </select>
          <span className="text-xs text-stone-400">Opcional — la versión anterior queda en el índice, solo se enlazan</span>
        </label>
      )}
      {archivos.length > 0 && (
        <button
          type="button"
          onClick={subir}
          disabled={subiendo}
          className="inline-flex items-center gap-2 rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300 disabled:opacity-60"
        >
          {subiendo && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {subiendo ? (progreso ?? "Subiendo…") : `Agregar ${archivos.length} documento(s) al expediente`}
        </button>
      )}
    </div>
  );
}
