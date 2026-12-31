"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { pesos } from "@/lib/tasa-retributiva";

type Resumen = { usuarios: number; puntos: number; total: number; corregidos: number; sinDetalle: number };

export function CargarInformes({ anioInicial, aniosCargados }: { anioInicial: number; aniosCargados: number[] }) {
  const router = useRouter();
  const [anio, setAnio] = useState(String(anioInicial));
  const [archivos, setArchivos] = useState<File[]>([]);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [guardado, setGuardado] = useState(false);

  async function enviar(accion: "revisar" | "guardar") {
    setOcupado(true);
    setError(null);
    const form = new FormData();
    form.set("accion", accion);
    form.set("anio", anio);
    archivos.forEach((a) => form.append("archivos", a));
    try {
      const res = await fetch("/api/tramites/tasa-retributiva", { method: "POST", body: form });
      const cuerpo = (await res.json().catch(() => ({}))) as Partial<Resumen> & { error?: string };
      if (!res.ok) throw new Error(cuerpo.error ?? "No se pudieron leer los archivos.");
      setResumen(cuerpo as Resumen);
      if (accion === "guardar") {
        setGuardado(true);
        router.refresh();
      }
    } catch (e) {
      setResumen(null);
      setError(e instanceof Error ? e.message : "No se pudieron leer los archivos.");
    } finally {
      setOcupado(false);
    }
  }
  const cambiar = () => {
    setResumen(null);
    setGuardado(false);
    setError(null);
  };
  const boton = "inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <label>
          <span className="mb-1 block text-[13px] font-medium text-stone-800">Año facturado</span>
          <input type="number" min={2000} max={2100} value={anio} onChange={(e) => { setAnio(e.target.value); cambiar(); }} className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm" />
        </label>
        <label>
          <span className="mb-1 block text-[13px] font-medium text-stone-800">Archivos</span>
          <input
            type="file"
            multiple
            accept=".xlsx,.xls"
            onChange={(e) => { setArchivos([...(e.target.files ?? [])]); cambiar(); }}
            className="block w-full rounded-md border border-stone-300 text-sm file:mr-3 file:border-0 file:bg-cdmb-200 file:px-4 file:py-2 file:text-sm file:font-medium file:text-cdmb-950 hover:file:bg-cdmb-300"
          />
        </label>
      </div>
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {resumen && (
        <div role="status" className="rounded-md border border-cdmb-300 bg-cdmb-100 px-4 py-3 text-sm text-stone-800">
          <p className="flex items-center gap-2 font-semibold text-stone-900">
            {guardado && <CheckCircle2 className="h-4 w-4 text-cdmb-700" aria-hidden />}
            {guardado ? `Quedó cargado el año ${anio}.` : "Los archivos están completos y sus valores coinciden."}
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{pesos(resumen.total)}</p>
          <p className="mt-1">
            {resumen.usuarios} usuarios y {resumen.puntos} puntos de vertimiento.
            {resumen.corregidos > 0 && ` ${resumen.corregidos} con factura corregida.`}
            {resumen.sinDetalle > 0 && ` A ${resumen.sinDetalle} les falta el detalle nuevo de carga; su valor sí está incluido.`}
          </p>
          {!guardado && aniosCargados.includes(Number(anio)) && <p className="mt-1">El año {anio} ya está cargado: al guardar, estos datos reemplazan a los anteriores.</p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {guardado ? (
          <Link href={`/tramites-ambientales/tasa-retributiva?anio=${anio}`} className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>Ver el tablero</Link>
        ) : resumen ? (
          <button type="button" disabled={ocupado} onClick={() => enviar("guardar")} className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>
            {ocupado && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Guardar el año {anio}
          </button>
        ) : (
          <button type="button" disabled={ocupado || !archivos.length} onClick={() => enviar("revisar")} className={`${boton} bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>
            {ocupado && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Revisar archivos
          </button>
        )}
        {!resumen && <p className="text-xs text-stone-600">Primero se revisan; nada se guarda hasta que usted lo confirme.</p>}
      </div>
    </div>
  );
}
