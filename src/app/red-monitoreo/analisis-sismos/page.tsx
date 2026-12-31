import type { Metadata } from "next";
import Link from "next/link";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { ORIGEN, TABLAS_OBSERVATORIO } from "@/lib/red-monitoreo-origen";
import { estacionesDe, nivelDe, PERIODOS, rangoSismos, sismosDe, fechaHora, type EnvioSismos, type Periodo } from "@/lib/red-monitoreo-sismos";
import {
  compararEstaciones, estacionesPorAnio, filtrarSismos, FILTROS_SISMOS, leerFiltrosSismos, porAnio, porEpicentro, porEstacion, porMagnitud, porNivel, porProfundidad, PROFUNDO,
  type ClaveFiltro, type Parte,
} from "@/lib/red-monitoreo-sismos-analisis";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { FiltroMunicipio } from "@/components/red-monitoreo/FiltroMunicipio";
import { FechasSismos } from "@/components/red-monitoreo/FechasSismos";
import { NivelSismo } from "@/components/red-monitoreo/TablaSismos";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { CuerpoOrigen, TablasBase } from "@/components/red-monitoreo/OrigenDatos";
import { Plegado } from "@/components/red-monitoreo/Plegado";

export const metadata: Metadata = { title: "Análisis de sismos — Red de monitoreo — CDMB" };

const RUTA = "/red-monitoreo/analisis-sismos";
const NIDO = "https://www2.sgc.gov.co/Noticias/Paginas/Que-es-el-Nido-Sismico-de-Bucaramanga.aspx";
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const dia = (d: string) => `${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;
const entero = (n: number) => n.toLocaleString("es-CO");
const decimal = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Una barra por grupo, con su número de sismos. */
function Barras({ partes }: { partes: Parte[] }) {
  const mayor = Math.max(1, ...partes.map((p) => p.total));
  return (
    <ul className="space-y-1.5">
      {partes.map((p) => (
        <li key={p.nombre} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2.5rem] items-center gap-2 text-[13px] sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_2.5rem]">
          <span className="leading-tight text-stone-800">{p.nombre}</span>
          <span className="block h-4 rounded-sm bg-stone-100"><span className="block h-full rounded-sm bg-cdmb-400 [print-color-adjust:exact]" style={{ width: p.total ? `${Math.max(2, (p.total / mayor) * 100)}%` : 0, ...(p.color ? { backgroundColor: p.color } : {}) }} /></span>
          <span className="text-right font-semibold tabular-nums text-stone-900">{entero(p.total)}</span>
        </li>
      ))}
    </ul>
  );
}

async function Sustento() {
  const { verTablas } = await accesoRedMonitoreo();
  return (
    <Plegado opcional id="sustento" titulo={`Sustento técnico: ${verTablas ? "tablas, campos y fórmulas" : "datos y fórmulas"}`}>
      <div className="space-y-6">
        {verTablas && <TablasBase titulo="Tablas y campos de la base del observatorio" tablas={TABLAS_OBSERVATORIO} />}
        <CuerpoOrigen
          partes={[["Análisis", ORIGEN.sismosAnalisis()], ["Sismos", ORIGEN.sismos()], ["Movimiento del suelo", ORIGEN.sismosMovimiento()]]}
          nota="El catálogo del USGS publica solo una fracción de los sismos de menor magnitud; por esta razón, los conteos no incluyen todos los que ocurren. La comparación entre estaciones describe lo medido en el sitio de cada equipo, que depende del tipo de suelo y del sitio de instalación; no califica un barrio ni un municipio completo, y no predice sismos."
        />
      </div>
    </Plegado>
  );
}

export default async function AnalisisSismosPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const [envio, q] = await Promise.all([leerSismos(), searchParams]);
  const titulo = { titulo: "Análisis de sismos", muestra: "Caracterización de la actividad sísmica registrada por las estaciones de la jurisdicción." };
  if (!envio)
    return (
      <div className="space-y-4">
        <TituloVista {...titulo} />
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Aún no se han recibido los registros del observatorio.</p>
        <Sustento />
      </div>
    );
  return <Contenido envio={envio} q={q} titulo={titulo} descarga={acceso.descarga} />;
}

function Contenido({ envio, q, titulo, descarga }: { envio: EnvioSismos; q: Busqueda; titulo: { titulo: string; muestra: string }; descarga: boolean }) {
  // El análisis parte de todo lo registrado.
  const rango = rangoSismos({ ...q, periodo: q.periodo ?? "todo" }, envio);
  const todasEstaciones = estacionesDe(envio);
  const municipios = [...new Set(todasEstaciones.map((e) => e.municipio))].sort((a, b) => a.localeCompare(b, "es"));
  const municipio = municipios.find((m) => m === q.municipio) ?? null;
  const filtros = leerFiltrosSismos(q);
  const periodo = { inicio: rango.inicio, fin: rango.fin };
  const sismos = filtrarSismos(sismosDe(envio, todasEstaciones, { ...periodo, municipio, soloDentro: filtros.zona === "dentro" }), filtros);
  // La comparación entre estaciones necesita todas las de la jurisdicción, aunque se mire un municipio.
  const deTodas = filtrarSismos(sismosDe(envio, todasEstaciones, periodo), filtros);
  const estaciones = porEstacion(deTodas, todasEstaciones, compararEstaciones({ sismos: deTodas }, todasEstaciones)).filter((e) => !municipio || e.estacion.municipio === municipio);
  const fechas = rango.clave ? { periodo: rango.clave === "todo" ? null : rango.clave } : { desde: rango.desde, hasta: rango.hasta };
  const consulta = (extra: Record<string, string | null | undefined>) => {
    const p = new URLSearchParams(Object.entries(extra).flatMap(([k, v]) => (v ? [[k, v]] : [])));
    return p.size ? `?${p}` : "";
  };
  const enAnalisis = (cambios: Record<string, string | null>) => `${RUTA}${consulta({ ...fechas, municipio, ...filtros, ...cambios })}`;
  const lugar = municipio ?? "la jurisdicción";
  const cuando = rango.clave ? PERIODOS[rango.clave] : `Del ${dia(rango.desde)} al ${dia(rango.hasta)}`;
  const profundidad = porProfundidad(sismos);
  const magnitud = porMagnitud(sismos);
  const fuera = sismos.filter((s) => !s.epicentro).length;
  const muyProfundos = profundidad.at(-1)!.total;
  const comparadas = estaciones.filter((e) => e.veces !== null);
  const [primera] = comparadas;
  const anios = porAnio(sismos);
  const operaron = estacionesPorAnio(envio.sismos, new Set(todasEstaciones.map((e) => e.codigo)));
  const masEnUnMes = Math.max(1, ...anios.flatMap((a) => a.meses));
  const csv = descarga && sismos.length ? `/api/red-monitoreo/sismos${consulta({ ...(rango.clave === "todo" ? { periodo: "todo" } : fechas), municipio, ...filtros })}` : undefined;
  const enSismos = `/red-monitoreo/sismos${consulta({ ...(rango.clave === "todo" ? { periodo: "todo" } : rango.clave === "365" ? {} : fechas), municipio, zona: filtros.zona })}`;

  return (
    <div className="space-y-4">
      <TituloVista {...titulo} acciones={<BotonesDescarga csv={csv} />} />
      <FiltroMunicipio municipios={municipios} elegido={municipio} enlace={(m) => enAnalisis({ municipio: m })} />
      <FechasSismos ruta={RUTA} filtros={{ municipio, ...filtros }} desde={rango.desde} hasta={rango.hasta} clave={rango.clave} limites={rango.limites} rapidos={Object.entries(PERIODOS) as [Periodo, string][]} porDefecto="todo" />
      <div data-guia="parametros" className="flex flex-wrap gap-x-4 gap-y-2 print:hidden">
        {(Object.keys(FILTROS_SISMOS) as ClaveFiltro[]).map((k) => (
          <nav key={k} aria-label={FILTROS_SISMOS[k].rotulo} className="space-y-0.5">
            <p className="text-xs font-medium text-stone-600">{FILTROS_SISMOS[k].rotulo}</p>
            <div className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 bg-white p-1">
              {FILTROS_SISMOS[k].opciones.map(([valor, nombre]) => {
                const activo = (filtros[k] ?? "") === valor;
                return (
                  <Link key={nombre} prefetch={false} scroll={false} href={enAnalisis({ [k]: valor || null })} aria-current={activo ? "true" : undefined} className={`rounded px-2 py-1.5 text-[13px] font-medium ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
                    {nombre}
                  </Link>
                );
              })}
            </div>
          </nav>
        ))}
      </div>
      <p className="text-xs text-stone-600">
        {cuando}, con datos hasta el {fechaHora(envio.generado)}, hora de Colombia. <Link prefetch={false} href={enSismos} className="font-medium text-cdmb-700 hover:underline print:hidden">Ver la lista y el mapa en Sismos</Link>
      </p>

      {sismos.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-600">Sin sismos en {lugar} con lo elegido.</p>
      ) : (
        <>
          <Interpretacion
            lectura={{
              resultado: `En el periodo se registraron **${entero(sismos.length)}** sismos en las estaciones de ${lugar} o con epicentro allí; ${entero(fuera)} ${fuera === 1 ? "tiene" : "tienen"} el epicentro fuera de la jurisdicción y **${entero(muyProfundos)}** ${muyProfundos === 1 ? "se originó" : "se originaron"} a ${PROFUNDO} km de profundidad o más. La magnitud estuvo entre **${decimal(Math.min(...sismos.map((x) => x.magnitud)))}** y **${decimal(Math.max(...sismos.map((x) => x.magnitud)))}**.${primera && comparadas.length > 1 && !municipio && primera.veces! >= 1.2 ? ` Ante un mismo sismo, la estación con mayor movimiento del suelo fue **${primera.estacion.nombre}** (${primera.estacion.municipio}).` : ""}`,
              significado:
                muyProfundos * 2 >= sismos.length
                  ? `Por lo anterior, predomina la actividad originada a ${PROFUNDO} km de profundidad o más, compatible con el Nido Sísmico de Bucaramanga.`
                  : `Por lo anterior, predomina la actividad originada a menos de ${PROFUNDO} km de profundidad.`,
              seguimiento: "En consecuencia, se recomienda mantener la operación de las estaciones y comparar periodos con el mismo número de estaciones en servicio.",
            }}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <TarjetaTablero titulo="Distribución por profundidad" detalle="Kilómetros bajo la superficie, según el USGS.">
              <div data-guia="profundidad"><Barras partes={profundidad} /></div>
              <p className="mt-3 text-xs leading-relaxed text-stone-600">
                Debajo del municipio de Los Santos está el Nido Sísmico de Bucaramanga, una zona de actividad sísmica permanente, con sismos cercanos a los 150 km de profundidad (<a href={NIDO} target="_blank" rel="noopener noreferrer" className="font-medium text-cdmb-700 hover:underline">Servicio Geológico Colombiano</a>).
              </p>
            </TarjetaTablero>
            <TarjetaTablero titulo="Distribución por magnitud" detalle="Magnitud según el USGS. Expresa el tamaño del sismo y es la misma en todos los lugares. En esta zona el catálogo publica muy pocos de los sismos menores de 4,0 que ocurren.">
              <Barras partes={magnitud} />
            </TarjetaTablero>
            <TarjetaTablero titulo="Distribución por movimiento del suelo" detalle="Movimiento máximo de cada sismo en las estaciones, de menor a mayor. El nombre del nivel es una estimación con el dato del instrumento, no con reportes de personas.">
              <Barras partes={porNivel(sismos)} />
            </TarjetaTablero>
            <TarjetaTablero titulo="Distribución por municipio del epicentro" detalle="El epicentro es el punto de la superficie ubicado sobre el origen del sismo.">
              <Barras partes={porEpicentro(sismos)} />
            </TarjetaTablero>
          </div>

          <TarjetaTablero titulo="Comparación entre estaciones" sinRelleno detalle="«Con el mismo sismo» compara cada estación con el valor central (mediana) de todas, que equivale a 1, en sismos de 70 km o más distinguidos por tres estaciones o más.">
            <div data-guia="comparacion">
              <table className="w-full text-sm">
                <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                  <tr>{["Estación", "Sismos que distinguió", "Movimiento máximo", "Con el mismo sismo"].map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {estaciones.map((e) => (
                    <tr key={e.estacion.codigo}>
                      <th scope="row" className="px-3 py-1.5 text-left font-medium text-stone-900">{e.estacion.nombre} <span className="text-xs font-normal text-stone-500">{e.estacion.municipio}</span></th>
                      <td className="px-3 py-1.5 tabular-nums">{entero(e.sismos)}</td>
                      <td className="px-3 py-1.5">{e.pga === null ? <span className="text-xs text-stone-500">Ninguno</span> : <NivelSismo nivel={nivelDe(e.pga)} />}</td>
                      <td className="px-3 py-1.5">
                        {e.veces === null ? (
                          <span className="text-xs text-stone-500">Faltan sismos para comparar</span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <strong className="w-20 flex-none font-semibold tabular-nums text-stone-900">{decimal(e.veces)} veces</strong>
                            <span className="hidden h-3 w-40 rounded-sm bg-stone-100 md:block"><span className="block h-full rounded-sm bg-cdmb-400 [print-color-adjust:exact]" style={{ width: `${(e.veces / Math.max(...comparadas.map((c) => c.veces!))) * 100}%` }} /></span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TarjetaTablero>

          <TarjetaTablero titulo="Sismos por mes y por año" sinRelleno detalle="Número de sismos de cada mes, según los filtros elegidos. El primer y el último año pueden estar incompletos. Con menos estaciones en operación se distinguen menos sismos: la diferencia entre años no indica por sí sola más o menos actividad.">
            <div data-guia="anios">
              <table data-ancha className="w-full text-sm">
                <thead className="border-b border-stone-200 text-xs text-stone-600">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Año</th>
                    {MESES.map((m) => <th key={m} scope="col" className="hidden py-2 text-center font-medium lg:table-cell print:table-cell">{m}</th>)}
                    <th scope="col" className="px-2 py-2 text-left font-medium">Sismos</th>
                    <th scope="col" className="px-2 py-2 text-left font-medium">Estaciones con registro</th>
                    <th scope="col" className="px-2 py-2 text-left font-medium">Mayor magnitud</th>
                    <th scope="col" className="px-2 py-2 text-left font-medium">Movimiento máximo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {anios.map((a) => (
                    <tr key={a.anio}>
                      <th scope="row" className="px-3 py-1.5 text-left font-medium text-stone-900">{a.anio}</th>
                      {a.meses.map((n, i) => (
                        <td key={MESES[i]} title={`${MESES[i]} ${a.anio}: ${n}`} className="hidden border-l border-white py-1.5 text-center tabular-nums lg:table-cell print:table-cell [print-color-adjust:exact]" style={n ? { backgroundColor: `rgba(95,189,152,${0.12 + 0.68 * (n / masEnUnMes)})` } : undefined}>{n || ""}</td>
                      ))}
                      <td className="px-2 py-1.5 font-semibold tabular-nums">{entero(a.total)}</td>
                      <td className="px-2 py-1.5 tabular-nums">{operaron.get(a.anio) ?? 0}</td>
                      <td className="px-2 py-1.5 tabular-nums">{decimal(a.magnitud)}</td>
                      <td className="px-2 py-1.5"><NivelSismo nivel={a.pga === null ? null : nivelDe(a.pga)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TarjetaTablero>
        </>
      )}

      <Sustento />
    </div>
  );
}
