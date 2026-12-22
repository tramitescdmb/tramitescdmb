import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Download } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed, leerConsulta, serieConsulta, seriesDeEstacion } from "@/lib/red-monitoreo-datos";
import { diaRepresentativo, diasEntre, NOTAS_SERIE, REDES, tieneIca, type Red } from "@/lib/red-monitoreo";
import { GraficaSerie } from "@/components/red-monitoreo/GraficaSerie";
import { MapaEstaciones } from "@/components/red-monitoreo/MapaEstaciones";
import { TablaIca } from "@/components/red-monitoreo/TablaIca";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";

export const metadata: Metadata = {
  title: "Red de monitoreo — CDMB",
  description: "Consulta de calidad del aire, corrientes hídricas e hidrometeorología de la jurisdicción de la CDMB.",
};

const MAX_GRAFICAS = 12;
const MAX_DIAS_ICA = 31;
const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const TARJETA = "rounded-2xl border border-stone-200 bg-white shadow-soft";

const fechaLarga = (f: string, timeZone = "UTC") => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone });

function direccion(q: Record<string, string | undefined>) {
  return new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => Boolean(e[1]))).toString();
}

export default async function RedMonitoreoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { abierto, esAdmin } = await accesoRedMonitoreo();
  if (!abierto && !esAdmin) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-semibold text-stone-900">Consulta en preparación</h1>
        <p className="mt-2 text-sm text-stone-600">Los datos de la red de monitoreo de la CDMB estarán disponibles aquí próximamente.</p>
      </div>
    );
  }

  const c = await leerConsulta(await searchParams, esAdmin);
  const [{ series: disponibles, actualizado }, series] = await Promise.all([catalogoRed(), serieConsulta(c)]);
  const unidad = c.parametro.unidad ?? "unidad por confirmar";
  const consultadas = c.estacion ? [c.estacion] : c.estaciones;
  const conDatos = consultadas.filter((e) => series.has(e.id));
  const graficas = conDatos.slice(0, MAX_GRAFICAS);
  const limite = c.porMes ? undefined : c.parametro.limite;
  const muestreo = c.red === "MDC" || c.parametro.codigo === "CAUDAL";
  const comun = { red: c.red, parametro: c.parametro.codigo, desde: c.desde, hasta: c.hasta };
  const consulta = direccion({ ...comun, estacion: c.estacion?.id });
  const acumulado = c.parametro.acumulado === true;
  const medida = muestreo ? "resultado por muestreo" : c.porMes ? (acumulado ? "total mensual" : "promedio mensual") : acumulado ? "total diario" : "promedio diario";
  const puntosMapa = consultadas
    .filter((e) => e.latitud !== null && e.longitud !== null)
    .map((e) => ({
      id: e.id,
      nombre: e.nombre,
      detalle: [e.tipo, e.municipio].filter(Boolean).join(" · "),
      lat: e.latitud!,
      lon: e.longitud!,
      href: `/red-monitoreo?${direccion({ ...comun, estacion: e.id })}`,
      elegida: e.id === c.estacion?.id,
    }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-stone-900">
            <Activity className="h-6 w-6 text-cdmb-600" aria-hidden />
            Red de monitoreo
          </h1>
          <p className="mt-1 text-sm text-stone-600">Calidad del aire, corrientes hídricas e hidrometeorología de la jurisdicción de la CDMB.</p>
        </div>
        {esAdmin && (
          <Link prefetch={false} href="/" className="text-sm font-medium text-cdmb-700 hover:underline print:hidden">
            Volver al SIC
          </Link>
        )}
      </header>

      {!abierto && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 print:hidden" role="status">
          Vista previa: la consulta pública está apagada en Administración → Módulos.
        </p>
      )}

      <nav className="flex flex-wrap gap-1 border-b border-stone-200 print:hidden" aria-label="Redes">
        {(Object.keys(REDES) as Red[]).map((r) => (
          <Link
            key={r}
            prefetch={false}
            href={`/red-monitoreo?red=${r}`}
            aria-current={r === c.red ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${r === c.red ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
          >
            {REDES[r].nombre}
          </Link>
        ))}
      </nav>

      <form key={consulta} action="/red-monitoreo" className={`grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5 print:hidden ${TARJETA}`}>
        <input type="hidden" name="red" value={c.red} />
        <label className="text-xs font-medium text-stone-600">
          Parámetro
          <select name="parametro" defaultValue={c.parametro.codigo} className={CAMPO}>
            {c.parametros.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-600">
          Estación
          <select name="estacion" defaultValue={c.estacion?.id ?? ""} className={CAMPO}>
            <option value="">Todas</option>
            {c.estaciones.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-600">
          Desde
          <input type="date" name="desde" defaultValue={c.desde} className={CAMPO} />
        </label>
        <label className="text-xs font-medium text-stone-600">
          Hasta
          <input type="date" name="hasta" defaultValue={c.hasta} className={CAMPO} />
        </label>
        <button type="submit" className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">
          Consultar
        </button>
      </form>

      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-stone-900">{c.parametro.nombre}</h2>
          <p className="text-sm text-stone-600">
            {fechaLarga(c.desde)} a {fechaLarga(c.hasta)} · {medida} ({unidad}){c.porMes ? ", solo meses con datos en al menos el 75 % de los días" : ""}
          </p>
          <p className="text-xs text-stone-500">
            Fuente: {REDES[c.red].fuente}.{c.ultimoDato ? ` Último dato: ${fechaLarga(c.ultimoDato)}.` : ""}
            {actualizado ? ` Actualizado: ${fechaLarga(actualizado, "America/Bogota")}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <a
            href={`/api/red-monitoreo/datos?${consulta}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            <Download className="h-4 w-4" aria-hidden />
            Descargar datos (CSV para Excel)
          </a>
          <BotonImprimir />
        </div>
      </section>

      {graficas.length === 0 ? (
        <p className={`px-4 py-10 text-center text-sm text-stone-600 ${TARJETA}`}>
          No hay datos en este periodo.{c.ultimoDato ? ` El más reciente es del ${fechaLarga(c.ultimoDato)}.` : ""}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
          {graficas.map((e) => {
            const puntos = series.get(e.id)!;
            const parciales = puntos.filter((p) => !diaRepresentativo(p.horas)).length;
            return (
              <article key={e.id} className={`break-inside-avoid p-4 ${TARJETA} ${graficas.length === 1 ? "md:col-span-2" : ""}`}>
                <h3 className="text-sm font-semibold text-stone-900">{e.nombre}</h3>
                <p className="mb-1 text-xs text-stone-500">
                  {c.parametro.nombre}, {unidad}
                </p>
                <GraficaSerie
                  puntos={puntos}
                  titulo={`${c.parametro.nombre} en ${e.nombre}`}
                  unidad={unidad}
                  desde={c.desde}
                  hasta={c.hasta}
                  porMes={c.porMes}
                  continua={!muestreo}
                  limite={limite?.valor}
                />
                {NOTAS_SERIE[`${e.id}|${c.parametro.codigo}`] && <p className="text-xs text-stone-500">{NOTAS_SERIE[`${e.id}|${c.parametro.codigo}`]}</p>}
                {parciales > 0 && <p className="text-xs text-stone-500">{parciales === 1 ? "Un día tiene" : `${parciales} días tienen`} menos de 18 horas válidas.</p>}
              </article>
            );
          })}
        </div>
      )}
      {limite && graficas.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-stone-600">
          <span className="h-0.5 w-6 flex-none bg-[#d03b3b] [print-color-adjust:exact]" aria-hidden />
          {limite.texto}: {limite.valor} {unidad}
        </p>
      )}
      {conDatos.length > MAX_GRAFICAS && (
        <p className="text-sm text-stone-600">
          Se muestran {MAX_GRAFICAS} de {conDatos.length} estaciones con datos. Las demás se consultan en el filtro o en el mapa.
        </p>
      )}

      {tieneIca(c.parametro.codigo) && graficas.length > 0 && diasEntre(c.desde, c.hasta) <= MAX_DIAS_ICA && (
        <TablaIca parametro={c.parametro.codigo} estaciones={conDatos} series={series} desde={c.desde} hasta={c.hasta} />
      )}

      <section className="grid gap-4 lg:grid-cols-2 print:hidden">
        <div>
          <h2 className="mb-2 text-base font-semibold text-stone-900">Ubicación</h2>
          <MapaEstaciones puntos={puntosMapa} />
          {puntosMapa.length < consultadas.length && <p className="mt-1 text-xs text-stone-500">{consultadas.length - puntosMapa.length} sin ubicación registrada.</p>}
        </div>
        {c.estacion ? (
          <div>
            <h2 className="mb-2 text-base font-semibold text-stone-900">Ficha de la estación</h2>
            <div className={`p-4 text-sm ${TARJETA}`}>
              <p className="font-semibold text-stone-900">{c.estacion.nombre}</p>
              <p className="text-stone-600">{[c.estacion.tipo, c.estacion.municipio, `Código ${c.estacion.codigo}`].filter(Boolean).join(" · ")}</p>
              {c.estacion.latitud !== null && c.estacion.longitud !== null && (
                <p className="text-stone-600">
                  Latitud {c.estacion.latitud.toFixed(5)}, longitud {c.estacion.longitud.toFixed(5)}
                </p>
              )}
              <table className="mt-3 w-full text-left text-xs">
                <thead className="text-stone-500">
                  <tr>
                    <th scope="col" className="pb-1 font-medium">
                      Parámetro
                    </th>
                    <th scope="col" className="pb-1 font-medium">
                      Desde
                    </th>
                    <th scope="col" className="pb-1 font-medium">
                      Hasta
                    </th>
                    <th scope="col" className="pb-1 text-right font-medium">
                      Días con dato
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {seriesDeEstacion(disponibles, c.estacion, esAdmin).map((s) => (
                    <tr key={s.parametro} className="border-t border-stone-100">
                      <td className="py-1">
                        <Link prefetch={false} href={`/red-monitoreo?${direccion({ red: c.red, parametro: s.parametro, estacion: s.estacionId })}`} className="text-cdmb-700 hover:underline">
                          {s.definicion.nombre}
                        </Link>
                      </td>
                      <td className="py-1">{s.desde}</td>
                      <td className="py-1">{s.hasta}</td>
                      <td className="py-1 text-right">{s.registros.toLocaleString("es-CO")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div>
            <h2 className="mb-2 text-base font-semibold text-stone-900">Estaciones</h2>
            <ul className={`max-h-80 divide-y divide-stone-100 overflow-y-auto text-sm ${TARJETA}`}>
              {c.estaciones.map((e) => (
                <li key={e.id}>
                  <Link prefetch={false} href={`/red-monitoreo?${direccion({ ...comun, estacion: e.id })}`} className="flex justify-between gap-3 px-4 py-2 hover:bg-stone-50">
                    <span className="font-medium text-stone-900">{e.nombre}</span>
                    <span className="text-right text-stone-500">{e.municipio ?? e.tipo}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
