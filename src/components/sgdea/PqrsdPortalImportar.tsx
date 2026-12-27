"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, Loader2, Search, Upload } from "lucide-react";
import { BuscadorSubserieTRD, type SerieBuscable } from "@/components/BuscadorSubserieTRD";
import { Field } from "@/components/Field";

type FilaRevisada = {
  numero: string;
  fecha: string | null;
  tipo: string;
  peticionario: string;
  resumen: string;
  adjunto: boolean;
  estadoPortal: string;
  estado: "NUEVA" | "YA_RADICADA" | "OMITIDA";
  radicado?: string;
  comunicacionId?: string;
  motivo?: string;
};

type ResultadoFila = { numero: string; estado: "RADICADA" | "YA_RADICADA" | "OMITIDA" | "ERROR"; radicado?: string; comunicacionId?: string; mensaje?: string };
type Resultado = { radicadas: number; yaRadicadas: number; omitidas: number; errores: number; filas: ResultadoFila[] };

const API = "/api/sgdea/pqrsd-portal";
const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

const FORMATO_FECHA = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" });

const ETIQUETA_ESTADO: Record<string, { texto: string; clase: string }> = {
  NUEVA: { texto: "Nueva", clase: "bg-sky-50 text-sky-800" },
  YA_RADICADA: { texto: "Ya radicada", clase: "bg-stone-100 text-stone-600" },
  OMITIDA: { texto: "No se radica", clase: "bg-amber-50 text-amber-800" },
  RADICADA: { texto: "Radicada", clase: "bg-emerald-50 text-emerald-800" },
  ERROR: { texto: "Error", clase: "bg-red-50 text-red-700" },
};

function Etiqueta({ estado }: { estado: string }) {
  const e = ETIQUETA_ESTADO[estado] ?? { texto: estado, clase: "bg-stone-100 text-stone-600" };
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${e.clase}`}>{e.texto}</span>;
}

export function PqrsdPortalImportar({ dependencias, series }: { dependencias: { id: string; nombre: string }[]; series: SerieBuscable[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [filas, setFilas] = useState<FilaRevisada[] | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<"revisar" | "importar" | null>(null);

  async function enviar(accion: "revisar" | "importar") {
    if (!formRef.current) return;
    const datos = new FormData(formRef.current);
    datos.set("accion", accion);
    if (accion === "importar") datos.set("numeros", [...elegidas].join(","));
    setOcupado(accion);
    setError(null);
    try {
      const r = await fetch(API, { method: "POST", body: datos });
      const j = await r.json().catch(() => ({ error: "Respuesta no válida del servidor." }));
      if (!r.ok) throw new Error(j.error ?? "No se pudo procesar el libro.");
      setAvisos(j.avisos ?? []);
      if (accion === "revisar") {
        setFilas(j.filas);
        setResultado(null);
        setElegidas(new Set((j.filas as FilaRevisada[]).filter((f) => f.estado === "NUEVA").map((f) => f.numero)));
      } else {
        setResultado(j);
        setFilas(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo procesar el libro.");
    } finally {
      setOcupado(null);
    }
  }

  const nuevas = filas?.filter((f) => f.estado === "NUEVA") ?? [];
  const alternar = (n: string) =>
    setElegidas((prev) => {
      const s = new Set(prev);
      if (s.has(n)) s.delete(n);
      else s.add(n);
      return s;
    });

  return (
    <div className="space-y-4">
      <form ref={formRef} onSubmit={(e) => { e.preventDefault(); enviar("revisar"); }} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Libro descargado del portal (.xlsx)" required help="El archivo del botón «Descarga» del administrador de PQRDS del portal web. Puede traer solicitudes ya importadas: no se repiten.">
            <input
              name="archivo"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              required
              className={CAMPO}
              onChange={() => { setFilas(null); setResultado(null); }}
            />
          </Field>
        </div>
        <Field label="Dependencia de destino" help="Dependencia a la que llegan los radicados. Si se deja vacía, los reparte el flujo automático o Ventanilla única.">
          <select name="dependenciaId" defaultValue="" className={CAMPO}>
            <option value="">— Sin asignar —</option>
            {dependencias.map((d) => (<option key={d.id} value={d.id}>{d.nombre}</option>))}
          </select>
        </Field>
        <fieldset className="space-y-1 text-sm text-stone-700">
          <legend className="text-sm font-medium text-stone-800">Opciones</legend>
          <label className="flex items-center gap-2"><input type="checkbox" name="avisar" value="si" defaultChecked /> Enviar al peticionario el número de radicado</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="incluirCerradas" value="si" onChange={() => setFilas(null)} /> Incluir las cerradas en el portal</label>
        </fieldset>
        <div className="sm:col-span-2">
          <Field label="Clasificación (serie / subserie)">
            <BuscadorSubserieTRD series={series} nameSerie="serieId" nameSubserie="subserieId" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <button disabled={ocupado !== null} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50">
            {ocupado === "revisar" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />} Revisar libro
          </button>
        </div>
      </form>

      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {avisos.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 pl-7 text-xs text-amber-800">
          {avisos.slice(0, 10).map((a, i) => (<li key={i}>{a}</li>))}
        </ul>
      )}

      {filas && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-stone-700">
              <FileSpreadsheet className="mr-1 inline h-4 w-4 text-stone-400" aria-hidden />
              {filas.length.toLocaleString("es-CO")} solicitudes en el libro: <strong>{nuevas.length}</strong> nuevas, {filas.filter((f) => f.estado === "YA_RADICADA").length} ya radicadas, {filas.filter((f) => f.estado === "OMITIDA").length} que no se radican.
            </p>
            <button
              type="button"
              disabled={ocupado !== null || elegidas.size === 0}
              onClick={() => enviar("importar")}
              className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50"
            >
              {ocupado === "importar" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />} Radicar {elegidas.size} seleccionada{elegidas.size === 1 ? "" : "s"}
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <tr><th className="w-8 px-3 py-2" /><th className="pr-3">Número del portal</th><th className="pr-3">Presentada</th><th className="pr-3">Tipo</th><th className="pr-3">Peticionario</th><th className="pr-3">Solicitud</th><th className="pr-3">Estado</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {filas.map((f) => (
                  <tr key={`${f.numero}-${f.estado}`}>
                    <td className="px-3 py-2">
                      {f.estado === "NUEVA" && <input type="checkbox" aria-label={`Radicar ${f.numero}`} checked={elegidas.has(f.numero)} onChange={() => alternar(f.numero)} />}
                    </td>
                    <td className="pr-3 py-2 font-mono text-xs whitespace-nowrap">{f.numero}</td>
                    <td className="pr-3 py-2 text-xs whitespace-nowrap text-stone-600">{f.fecha ? FORMATO_FECHA.format(new Date(f.fecha)) : "—"}</td>
                    <td className="pr-3 py-2 text-xs">{f.tipo}</td>
                    <td className="pr-3 py-2 text-xs text-stone-700">{f.peticionario}</td>
                    <td className="pr-3 py-2 text-xs text-stone-600"><p className="line-clamp-2 max-w-md">{f.resumen}</p>{f.adjunto && <p className="text-stone-400">Con adjunto</p>}</td>
                    <td className="pr-3 py-2 text-xs">
                      <Etiqueta estado={f.estado} />
                      {f.radicado && f.comunicacionId && <p className="mt-0.5"><Link href={`/correspondencia/${f.comunicacionId}`} className="text-cdmb-700 underline">{f.radicado}</Link></p>}
                      {f.motivo && <p className="mt-0.5 text-stone-500">{f.motivo}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {resultado && (
        <div className="space-y-3">
          <p className="text-sm text-stone-700">
            Radicadas: <strong>{resultado.radicadas}</strong> · ya radicadas: {resultado.yaRadicadas} · no radicadas: {resultado.omitidas} · con error: <span className={resultado.errores ? "font-semibold text-red-700" : ""}>{resultado.errores}</span>
          </p>
          <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
            {resultado.filas.filter((f) => f.estado === "RADICADA" || f.estado === "ERROR").map((f) => (
              <li key={f.numero} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="font-mono text-xs">{f.numero}</span>
                <Etiqueta estado={f.estado} />
                {f.radicado && f.comunicacionId && <Link href={`/correspondencia/${f.comunicacionId}`} className="text-xs text-cdmb-700 underline">{f.radicado}</Link>}
                {f.mensaje && <span className="text-xs text-red-700">{f.mensaje}</span>}
              </li>
            ))}
          </ul>
          {resultado.errores > 0 && <p className="text-xs text-stone-500">Las solicitudes con error no se radicaron; vuelva a cargar el mismo libro para reintentarlas.</p>}
        </div>
      )}
    </div>
  );
}
