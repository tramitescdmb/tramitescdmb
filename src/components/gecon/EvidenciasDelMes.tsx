"use client";

// GECON · Evidencias del informe del mes por obligación (CD-CPS, 28-dic-2026). El contratista carga, en cada obligación,
// uno o varios archivos (hasta 10 MB cada uno) o la marca «sin actividad» con una nota. GECON arma el ZIP para SECOP II.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleSlash, Download, FileText, Trash2, Upload } from "lucide-react";
import { subirAUrlFirmada } from "@/lib/almacen-cliente";

const boton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";

type Obligacion = { id: string; orden: number; texto: string };
type Evidencia = { id: string; obligacionId: string; storagePath: string | null; nombre: string | null; tamano: number | null; sinActividad: boolean; nota: string | null };

const TOPE_MB = 10;

function tamano(bytes: number | null): string {
  if (!bytes) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function Obligacion({
  base,
  o,
  evidencias,
  editable,
}: {
  base: string;
  o: Obligacion;
  evidencias: Evidencia[];
  editable: boolean;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [conNota, setConNota] = useState(false);
  const archivos = evidencias.filter((e) => !e.sinActividad && e.storagePath);
  const sin = evidencias.find((e) => e.sinActividad);

  async function pedir(cuerpo: Record<string, unknown>) {
    const res = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const datos = (await res.json().catch(() => ({}))) as { error?: string; path?: string; token?: string };
    if (!res.ok) throw new Error(datos.error || "No se pudo completar la acción.");
    return datos;
  }

  async function subir(lista: FileList | null) {
    if (!lista?.length) return;
    setError(null);
    try {
      for (const archivo of Array.from(lista)) {
        if (archivo.size > TOPE_MB * 1024 * 1024) throw new Error(`«${archivo.name}» pesa más de ${TOPE_MB} MB: redúzcalo o divídalo.`);
        setOcupado(`Subiendo «${archivo.name}»…`);
        const firma = await pedir({ accion: "FIRMAR", fileName: archivo.name });
        const { error: fallo } = await subirAUrlFirmada("documentos", firma.path!, firma.token!, archivo);
        if (fallo) throw new Error(`No se pudo subir «${archivo.name}»: ${fallo.message}`);
        await pedir({ accion: "REGISTRAR", obligacionId: o.id, path: firma.path, nombre: archivo.name });
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error inesperado.");
    } finally {
      setOcupado(null);
      if (entrada.current) entrada.current.value = "";
    }
  }

  async function accion(cuerpo: Record<string, unknown>, texto: string) {
    setError(null);
    setOcupado(texto);
    try {
      await pedir(cuerpo);
      setConNota(false);
      setNota("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error inesperado.");
    } finally {
      setOcupado(null);
    }
  }

  const lista = archivos.length > 0 || sin;
  return (
    <li className="py-3">
      <p className="text-sm text-stone-800">
        <span className="font-semibold text-stone-500">{o.orden}.</span> {o.texto}
      </p>
      {!lista && <p className="mt-1 text-xs text-amber-700">Sin evidencias este mes.</p>}
      {sin && (
        <p className="mt-1 flex items-start gap-1.5 text-xs text-stone-600">
          <CircleSlash className="mt-0.5 h-3.5 w-3.5 flex-none text-stone-400" aria-hidden />
          <span>
            <strong>Sin actividad este mes:</strong> {sin.nota}
          </span>
          {editable && (
            <button type="button" disabled={Boolean(ocupado)} onClick={() => void accion({ accion: "QUITAR", evidenciaId: sin.id }, "Quitando…")} className="ml-1 text-red-600 hover:underline">
              Quitar
            </button>
          )}
        </p>
      )}
      {archivos.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-xs">
          {archivos.map((e) => (
            <li key={e.id} className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 flex-none text-stone-400" aria-hidden />
              <a href={`${base}?archivo=${e.id}`} target="_blank" rel="noreferrer" className="truncate font-medium text-cdmb-700 hover:underline">
                {e.nombre}
              </a>
              <span className="flex-none text-stone-400">{tamano(e.tamano)}</span>
              {editable && (
                <button
                  type="button"
                  disabled={Boolean(ocupado)}
                  onClick={() => void accion({ accion: "QUITAR", evidenciaId: e.id }, "Quitando…")}
                  aria-label={`Quitar ${e.nombre}`}
                  className="flex-none rounded p-0.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className={`${boton} cursor-pointer border border-cdmb-200 bg-cdmb-50 text-cdmb-700 hover:bg-cdmb-100 ${ocupado ? "pointer-events-none opacity-50" : ""}`}>
            <Upload className="h-3.5 w-3.5" aria-hidden />
            Subir evidencias
            <input ref={entrada} type="file" multiple className="sr-only" onChange={(e) => void subir(e.target.files)} />
          </label>
          {archivos.length === 0 && !sin && !conNota && (
            <button type="button" onClick={() => setConNota(true)} className={`${boton} border border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}>
              <CircleSlash className="h-3.5 w-3.5" aria-hidden />
              Sin actividad este mes
            </button>
          )}
          <span className="text-[11px] text-stone-400">Hasta {TOPE_MB} MB por archivo.</span>
        </div>
      )}
      {editable && conNota && (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            void accion({ accion: "SIN_ACTIVIDAD", obligacionId: o.id, nota }, "Guardando…");
          }}
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-stone-600">
            ¿Por qué no hubo actividad en esta obligación?
            <input
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              required
              minLength={10}
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm focus:border-cdmb-500 focus:outline-none focus:ring-1 focus:ring-cdmb-500"
            />
          </label>
          <button type="submit" disabled={Boolean(ocupado)} className={`${boton} bg-cdmb-600 text-white hover:bg-cdmb-700`}>
            Guardar
          </button>
          <button type="button" onClick={() => setConNota(false)} className={`${boton} border border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}>
            Cancelar
          </button>
        </form>
      )}
      {ocupado && <p className="mt-1 text-xs text-stone-500">{ocupado}</p>}
      {error && <p className="mt-1 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    </li>
  );
}

export function EvidenciasDelMes({
  expedienteId,
  periodo,
  obligaciones,
  evidencias,
  editable,
}: {
  expedienteId: string;
  periodo: string;
  obligaciones: Obligacion[];
  evidencias: Evidencia[];
  editable: boolean;
}) {
  const base = `/api/contratacion/expedientes/${expedienteId}/informes/${periodo}/evidencias`;
  const total = evidencias.filter((e) => e.storagePath).reduce((n, e) => n + (e.tamano ?? 0), 0);
  const hay = evidencias.some((e) => e.storagePath || e.sinActividad);
  return (
    <div className="mt-3 rounded-lg border border-stone-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-stone-800">Evidencias por obligación</p>
          <p className="text-xs text-stone-500">
            Cargue en cada obligación lo que soporta su cumplimiento del mes, o márquela «sin actividad». GECON las guarda en la Corporación y le arma el ZIP
            para cargarlo en SECOP II con la cuenta de cobro.
          </p>
        </div>
        {hay && (
          <a href={base} className={`${boton} border border-cdmb-200 bg-white text-cdmb-700 hover:bg-cdmb-50`}>
            <Download className="h-3.5 w-3.5" aria-hidden />
            ZIP para SECOP II{total ? ` (${tamano(total)})` : ""}
          </a>
        )}
      </div>
      {obligaciones.length === 0 ? (
        <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          El supervisor aún no ha registrado las obligaciones del contrato (en el expediente, «Obligaciones del contratista»). Sin ellas no se pueden cargar las
          evidencias.
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-stone-100">
          {obligaciones.map((o) => (
            <Obligacion key={o.id} base={base} o={o} evidencias={evidencias.filter((e) => e.obligacionId === o.id)} editable={editable} />
          ))}
        </ul>
      )}
    </div>
  );
}
