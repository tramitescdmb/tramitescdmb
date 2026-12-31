import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed, direccionRed, filtrosDe, leerConsulta, serieConsulta, seriesDeEstacion } from "@/lib/red-monitoreo-datos";
import { FICHA_CONSULTA, FICHAS_CONSULTA } from "@/lib/red-monitoreo-fichas";
import { comentarioConsulta, nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { cambioAnual, resumirPeriodo } from "@/lib/red-monitoreo-resumen";
import { diaRepresentativo, diasEntre, nombreConUnidad, NOTAS_SERIE, REDES, tieneIca } from "@/lib/red-monitoreo";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { resultadoComentario } from "@/components/red-monitoreo/Comentario";
import { GraficaSerie } from "@/components/red-monitoreo/GraficaSerie";
import { ExplicacionParametro } from "@/components/red-monitoreo/ExplicacionParametro";
import { PorPartes } from "@/components/red-monitoreo/PorPartes";
import { TarjetaTablero } from "@/components/tablero";
import { MapaEstaciones } from "@/components/red-monitoreo/MapaEstaciones";
import { TablaIca } from "@/components/red-monitoreo/TablaIca";
import { SeriesRepetidas } from "@/components/red-monitoreo/SeriesRepetidas";
import { repetidasDe } from "@/lib/red-monitoreo-calidad";
import { MarcoRed } from "@/components/red-monitoreo/Marco";
import { BotonConsultar, CoberturaPeriodo, SelectorConDatos } from "@/components/red-monitoreo/Cobertura";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { Descargas } from "@/components/red-monitoreo/Descargas";
import { EncabezadoInforme } from "@/components/red-monitoreo/EncabezadoInforme";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";
import { Icono } from "@/components/red-monitoreo/iconos";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { plural } from "@/lib/red-monitoreo-formato";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = {
  title: "Red de monitoreo — CDMB",
  description: "Consulta de calidad del aire, corrientes hídricas e hidrometeorología de la jurisdicción de la CDMB.",
};

/** Una muestra de agua trae pocos resultados por punto: caben todos. Un dato diario pesa más. */
const MAX_GRAFICAS = { muestreo: 150, diario: 24 };
const MAX_IMPRESAS = 12;
const MAX_DIAS_ICA = 31;
const TARJETA = "rounded-2xl border border-stone-200 bg-white shadow-soft";

const fechaLarga = (f: string, timeZone = "UTC") => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone });

export default async function RedMonitoreoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { puede, descarga, esAdmin } = await accesoRedMonitoreo();
  if (!puede) return null;

  const c = await leerConsulta(await searchParams, esAdmin);
  const [{ series: disponibles, actualizado }, series, resumen] = await Promise.all([catalogoRed(), serieConsulta(c), resumirPeriodo(c)]);
  const [cambios, repetidas] = await Promise.all([cambioAnual(c, resumen), c.red === "AIRE" ? repetidasDe(c, [c.parametro.codigo], c.elegidas.map((e) => e.id)) : []]);
  const periodo = c.clave === "todo" ? c.limites : { desde: c.desde, hasta: c.hasta };
  const cubiertas = await coberturaRed(c.red, periodo);
  const unidad = c.parametro.unidad ?? "unidad por confirmar";
  const consultadas = c.elegidas;
  const conDatos = consultadas.filter((e) => series.has(e.id));
  const limite = c.porMes ? undefined : c.parametro.limite;
  const muestreo = c.red === "MDC" || c.parametro.codigo === "CAUDAL";
  const graficas = conDatos.slice(0, muestreo ? MAX_GRAFICAS.muestreo : MAX_GRAFICAS.diario);
  const filtros = filtrosDe(c);
  const nombres = new Map(c.estaciones.map((e) => [e.id, nombreCorto(e)]));
  const alcance = new Map(disponibles.filter((s) => s.parametro === c.parametro.codigo).map((s) => [s.estacionId, [s.desde.slice(0, 4), s.hasta.slice(0, 4)]]));
  const anios = (id: string) => [...new Set(alcance.get(id))].join(" a ");
  const comentario = comentarioConsulta({
    p: c.parametro,
    rango: c,
    muestreo,
    resumen,
    cambios,
    nombre: (id) => nombres.get(id) ?? id,
  });
  const acumulado = c.parametro.acumulado === true;
  const medida = muestreo ? "resultado por muestreo" : c.porMes ? (acumulado ? "total mensual" : c.parametro.exposicion ? `promedio mensual de los máximos diarios de ${c.parametro.exposicion}` : "promedio mensual") : acumulado ? "total diario" : c.parametro.exposicion ? `máximo diario de ${c.parametro.exposicion}` : "promedio diario";
  const puntosMapa = consultadas
    .filter((e) => e.latitud !== null && e.longitud !== null)
    .map((e) => ({
      id: e.id,
      nombre: e.nombre,
      parametro: c.parametro.codigo,
      lat: e.latitud!,
      lon: e.longitud!,
      href: `/red-monitoreo?${direccionRed({ ...filtros, estacion: e.id })}`,
      elegida: e.id === c.estacion?.id,
    }));

  return (
    <MarcoRed vista="/red-monitoreo" red={c.red} muestra={FICHA_CONSULTA[c.red]} acciones={<Descargas consulta={c} descarga={descarga} />}>
      <CoberturaPeriodo key={direccionRed(filtros)} red={c.red} inicial={cubiertas} periodo={periodo} parametros={[c.parametro.codigo]}>
        <form action="/red-monitoreo" className={`grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1.3fr)_minmax(0,0.8fr)] print:hidden ${TARJETA}`}>
          <input type="hidden" name="red" value={c.red} />
          <CampoPeriodo desde={c.desde} hasta={c.hasta} clave={c.clave} disponible={c.disponible ?? { desde: c.desde, hasta: c.hasta }} limites={c.limites} meses={c.meses} />
          <SelectorConDatos name="parametro" rotulo="Parámetro" defecto={c.parametro.codigo} opciones={c.parametros.map((p) => ({ valor: p.codigo, nombre: p.nombre, parametros: [p.codigo] }))} />
          <SelectorEstaciones opciones={c.estacionesRed.map(({ id, nombre, municipio }) => ({ id, nombre, municipio, nota: anios(id) }))} elegidas={filtros.estacion} />
          <BotonConsultar />
          <ExplicacionParametro red={c.red} parametro={c.parametro.codigo} />
        </form>
      </CoberturaPeriodo>

      <EncabezadoInforme consulta={c} />
      <h2 className="sr-only">{c.parametro.nombre}</h2>
      <p className="text-xs text-stone-600">
        {consultadas.length === 1 ? consultadas[0].nombre : `${conDatos.length.toLocaleString("es-CO")} de ${consultadas.length.toLocaleString("es-CO")} estaciones tienen datos en el periodo`}. Fuente: {REDES[c.red].fuente}.{actualizado ? ` Actualizado: ${fechaLarga(actualizado, "America/Bogota")}.` : ""}
      </p>

      {graficas.length === 0 && (
        <p className={`px-4 py-10 text-center text-sm text-stone-600 ${TARJETA}`}>
          Sin datos en el periodo.{c.disponible ? ` Datos desde el ${fechaLarga(c.disponible.desde)}. Último dato: ${fechaLarga(c.disponible.hasta)}.` : ""}
        </p>
      )}
      <TarjetaTablero icon={MapPin} titulo="Ubicación en el mapa" detalle={FICHAS_CONSULTA.ubicacion} className="print:hidden">
        <MapaEstaciones puntos={puntosMapa} alto="h-[32rem]" jurisdiccion />
        {puntosMapa.length < consultadas.length && <p className="mt-2 text-xs text-stone-500">Sin ubicación registrada: {consultadas.length - puntosMapa.length}</p>}
      </TarjetaTablero>
      <UnoALaVez
        rotulo="Resultados de la consulta"
        resultados={[
          ...(graficas.length > 0 ? [{ nombre: "Gráficas por estación", icono: "Lectura de la gráfica", contenido: (
            <div className="space-y-4">
        <p className="text-sm text-stone-700">
          <strong className="font-semibold text-stone-900">{nombreConUnidad(c.parametro)}.</strong> {muestreo ? "Cada punto es el resultado de una muestra." : `Cada punto es el ${medida}.`} {c.porMes ? FICHAS_CONSULTA.porMes : ""}
        </p>
        <PorPartes rotulo="Estación" impresas={MAX_IMPRESAS} partes={graficas.map((e) => {
            const puntos = series.get(e.id)!;
            const parciales = puntos.filter((p) => !diaRepresentativo(p.horas)).length;
            return { nombre: e.nombre, contenido: (
              <article className={`h-full break-inside-avoid p-4 ${TARJETA}`}>
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"><Icono de="Estación" className="h-4 w-4 text-cdmb-600" />{e.nombre}</h3>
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
                {parciales > 0 && <p className="text-xs text-stone-500">Días con menos de 18 horas válidas: {parciales}</p>}
              </article>
            ) };
          })} />
      {limite && (
        <p className="flex items-center gap-2 text-xs text-stone-600">
          <span className="h-0.5 w-6 flex-none bg-[#d03b3b] [print-color-adjust:exact]" aria-hidden />
          {limite.texto}: {limite.valor.toLocaleString("es-CO")} {unidad}
        </p>
      )}
      <SeriesRepetidas series={repetidas} nombre={(id) => nombres.get(id) ?? id} completas={descarga} />
      {conDatos.length > graficas.length && (
        <p className="text-sm text-stone-600">
          Gráficas de {graficas.length} de {conDatos.length} estaciones con datos. Para ver otra, elíjala en «Estaciones»{descarga ? "; el CSV contiene todas las filas" : ""}.
        </p>
      )}
            </div>
          ) }] : []),
          ...(graficas.length > 0 ? resultadoComentario(comentario) : []),
          ...(tieneIca(c.parametro.codigo) && graficas.length > 0 && diasEntre(c.desde, c.hasta) <= MAX_DIAS_ICA ? [{ nombre: "ICA del aire por día", icono: "Índice de calidad del aire", contenido: (
            <TablaIca parametro={c.parametro.codigo} estaciones={conDatos} series={series} desde={c.desde} hasta={c.hasta} />
          ) }] : []),
          c.estacion ? {
            nombre: "Ficha de la estación", contenido: (
          <div className="print:hidden">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900"><Icono de="Ficha de la estación" className="h-5 w-5 text-cdmb-600" />Ficha de la estación</h2>
            <p className="mb-2 text-xs text-stone-600">{FICHAS_CONSULTA.ficha}</p>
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
                        <Link prefetch={false} href={`/red-monitoreo?${direccionRed({ red: c.red, parametro: s.parametro, estacion: s.estacionId })}`} className="text-cdmb-700 hover:underline">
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
            ),
          } : {
            nombre: "Lista de estaciones", icono: "Estaciones", contenido: (
          <div className="print:hidden">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900"><Icono de="Estaciones" className="h-5 w-5 text-cdmb-600" />Estaciones ({c.estaciones.length.toLocaleString("es-CO")})</h2>
            <p className="mb-2 text-xs text-stone-600">{FICHAS_CONSULTA.estaciones}</p>
            <Extenso className={`overflow-hidden ${TARJETA}`} total={plural(c.estaciones.length, "estación", "estaciones")}>
            <ul className="grid text-sm md:grid-cols-2">
              {c.estaciones.map((e, i) => (
                <li key={e.id}>
                  <Link prefetch={false} href={`/red-monitoreo?${direccionRed({ ...filtros, estacion: e.id })}`} className="flex h-full justify-between gap-3 border-b border-stone-100 px-4 py-2 hover:bg-stone-50">
                    <span className="flex gap-2 font-medium text-stone-900">
                      <span className="w-7 flex-none text-right font-normal tabular-nums text-stone-500">{i + 1}</span>
                      {e.nombre}
                    </span>
                    <span className="flex-none text-right text-stone-500">
                      {e.municipio ?? e.tipo}
                      <span className="block text-xs tabular-nums">{anios(e.id)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            </Extenso>
          </div>
            ),
          },
        ]}
      />
      <OrigenDatos
        partes={[
          ["Ubicación en el mapa", ORIGEN.ubicacion(c.red)],
          graficas.length > 0 && ["Gráficas por estación", ORIGEN.grafica(c.parametro, c.porMes)],
          graficas.length > 0 && ["Datos técnicos", ORIGEN.tecnicosConsulta(c.parametro, muestreo)],
          tieneIca(c.parametro.codigo) && graficas.length > 0 && diasEntre(c.desde, c.hasta) <= MAX_DIAS_ICA && ["ICA del aire por día", ORIGEN.icaDiario(c.parametro)],
          [c.estacion ? "Ficha de la estación" : "Lista de estaciones", ORIGEN.estaciones(c.red)],
        ]}
      />
    </MarcoRed>
  );
}
