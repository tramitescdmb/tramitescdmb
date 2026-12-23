"use client";

import { useEffect, useRef, useState } from "react";
import { leerArchivoFirmado, type ArchivoLeido } from "@/lib/leer-pdf-firmado";
import type { EstadoCopia, HuellasCopia } from "@/lib/sello-copia";
import { ShieldAlert, ShieldCheck, ShieldX, Loader2, Hash, KeyRound, FileText, Building2, FileSearch, FolderOpen } from "lucide-react";

type Firma = {
  id: string;
  nombre: string;
  cargo: string;
  actoAdministrativo?: string | null;
  calidad: string;
  fechaHora: string;
  selloTiempoEn: string | null;
  hashFirma: string | null;
  entidad: string;
};
type Documento = {
  codigo: string;
  plataforma: string;
  referencia: string;
  documento: string;
  hashArchivo: string | null;
  copia: EstadoCopia | null;
  registro?: { etiqueta: string; valor: string }[];
  firmas: Firma[];
};

const formato = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" });


function Paso({ n, icono, titulo }: { n: number; icono: React.ReactNode; titulo: string }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
      <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-cdmb-600 text-xs font-semibold text-white">{n}</span>
      <span className="text-cdmb-600">{icono}</span>
      {titulo}
    </h2>
  );
}

export function ValidadorFirmas({ csvInicial = "" }: { csvInicial?: string }) {
  const [csv, setCsv] = useState(csvInicial);
  const [numero, setNumero] = useState("");
  const [documentos, setDocumentos] = useState<Documento[] | null>(null);
  const [validando, setValidando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [archivo, setArchivo] = useState<ArchivoLeido | null>(null);
  const resultado = useRef<HTMLDivElement>(null);

  async function consultar(codigo: string, leido: ArchivoLeido | null = null) {
    setValidando(true);
    setError(null);
    setDocumentos(null);
    setArchivo(leido);
    try {
      setDocumentos(await pedirValidacion(codigo, leido?.copia));
      requestAnimationFrame(() => resultado.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo validar el documento.");
    } finally {
      setValidando(false);
    }
  }

  async function validarArchivo(elegido: File | undefined) {
    if (!elegido) return;
    setValidando(true);
    setError(null);
    setDocumentos(null);
    setArchivo(null);
    let leido: ArchivoLeido;
    try {
      leido = await leerArchivoFirmado(elegido);
    } catch {
      setValidando(false);
      setError("No se pudo leer el archivo en este navegador.");
      return;
    }
    if (leido.csvs.length > 1) {
      // PDF que une varios documentos firmados: cada uno se valida con su código.
      setArchivo(leido);
      setValidando(false);
      return;
    }
    await consultar(leido.csvs[0] ?? "", leido);
  }

  useEffect(() => {
    if (csvInicial) consultar(csvInicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const conFirmas = documentos?.filter((d) => d.firmas.length > 0) ?? [];
  const alterado = documentos?.some((d) => d.copia === "NO_COINCIDE") ?? false;
  const estado = alterado ? "alerta" : conFirmas.length > 0 ? "valido" : "invalido";

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-soft">
          <Paso n={1} icono={<FileSearch className="h-4 w-4" aria-hidden />} titulo="Validar con el archivo firmado" />
          <p className="mt-2 text-xs text-stone-500">
            Elija el PDF tal como lo descargó. El archivo se lee en este navegador y no se envía: solo se consultan su código y su huella SHA-256.
          </p>
          <input
            type="file"
            aria-label="Archivo firmado"
            onChange={(e) => {
              validarArchivo(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="mt-3 w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-acento-500 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-acento-600"
          />
        </section>
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-soft">
          <Paso n={2} icono={<KeyRound className="h-4 w-4" aria-hidden />} titulo="Validar por código seguro de verificación (CSV)" />
          <p className="mt-2 text-xs text-stone-500">
            El código aparece en el margen de cada página del documento firmado y en su hoja de metadatos. También puede leer el código QR.
          </p>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (csv.trim()) consultar(csv.trim());
            }}
          >
            <input
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              placeholder="Ej. G-CMUE2-RYCS0-003KZ-04ZE4-7IUHB"
              className="min-w-0 flex-1 rounded-md border border-stone-200 px-3 py-2 font-mono text-sm uppercase"
            />
            <button type="submit" className="rounded-md bg-acento-500 px-4 py-2 text-sm font-medium text-white hover:bg-acento-600">
              Validar
            </button>
          </form>
          <form
            className="mt-3 flex items-center gap-2 border-t border-stone-100 pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (numero.trim()) window.location.href = `/verificar/${encodeURIComponent(numero.trim())}`;
            }}
          >
            <span className="flex-none text-xs text-stone-500">O por radicado / expediente:</span>
            <input
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder="Ej. CDMB-R-2026-000123"
              className="min-w-0 flex-1 rounded-md border border-stone-200 px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
              Consultar
            </button>
          </form>
        </section>
      </div>

      {validando && (
        <p className="flex items-center gap-2 text-sm text-stone-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Validando…
        </p>
      )}
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {archivo && archivo.csvs.length > 1 && !validando && !documentos && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-700">
          <p>«{archivo.nombre}» reúne varios documentos firmados. Valide cada uno con su código:</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {archivo.csvs.map((c) => (
              <li key={c}>
                <button type="button" onClick={() => consultar(c)} className="rounded-md border border-stone-200 px-2.5 py-1.5 font-mono text-xs hover:bg-stone-50">
                  {c}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {documentos && !validando && (
        <div ref={resultado} className="space-y-3">
          <div
            className={`flex items-start gap-3 rounded-xl border p-4 ${{ valido: "border-emerald-200 bg-emerald-50/60", alerta: "border-amber-300 bg-amber-50", invalido: "border-red-200 bg-red-50/60" }[estado]}`}
          >
            {estado === "valido" ? (
              <ShieldCheck className="h-7 w-7 flex-none text-emerald-600" aria-hidden />
            ) : estado === "alerta" ? (
              <ShieldAlert className="h-7 w-7 flex-none text-amber-600" aria-hidden />
            ) : (
              <ShieldX className="h-7 w-7 flex-none text-red-600" aria-hidden />
            )}
            <div>
              <p className="text-base font-semibold text-stone-900">
                {alterado
                  ? "El código existe, pero el archivo no coincide con el documento firmado"
                  : conFirmas.length > 0
                    ? "Documento auténtico, firmado electrónicamente"
                    : documentos.length > 0
                      ? "Documento registrado, sin firmas electrónicas"
                      : archivo && archivo.csvs.length === 0
                        ? "El archivo no corresponde a ningún documento firmado"
                        : "El código no corresponde a ningún documento"}
              </p>
              {archivo && documentos.map((d) => d.copia && <p key={d.codigo} className="mt-1 text-sm text-stone-700">«{archivo.nombre}» {TEXTO_COPIA[d.copia]}</p>)}
              {archivo && documentos.length === 0 && archivo.radicado && (
                <p className="mt-1 text-sm text-stone-700">
                  El archivo menciona el radicado {archivo.radicado}.{" "}
                  <a href={`/verificar/${encodeURIComponent(archivo.radicado)}`} className="font-medium text-cdmb-700 hover:underline">
                    Consultar el radicado
                  </a>
                </p>
              )}
            </div>
          </div>

          {documentos.map((d) => (
            <article key={d.codigo} className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft">
              <div className="grid gap-x-6 gap-y-2 border-b border-stone-100 bg-stone-50/70 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <Dato icono={<FileText className="h-3.5 w-3.5" />} k="Documento firmado (nombre del archivo)" v={d.documento} />
                <Dato icono={<Building2 className="h-3.5 w-3.5" />} k="Plataforma" v={d.plataforma} />
                <Dato icono={<Hash className="h-3.5 w-3.5" />} k="Radicado / expediente" v={d.referencia} mono />
                <Dato icono={<KeyRound className="h-3.5 w-3.5" />} k="Código seguro de verificación" v={d.codigo} mono />
                {d.registro && d.registro.length > 0 && (
                  <div className="sm:col-span-2 lg:col-span-4">
                    <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-stone-400">
                      <FolderOpen className="h-3.5 w-3.5" />
                      Registro al que pertenece el documento
                    </p>
                    <dl className="mt-1 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                      {d.registro.map((r) => (
                        <div key={r.etiqueta} className="flex gap-1.5">
                          <dt className="flex-none text-stone-500">{r.etiqueta}:</dt>
                          <dd className="min-w-0 break-words text-stone-800">{r.valor}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                {d.hashArchivo && (
                  <div className="sm:col-span-2 lg:col-span-4">
                    <Dato icono={<Hash className="h-3.5 w-3.5" />} k="SHA-256 del documento original" v={d.hashArchivo} mono />
                    <ComparadorCopia codigo={d.codigo} />
                  </div>
                )}
              </div>
              {d.firmas.length > 0 && (
                <ul className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
                  {d.firmas.map((f) => (
                    <li key={f.id} className="rounded-lg border border-emerald-100 bg-emerald-50/40 p-3 text-sm">
                      <p className="flex items-center gap-1.5 font-semibold text-stone-900">
                        <ShieldCheck className="h-4 w-4 flex-none text-emerald-600" aria-hidden />
                        {f.nombre}
                      </p>
                      <p className="text-xs text-stone-600">{f.cargo}</p>
                      {f.actoAdministrativo && <p className="text-xs text-stone-600">{f.actoAdministrativo}</p>}
                      <p className="text-xs text-stone-600">{f.entidad}</p>
                      <p className="mt-1 text-xs text-stone-500">
                        {f.calidad} · {formato.format(new Date(f.fechaHora))}
                        {f.selloTiempoEn && " · con sello de tiempo"}
                      </p>
                      <p className="mt-1 break-all font-mono text-[10.5px] text-stone-400">
                        Id: {f.id}
                        {f.hashFirma && <> · Huella: {f.hashFirma}</>}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const TEXTO_COPIA: Record<EstadoCopia, string> = {
  ORIGINAL: "es idéntico al documento original que se firmó.",
  COPIA_OFICIAL: "es la copia firmada que entrega el SIC y no ha sido modificada.",
  NO_COINCIDE:
    "no es idéntico al original ni a una copia firmada reconocida. Pudo modificarse, guardarse de nuevo o imprimirse a PDF. Descárguelo otra vez y valide ese archivo sin abrirlo en un editor.",
};

async function pedirValidacion(csv: string, copia?: HuellasCopia): Promise<Documento[]> {
  const res = await fetch("/api/validar-firma", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv, copia }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "No se pudo validar el documento.");
  return body.documentos ?? [];
}

function ComparadorCopia({ codigo }: { codigo: string }) {
  const [estado, setEstado] = useState<{ nombre: string; copia: EstadoCopia } | "calculando" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function comparar(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    setEstado("calculando");
    try {
      const [doc] = await pedirValidacion(codigo, (await leerArchivoFirmado(archivo)).copia);
      setEstado({ nombre: archivo.name, copia: doc?.copia ?? "NO_COINCIDE" });
    } catch (err) {
      setEstado(null);
      setError(err instanceof Error ? err.message : "No se pudo leer el archivo en este navegador.");
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600">
      <label className="flex flex-wrap items-center gap-2">
        <FileSearch className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden />
        <span>Comparar con un archivo (el original o la copia firmada): la huella se calcula en este navegador, el archivo no se envía.</span>
        <input type="file" onChange={(e) => comparar(e.target.files?.[0])} className="text-xs file:mr-2 file:rounded-md file:border file:border-stone-200 file:bg-stone-50 file:px-2 file:py-1 file:text-xs" />
      </label>
      {estado === "calculando" && <p className="mt-1.5 text-stone-500">Calculando la huella…</p>}
      {error && <p className="mt-1.5 text-red-700">{error}</p>}
      {estado && estado !== "calculando" && (
        <p className={`mt-1.5 font-medium ${estado.copia === "NO_COINCIDE" ? "text-red-700" : "text-emerald-700"}`}>
          «{estado.nombre}» {TEXTO_COPIA[estado.copia]}
        </p>
      )}
    </div>
  );
}

function Dato({ icono, k, v, mono }: { icono: React.ReactNode; k: string; v: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-stone-400">
        {icono}
        {k}
      </p>
      <p className={`break-words text-stone-800 ${mono ? "break-all font-mono text-xs" : ""}`}>{v}</p>
    </div>
  );
}
