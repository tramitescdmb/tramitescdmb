"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, Copy, Loader2, MailPlus } from "lucide-react";
import { BuscadorSubserieTRD, type SerieBuscable } from "@/components/BuscadorSubserieTRD";
import { Field } from "@/components/Field";

type Fila = { archivo: string; estado: "CAPTURADO" | "REPETIDO" | "ERROR"; radicado?: string; comunicacionId?: string; asunto?: string; mensaje?: string };

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export function CapturaCorreoForm({ dependencias, series, maxMb, maxCorreos }: { dependencias: { id: string; nombre: string }[]; series: SerieBuscable[]; maxMb: number; maxCorreos: number }) {
  const [direccion, setDireccion] = useState<"ENTRADA" | "SALIDA">("ENTRADA");
  const [dependenciaId, setDependenciaId] = useState("");
  const [serieId, setSerieId] = useState("");
  const [subserieId, setSubserieId] = useState("");
  const [expediente, setExpediente] = useState("");
  const [archivos, setArchivos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  function elegir(lista: FileList | null) {
    const nuevos = [...(lista ?? [])];
    const noEml = nuevos.find((f) => !/\.eml$/i.test(f.name));
    setError(noEml ? `«${noEml.name}» no es un correo guardado (.eml). Arrastre el mensaje desde su programa de correo o use «Guardar como».` : null);
    setArchivos(nuevos.filter((f) => /\.eml$/i.test(f.name)).slice(0, maxCorreos));
    if (nuevos.length > maxCorreos) setError(`Máximo ${maxCorreos} correos por carga.`);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (archivos.length === 0) return setError("Seleccione al menos un correo (.eml).");
    if (serieId && !subserieId) return setError("Elija también la subserie de la clasificación.");
    setEnviando(true);
    setError(null);
    setFilas(null);
    const datos = new FormData();
    for (const a of archivos) datos.append("archivos", a);
    datos.set("direccion", direccion);
    datos.set("dependenciaId", dependenciaId);
    datos.set("serieId", serieId);
    datos.set("subserieId", subserieId);
    datos.set("expedienteNumero", expediente);
    try {
      const r = await fetch("/api/sgdea/captura-correo", { method: "POST", body: datos });
      const j = (await r.json()) as { filas?: Fila[]; error?: string };
      if (!r.ok || !j.filas) throw new Error(j.error ?? "No se pudo capturar.");
      setFilas(j.filas);
      setArchivos([]);
      if (entrada.current) entrada.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo capturar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={enviar} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-soft">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Dirección del correo" help="Entrada: mensajes recibidos (quedan como comunicación recibida). Salida: mensajes enviados por la organización (comunicación enviada).">
            <select value={direccion} onChange={(e) => setDireccion(e.target.value as "ENTRADA" | "SALIDA")} className={CAMPO}>
              <option value="ENTRADA">Correo recibido (entrada)</option>
              <option value="SALIDA">Correo enviado (salida)</option>
            </select>
          </Field>
          <Field label={direccion === "ENTRADA" ? "Dependencia destino" : "Dependencia de origen"} help="Opcional.">
            <select value={dependenciaId} onChange={(e) => setDependenciaId(e.target.value)} className={CAMPO}>
              <option value="">— Sin asignar —</option>
              {dependencias.map((d) => (
                <option key={d.id} value={d.id}>{d.nombre}</option>
              ))}
            </select>
          </Field>
          <Field label="Expediente (opcional)" help="Número de un expediente abierto: el correo queda archivado en él.">
            <input value={expediente} onChange={(e) => setExpediente(e.target.value)} className={CAMPO} placeholder="Número del expediente" />
          </Field>
          <div className="sm:col-span-3">
            <Field label="Clasificación (serie / subserie)" help="Opcional. Se puede completar después desde el detalle del radicado.">
              <BuscadorSubserieTRD series={series} serieId={serieId} subserieId={subserieId} dependenciaId={dependenciaId || null} dependenciaControlada onChange={(s, ss) => { setSerieId(s); setSubserieId(ss); }} />
            </Field>
          </div>
          <div className="sm:col-span-3">
            <Field label={`Correos (.eml) — hasta ${maxCorreos}, máximo ${maxMb} MB cada uno`} help="Cada correo se registra como un solo documento con sus adjuntos incluidos. Un mismo mensaje no se registra dos veces.">
              <input ref={entrada} type="file" multiple accept=".eml,message/rfc822" onChange={(e) => elegir(e.target.files)} className="block w-full text-sm text-stone-700 file:mr-3 file:rounded-md file:border file:border-stone-200 file:bg-stone-50 file:px-3 file:py-1.5 file:text-sm" />
            </Field>
            {archivos.length > 0 && <p className="mt-1 text-xs text-stone-500">{archivos.length} correo(s) seleccionado(s).</p>}
          </div>
        </div>
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {error}
          </p>
        )}
        <button type="submit" disabled={enviando || archivos.length === 0} className="inline-flex items-center gap-2 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50">
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <MailPlus className="h-4 w-4" aria-hidden />}
          {enviando ? "Capturando…" : "Capturar y radicar"}
        </button>
      </form>

      {filas && (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-soft">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
              <tr><th className="px-4 py-2">Archivo</th><th className="px-4 py-2">Resultado</th><th className="px-4 py-2">Radicado</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filas.map((f, i) => (
                <tr key={i}>
                  <td className="px-4 py-2 text-stone-700">{f.archivo}</td>
                  <td className="px-4 py-2">
                    {f.estado === "CAPTURADO" && <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden /> Radicado</span>}
                    {f.estado === "REPETIDO" && <span className="inline-flex items-center gap-1 text-amber-700"><Copy className="h-4 w-4" aria-hidden /> Ya estaba registrado</span>}
                    {f.estado === "ERROR" && <span className="inline-flex items-center gap-1 text-red-700"><CircleAlert className="h-4 w-4" aria-hidden /> {f.mensaje}</span>}
                  </td>
                  <td className="px-4 py-2">{f.comunicacionId ? <Link href={`/correspondencia/${f.comunicacionId}`} className="font-medium text-cdmb-700 hover:underline">{f.radicado}</Link> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
