"use client";

// GECON · Solicitud de prestación de servicios: la Unidad Gestora carga el ZIP que envió el oferente, el navegador lo
// abre y propone la casilla de cada PDF por su nombre fijo; ella los ve uno a uno y confirma o cambia la casilla.
// Cada confirmación usa la misma carga de una casilla (firma de subida + registro), con sus mismos permisos y controles.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCopy, Eye, EyeOff, FileArchive, Loader2, Trash2, XCircle } from "lucide-react";
import { comprimirParaContratacion } from "@/lib/compresion-cliente";
import { subirAUrlFirmada } from "@/lib/almacen-cliente";
import { sha256Hex } from "@/lib/uploads-client";
import { TAMANO_MAXIMO_CONTRATACION_BYTES, mensajeArchivoDemasiadoGrandeContratacion } from "@/lib/uploads-config";
import { archivoDeRanura, cedulaDelZip, instruccionesParaOferente, soloDigitos } from "@/lib/gecon-archivos-oferente";
import { ZIP_MAXIMO_BYTES, leerZipOferente, megas, type CasillaZip, type ArchivoDelZip, type Ignorado } from "@/lib/gecon-zip-oferente";

const boton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";

type Estado = "PENDIENTE" | "CARGANDO" | "CARGADO" | "DESCARTADO" | "ERROR";

type Item = ArchivoDelZip & { estado: Estado; error?: string };

async function enviar(url: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((datos as { error?: string }).error || "No se pudo completar la acción.");
  return datos as Record<string, unknown>;
}

export function CargarZipOferente({
  expedienteId,
  casillas,
  oferenteDocumento,
}: {
  expedienteId: string;
  /** Casillas del oferente en las que este usuario puede cargar, con cuántos archivos tienen ya. */
  casillas: CasillaZip[];
  oferenteDocumento: string | null;
}) {
  const router = useRouter();
  const [zip, setZip] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [ignorados, setIgnorados] = useState<Ignorado[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viendo, setViendo] = useState<string | null>(null);

  // Vista previa del PDF abierto, desde la memoria del navegador (nada se sube hasta confirmar).
  const archivoViendo = items.find((i) => i.id === viendo)?.archivo ?? null;
  const url = useMemo(() => (archivoViendo ? URL.createObjectURL(archivoViendo) : null), [archivoViendo]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url]
  );

  const nombreCasilla = new Map(casillas.map((c) => [c.clave, c.nombre]));
  // En la lista para elegir, por el código del nombre del archivo (01, 02, 03, 03A… 19), como en las instrucciones.
  const casillasPorCodigo = [...casillas].sort((a, b) => (archivoDeRanura(a.clave) ?? "99").localeCompare(archivoDeRanura(b.clave) ?? "99"));
  const cedulaZip = zip ? cedulaDelZip(zip) : null;
  const cedulaOferente = soloDigitos(oferenteDocumento);
  const otraCedula = Boolean(cedulaZip && cedulaOferente && cedulaZip !== cedulaOferente);

  function cambiar(id: string, cambio: Partial<Item>) {
    setItems((actual) => actual.map((i) => (i.id === id ? { ...i, ...cambio } : i)));
  }

  async function abrir(files: FileList | null) {
    const archivo = files?.[0];
    if (!archivo) return;
    setError(null);
    setViendo(null);
    if (!/\.zip$/i.test(archivo.name)) {
      setError(`"${archivo.name}" no es un archivo ZIP.`);
      return;
    }
    if (archivo.size > ZIP_MAXIMO_BYTES) {
      setError(`"${archivo.name}" pesa ${megas(archivo.size)}; el máximo es ${megas(ZIP_MAXIMO_BYTES)}.`);
      return;
    }
    setLeyendo(true);
    try {
      const leido = await leerZipOferente(archivo, casillas.map((c) => c.clave));
      if (leido.archivos.length === 0) throw new Error(`"${archivo.name}" no trae ningún PDF.`);
      setZip(archivo.name);
      setItems(leido.archivos.map((a) => ({ ...a, estado: "PENDIENTE" as const })));
      setIgnorados(leido.ignorados);
      setViendo(leido.archivos[0]!.id);
    } catch (err) {
      setZip(null);
      setItems([]);
      setIgnorados([]);
      setError(err instanceof Error && /no trae/.test(err.message) ? err.message : `No se pudo abrir "${archivo.name}". ¿Está dañado o protegido con contraseña?`);
    } finally {
      setLeyendo(false);
    }
  }

  function siguientePendiente(desde: string): string | null {
    const i = items.findIndex((x) => x.id === desde);
    const resto = [...items.slice(i + 1), ...items.slice(0, i)];
    return resto.find((x) => x.estado === "PENDIENTE" || x.estado === "ERROR")?.id ?? null;
  }

  async function confirmar(item: Item) {
    if (!item.ranura) return;
    cambiar(item.id, { estado: "CARGANDO", error: undefined });
    try {
      const archivo = await comprimirParaContratacion(item.archivo);
      if (archivo.size > TAMANO_MAXIMO_CONTRATACION_BYTES) throw new Error(mensajeArchivoDemasiadoGrandeContratacion(item.nombre));
      const firma = await enviar(`/api/contratacion/solicitudes/${expedienteId}/upload-sign`, { fileName: archivo.name, ranura: item.ranura });
      const { error: fallo } = await subirAUrlFirmada("documentos", firma.path as string, firma.token as string, archivo);
      if (fallo) throw new Error(`Falló la subida de "${item.nombre}": ${fallo.message}`);
      await enviar(`/api/contratacion/solicitudes/${expedienteId}/documentos`, {
        ranura: item.ranura,
        nombre: item.nombre,
        storagePath: firma.path,
        mimeType: "application/pdf",
        tamanoBytes: archivo.size,
        hashSha256: await sha256Hex(archivo),
        firmanteId: null,
      });
      cambiar(item.id, { estado: "CARGADO" });
      const siguiente = siguientePendiente(item.id);
      setViendo((v) => (v === item.id ? siguiente : v));
      router.refresh();
    } catch (err) {
      cambiar(item.id, { estado: "ERROR", error: err instanceof Error ? err.message : "No se pudo cargar el archivo." });
    }
  }

  function descartar(item: Item) {
    cambiar(item.id, { estado: "DESCARTADO" });
    if (viendo === item.id) setViendo(siguientePendiente(item.id));
  }

  function cerrar() {
    setZip(null);
    setItems([]);
    setIgnorados([]);
    setViendo(null);
    setError(null);
  }

  const pendientes = items.filter((i) => i.estado === "PENDIENTE" || i.estado === "ERROR" || i.estado === "CARGANDO").length;
  const cargados = items.filter((i) => i.estado === "CARGADO").length;

  if (!zip) {
    return (
      <div>
        <label className={`${boton} cursor-pointer border border-cdmb-200 bg-white text-cdmb-700 hover:bg-cdmb-50 ${leyendo ? "pointer-events-none opacity-60" : ""}`}>
          {leyendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <FileArchive className="h-3.5 w-3.5" aria-hidden />}
          {leyendo ? "Abriendo el ZIP…" : "Cargar el ZIP del oferente"}
          <input type="file" accept=".zip,application/zip" className="sr-only" disabled={leyendo} onChange={(e) => { void abrir(e.target.files); e.target.value = ""; }} />
        </label>
        <p className="mt-1 text-xs text-stone-500">GECON propone la casilla de cada PDF por su nombre. Usted los ve uno a uno y confirma; nada se carga sin su confirmación.</p>
        {error && <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <FileArchive className="h-4 w-4 text-stone-500" aria-hidden />
        <span className="font-semibold text-stone-800">{zip}</span>
        <span className="text-stone-500">
          {items.length} PDF · {cargados} cargados · {pendientes} por revisar
        </span>
        <button type="button" onClick={cerrar} className="ml-auto text-stone-500 hover:underline">
          {pendientes === 0 ? "Terminar" : "Cerrar sin cargar el resto"}
        </button>
      </div>

      {otraCedula && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
          El ZIP es de la cédula {cedulaZip} y el oferente de esta solicitud tiene el documento {oferenteDocumento}. Verifique que sea el ZIP correcto antes de confirmar.
        </p>
      )}

      <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
        {items.map((item) => {
          const casilla = casillas.find((c) => c.clave === item.ranura);
          const cerrado = item.estado === "CARGADO" || item.estado === "DESCARTADO";
          return (
            <li key={item.id} className={`space-y-2 p-3 ${item.estado === "DESCARTADO" ? "opacity-50" : ""}`}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-800" title={item.nombre}>
                    {item.nombre} <span className="text-xs font-normal text-stone-400">· {megas(item.archivo.size)}</span>
                  </p>
                  {item.estado === "CARGADO" && (
                    <p className="flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Cargado en «{nombreCasilla.get(item.ranura)}»
                    </p>
                  )}
                  {item.estado === "DESCARTADO" && <p className="text-xs text-stone-500">Descartado: no se carga.</p>}
                  {!cerrado && item.repetidoDe && <p className="text-xs text-amber-700">Es el mismo archivo que «{item.repetidoDe}».</p>}
                  {!cerrado && !item.repetidoDe && !item.sugerida && <p className="text-xs text-amber-700">El nombre no corresponde a ninguna casilla: elíjala usted.</p>}
                  {!cerrado && casilla && casilla.archivos > 0 && (
                    <p className="text-xs text-stone-500">Esa casilla ya tiene {casilla.archivos === 1 ? "un archivo" : `${casilla.archivos} archivos`}; este se agrega.</p>
                  )}
                  {item.estado === "ERROR" && item.error && <p className="text-xs text-red-700">{item.error}</p>}
                </div>
                {!cerrado && (
                  <select
                    value={item.ranura}
                    onChange={(e) => cambiar(item.id, { ranura: e.target.value })}
                    disabled={item.estado === "CARGANDO"}
                    aria-label={`Casilla de ${item.nombre}`}
                    className="w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs sm:w-72"
                  >
                    <option value="">— Elija la casilla —</option>
                    {casillasPorCodigo.map((c) => (
                      <option key={c.clave} value={c.clave}>
                        {(archivoDeRanura(c.clave) ?? "").replace(/_.*$/, "")} · {c.nombre}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setViendo(viendo === item.id ? null : item.id)} className={`${boton} border border-stone-200 bg-white text-stone-700 hover:bg-stone-50`}>
                    {viendo === item.id ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                    {viendo === item.id ? "Ocultar" : "Ver"}
                  </button>
                  {!cerrado && (
                    <>
                      <button
                        type="button"
                        onClick={() => void confirmar(item)}
                        disabled={!item.ranura || item.estado === "CARGANDO"}
                        className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}
                      >
                        {item.estado === "CARGANDO" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
                        {item.estado === "CARGANDO" ? "Cargando…" : "Confirmar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => descartar(item)}
                        disabled={item.estado === "CARGANDO"}
                        className={`${boton} border border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Descartar
                      </button>
                    </>
                  )}
                  {item.estado === "DESCARTADO" && (
                    <button type="button" onClick={() => cambiar(item.id, { estado: "PENDIENTE" })} className="text-xs text-cdmb-700 hover:underline">
                      Deshacer
                    </button>
                  )}
                </div>
              </div>
              {viendo === item.id && url && (
                <iframe src={url} title={`Vista previa de ${item.nombre}`} className="h-[70vh] w-full rounded-md border border-stone-200 bg-stone-50" />
              )}
            </li>
          );
        })}
      </ul>

      {ignorados.length > 0 && (
        <details className="text-xs text-stone-600">
          <summary className="flex cursor-pointer items-center gap-1">
            <XCircle className="h-3.5 w-3.5 text-stone-400" aria-hidden /> {ignorados.length === 1 ? "1 archivo del ZIP no se puede cargar" : `${ignorados.length} archivos del ZIP no se pueden cargar`}
          </summary>
          <ul className="mt-1 list-disc pl-5">
            {ignorados.map((i, n) => (
              <li key={n}>
                {i.nombre}: {i.motivo}.
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** El texto con los nombres de los archivos, para copiarlo en el correo al oferente. */
export function InstruccionesOferente() {
  const [copiado, setCopiado] = useState(false);
  const texto = instruccionesParaOferente();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <details className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
      <summary className="cursor-pointer font-semibold text-stone-800">Instrucciones para el oferente: nombres de los archivos</summary>
      <pre className="mt-2 whitespace-pre-wrap font-sans">{texto}</pre>
      <button type="button" onClick={() => void copiar()} className={`${boton} mt-2 border border-stone-200 bg-white text-stone-700 hover:bg-stone-100`}>
        <ClipboardCopy className="h-3.5 w-3.5" aria-hidden /> {copiado ? "Copiado" : "Copiar el texto"}
      </button>
    </details>
  );
}
