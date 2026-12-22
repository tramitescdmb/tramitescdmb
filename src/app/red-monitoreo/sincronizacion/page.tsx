import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { corridasRecientes, enCurso, HORA_DIARIA } from "@/lib/red-monitoreo-sincronizacion";
import { AyudaCampo } from "@/components/Field";
import { Chip } from "@/components/tablero";

export const metadata: Metadata = { title: "Sincronización de la red de monitoreo — CDMB" };

const momento = (d: Date) => d.toLocaleString("es-CO", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });

export default async function SincronizacionRedPage() {
  const { sincroniza } = await accesoRedMonitoreo();
  if (!sincroniza) redirect("/red-monitoreo");
  const corridas = await corridasRecientes(15);
  const ahora = new Date();
  const estado = (c: (typeof corridas)[number]) => {
    if (c.error) return { texto: "Con error", tono: "rojo" } as const;
    if (c.terminadoEn) return { texto: "Terminada", tono: "verde" } as const;
    if (!c.iniciadoEn) return { texto: "En espera", tono: "cielo" } as const;
    return enCurso(c, ahora) ? ({ texto: "En curso", tono: "cielo" } as const) : ({ texto: "Interrumpida", tono: "rojo" } as const);
  };
  const activa = corridas.some((c) => enCurso(c, ahora) || (!c.iniciadoEn && !c.terminadoEn));
  const ultima = corridas.find((c) => c.terminadoEn && !c.error);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-stone-900">Sincronización</h1>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-stone-200 bg-white px-5 py-4">
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <div>
            <dt className="text-xs text-stone-500">Última actualización</dt>
            <dd className="font-semibold text-stone-900">{ultima?.terminadoEn ? momento(ultima.terminadoEn) : "Sin registros"}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-stone-500">
              Programación
              <AyudaCampo texto="Copia de Oracle las estaciones y los datos de los últimos 120 días. Las solicitudes manuales inician en un plazo de diez minutos." />
            </dt>
            <dd className="font-semibold text-stone-900">Diaria, {HORA_DIARIA}:00 a. m.</dd>
          </div>
        </dl>
        <form action="/api/red-monitoreo/sincronizar" method="post">
          <button disabled={activa} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700 disabled:cursor-not-allowed disabled:bg-stone-300">
            <RefreshCw className="h-4 w-4" aria-hidden />
            Sincronizar ahora
          </button>
        </form>
      </section>
      <div className="overflow-x-auto rounded-md border border-stone-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">Fecha</th>
              <th scope="col" className="px-4 py-2 font-medium">Origen</th>
              <th scope="col" className="px-4 py-2 font-medium">Estado</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Estaciones</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Datos</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Rechazados</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {corridas.map((c) => {
              const e = estado(c);
              return (
                <tr key={c.id}>
                  <td className="whitespace-nowrap px-4 py-2 text-stone-800">{momento(c.iniciadoEn ?? c.solicitadoEn)}</td>
                  <td className="px-4 py-2 text-stone-700">{c.solicitadoPor ?? "Servidor de Oracle"}</td>
                  <td className="px-4 py-2">
                    <Chip tono={e.tono}>{e.texto}</Chip>
                    {c.error && <span className="mt-1 block max-w-md text-xs text-stone-600">{c.error}</span>}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.estaciones.toLocaleString("es-CO")}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.datos.toLocaleString("es-CO")}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.rechazados.toLocaleString("es-CO")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {corridas.length === 0 && <p className="px-4 py-10 text-center text-sm text-stone-600">Sin registros.</p>}
      </div>
    </div>
  );
}
