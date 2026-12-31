import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Download, MapPinOff, RefreshCw } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed } from "@/lib/red-monitoreo-datos";
import { esRed, parametroDe, REDES } from "@/lib/red-monitoreo";
import { CARPETA_RED, carpetaActualizada } from "@/lib/red-monitoreo-carpeta";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { codigoPunto } from "@/lib/red-monitoreo-rios";
import { resumenRechazos } from "@/lib/red-monitoreo-rechazos";
import { corridasRecientes, enCurso, HORA_DIARIA } from "@/lib/red-monitoreo-sincronizacion";
import { AyudaCampo } from "@/components/Field";
import { Chip } from "@/components/tablero";
import { FICHA_SINCRONIZACION, FICHAS_SINCRONIZACION } from "@/lib/red-monitoreo-fichas";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Icono } from "@/components/red-monitoreo/iconos";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { plural } from "@/lib/red-monitoreo-formato";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Sincronización de la red de monitoreo — CDMB" };

const momento = (d: Date) => d.toLocaleString("es-CO", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
const dia = (f: string) => new Date(`${f}T00:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function SincronizacionRedPage() {
  const { sincroniza } = await accesoRedMonitoreo();
  if (!sincroniza) redirect("/red-monitoreo");
  const [corridas, rechazos, carpeta, catalogo] = await Promise.all([corridasRecientes(15), resumenRechazos(), carpetaActualizada(), catalogoRed()]);
  const conDatos = new Set(catalogo.series.map((s) => s.estacionId));
  const fueraDeMapa = catalogo.estaciones.filter((e) => conDatos.has(e.id) && !municipioEstacion(e));
  const porUbicar = ([["Sin coordenadas", true], ["Fuera de los 13 municipios", false]] as const)
    .map(([motivo, sin]) => ({ motivo, puntos: fueraDeMapa.filter((e) => (e.latitud === null || e.longitud === null) === sin) }))
    .filter((x) => x.puntos.length > 0);
  const totalRechazos = rechazos.reduce((s, r) => s + r.cuantos, 0);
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
      <TituloVista titulo="Sincronización" muestra={FICHA_SINCRONIZACION} />
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-stone-200 bg-white px-5 py-4">
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <div>
            <dt className="text-xs text-stone-500">Última actualización</dt>
            <dd className="font-semibold text-stone-900">{ultima?.terminadoEn ? momento(ultima.terminadoEn) : "Sin registros"}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-stone-500">
              Programación
              <AyudaCampo texto="Copia de la base institucional las estaciones y los datos de los últimos 120 días. Las solicitudes manuales inician en un plazo de diez minutos." />
            </dt>
            <dd className="font-semibold text-stone-900">Diaria, {HORA_DIARIA}:00 a. m.</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-stone-500">
              Copia en el NAS
              <AyudaCampo texto={`Carpeta documentos/${CARPETA_RED}, con los datos y metadatos de cada red. Se actualiza al terminar cada sincronización.`} />
            </dt>
            <dd className="font-semibold text-stone-900">{carpeta ? momento(carpeta) : "Sin registros"}</dd>
          </div>
        </dl>
        <form action="/api/red-monitoreo/sincronizar" method="post">
          <button disabled={activa} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:cursor-not-allowed disabled:bg-stone-300">
            <RefreshCw className="h-4 w-4" aria-hidden />
            Sincronizar ahora
          </button>
        </form>
      </section>
      <section className="overflow-x-auto rounded-md border border-stone-200 bg-white">
        <div className="border-b border-stone-200 px-5 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900"><Icono de="Sincronizaciones" className="h-5 w-5 text-cdmb-600" />Sincronizaciones</h2>
          <p className="text-xs text-stone-600">{FICHAS_SINCRONIZACION.corridas}</p>
        </div>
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
                  <td className="px-4 py-2 text-stone-700">{c.solicitadoPor ?? "Servidor de datos"}</td>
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
      </section>

      <section className="rounded-md border border-stone-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-3">
          <div className="min-w-60 flex-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900"><Icono de="Datos rechazados" className="h-5 w-5 text-cdmb-600" />Datos rechazados</h2>
            <p className="text-xs text-stone-600">{FICHAS_SINCRONIZACION.rechazos}</p>
            <p className="mt-1 text-xs text-stone-500">{totalRechazos.toLocaleString("es-CO")} registros</p>
          </div>
          {totalRechazos > 0 && (
            <a href="/api/red-monitoreo/rechazados" className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
              <Download className="h-4 w-4" aria-hidden />
              Descargar detalle (CSV)
            </a>
          )}
        </div>
        {rechazos.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-stone-600">Sin datos rechazados.</p>
        ) : (
          <Extenso total={plural(rechazos.length, "grupo", "grupos")}>
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-xs text-stone-500">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Estación</th>
                  <th scope="col" className="px-4 py-2 font-medium">Parámetro</th>
                  <th scope="col" className="px-4 py-2 font-medium">Motivo</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Registros</th>
                  <th scope="col" className="px-4 py-2 font-medium">Desde</th>
                  <th scope="col" className="px-4 py-2 font-medium">Hasta</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Valor más reciente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rechazos.map((r) => {
                  const [red, codigo] = r.estacionId.split(":");
                  return (
                    <tr key={`${r.estacionId}|${r.parametro}|${r.motivo}`}>
                      <td className="px-4 py-2 text-stone-800">
                        {r.estacion ?? `Código ${codigo}`}
                        <span className="block text-xs text-stone-500">{esRed(red) ? REDES[red].nombre : red}</span>
                      </td>
                      <td className="px-4 py-2 text-stone-700">{parametroDe(red, r.parametro)?.nombre ?? r.parametro}</td>
                      <td className="px-4 py-2 text-stone-700">{r.motivo}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.cuantos.toLocaleString("es-CO")}</td>
                      <td className="whitespace-nowrap px-4 py-2 tabular-nums">{dia(r.desde)}</td>
                      <td className="whitespace-nowrap px-4 py-2 tabular-nums">{dia(r.hasta)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.ejemplo ? r.ejemplo.replace(".", ",") : "Vacío"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Extenso>
        )}
      </section>
      {porUbicar.length > 0 && (
        <section className="rounded-md border border-stone-200 bg-white">
          <div className="border-b border-stone-200 px-5 py-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900"><MapPinOff className="h-5 w-5 text-cdmb-600" aria-hidden />Puntos sin ubicación en los mapas</h2>
            <p className="text-xs text-stone-600">{FICHAS_SINCRONIZACION.ubicacion}</p>
          </div>
          {porUbicar.map(({ motivo, puntos }) => (
            <div key={motivo} className="px-5 py-3">
              <h3 className="text-sm font-semibold text-stone-900">{motivo}: {puntos.length}</h3>
              <ul className="mt-1 columns-1 gap-x-8 text-xs leading-6 text-stone-700 sm:columns-2 lg:columns-3">
                {puntos.map((e) => <li key={e.id} className="break-inside-avoid">{e.red === "MDC" && !e.nombre.includes(codigoPunto(e.codigo)) && `${codigoPunto(e.codigo)} `}{e.nombre}</li>)}
              </ul>
            </div>
          ))}
        </section>
      )}
      <OrigenDatos partes={[["Sincronización", ORIGEN.sincronizacion()]]} nota="En el SIC, los datos quedan en MonitoreoDato y MonitoreoEstacion; cada copia, en MonitoreoSincronizacion, y lo que no se cargó, en MonitoreoRechazo." />
    </div>
  );
}
