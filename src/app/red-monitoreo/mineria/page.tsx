import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDown, ArrowUp, CalendarDays, CloudRain, Droplets, FlaskConical, Gauge, GitCompare, MapPin, Microscope, Search, ThermometerSun, TrendingUp, TriangleAlert, Wind } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed, direccionRed, disponibilidad, leerConsulta, type Busqueda, type Consulta } from "@/lib/red-monitoreo-datos";
import { leerPeriodo, NOTAS_SERIE, sumarDias } from "@/lib/red-monitoreo";
import { aniosPorEstacion, compararEstaciones, esContinua, minarEstacion, minarRed } from "@/lib/red-monitoreo-analisis";
import { CATEGORIAS_AGUA, DIAS_SEMANA, GRUPOS_ESTACIONES, leerTendencia, MESES, numero, resumen } from "@/lib/red-monitoreo-estadistica";
import {
  lecturaAnual,
  lecturaAportes,
  lecturaAsociaciones,
  lecturaAtipicos,
  lecturaCalendario,
  lecturaCategorias,
  lecturaComparacion,
  lecturaDesviaciones,
  lecturaEnso,
  lecturaExcedencias,
  lecturaHistorico,
  lecturaLluvia,
  lecturaMensual,
  lecturaProporcion,
  lecturaSemanal,
} from "@/lib/red-monitoreo-lecturas";
import { decimales, fechaTexto, intervalo, mayuscula, nombreCorto, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";
import { nombreCorto as nombreEstacion } from "@/lib/red-monitoreo-comentarios";
import { VARIABLES } from "@/lib/red-monitoreo-indicadores";
import { inferenciasDe } from "@/lib/red-monitoreo-inferencias";
import { FASES_ENSO } from "@/lib/red-monitoreo-oni";
import { Chip, TarjetaTablero } from "@/components/tablero";
import { Analisis } from "@/components/red-monitoreo/Analisis";
import { BarrasDivergentes } from "@/components/red-monitoreo/BarrasDivergentes";
import { ColumnasCategorias } from "@/components/red-monitoreo/BarrasCategorias";
import { CalendarioIca } from "@/components/red-monitoreo/CalendarioIca";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { LimitesAnuales } from "@/components/red-monitoreo/LimitesAnuales";
import { Columnas } from "@/components/red-monitoreo/Columnas";
import { Descargas } from "@/components/red-monitoreo/Descargas";
import { Desviaciones } from "@/components/red-monitoreo/Desviaciones";
import { ExplicacionParametro } from "@/components/red-monitoreo/ExplicacionParametro";
import { EncabezadoInforme } from "@/components/red-monitoreo/EncabezadoInforme";
import { ancla, Cruces, EnlaceVista, Inferencias } from "@/components/red-monitoreo/Inferencias";
import { PortadaAnalisis } from "@/components/red-monitoreo/PortadaAnalisis";
import { totalesRed } from "@/lib/red-monitoreo-portada";
import { MarcoRed } from "@/components/red-monitoreo/Marco";
import { FICHA_INFERENCIA, FICHA_MINERIA, FICHAS_MINERIA, FICHAS_MINERIA_TODAS } from "@/lib/red-monitoreo-fichas";
import { Icono, Rotulo } from "@/components/red-monitoreo/iconos";

export const metadata: Metadata = { title: "Minería de datos de la red de monitoreo — CDMB" };

const MAX_COMPARADAS = 12;
/** Valor del selector que analiza todas las estaciones a la vez. */
const TODAS = "todas";
const INFERENCIA = "inferencia";
const CON_TARJETA = new Set(["Asociación con otros parámetros", "El Niño y La Niña", "Variables que determinan el ICA7"]);
const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";

/** Ícono y color de un indicador del periodo. En lluvia, el azul es más agua y el naranja menos; en lo demás, el naranja es lo más alto. */
function indicador(etiqueta: string, lluvia: boolean) {
  const [alto, bajo] = lluvia ? ["#2a78d6", "#e06c0c"] : ["#e06c0c", "#038f67"];
  if (/más alto/.test(etiqueta)) return { icono: ArrowUp, color: alto };
  if (/más bajo/.test(etiqueta)) return { icono: ArrowDown, color: bajo };
  if (/lluvia/.test(etiqueta)) return { icono: CloudRain, color: "#2a78d6" };
  return { icono: TrendingUp, color: "#038f67" };
}

function MesesPorAnio({ filas, unidad }: { filas: { anio: number; valores: (number | null)[] }[]; unidad: string }) {
  const todos = filas.flatMap((f) => f.valores).filter((v): v is number => v !== null);
  const min = Math.min(...todos);
  const max = Math.max(...todos);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-xs">
        <thead className="text-stone-500">
          <tr>
            <th scope="col" className="pr-2 text-left font-medium">
              Año
            </th>
            {MESES.map((m) => (
              <th key={m} scope="col" className="min-w-10 font-medium print:min-w-0">
                {m.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.anio}>
              <th scope="row" className="pr-2 text-left font-normal text-stone-700">
                {f.anio}
              </th>
              {f.valores.map((v, i) => {
                const t = v === null ? 0 : max > min ? (v - min) / (max - min) : 0.5;
                return (
                  <td
                    key={MESES[i]}
                    title={`${MESES[i]} de ${f.anio}: ${v === null ? "sin datos suficientes" : `${numero(v)} ${unidad}`}`}
                    className="rounded py-1 text-center tabular-nums [print-color-adjust:exact]"
                    style={v === null ? { backgroundColor: "#f5f5f4" } : { backgroundColor: `rgba(3,111,80,${0.08 + 0.92 * t})`, color: t > 0.5 ? "#ffffff" : "#1c1917" }}
                  >
                    {v === null ? "" : numero(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function MineriaRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { mineria, descarga, esAdmin } = await accesoRedMonitoreo();
  if (!mineria) redirect("/red-monitoreo");
  const sp = await searchParams;
  const c = await leerConsulta(sp, esAdmin, "todo");
  const { red, parametro: p } = c;
  const { series } = await catalogoRed();
  const propias = series.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith(`${red}:`));
  const reciente = [...propias].sort((a, b) => b.hasta.slice(0, 4).localeCompare(a.hasta.slice(0, 4)) || b.registros - a.registros)[0];
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const todas = uno(sp.estacion) === TODAS && c.estaciones.length > 1;
  const estacion = todas ? null : (c.estacion ?? c.estaciones.find((e) => e.id === reciente?.estacionId) ?? null);
  const inferencia = uno(sp.vista) === INFERENCIA;
  const vista = inferencia ? INFERENCIA : undefined;
  const totales = await totalesRed();
  const muestra = inferencia ? FICHA_INFERENCIA : FICHA_MINERIA[red];
  /** La entrada de la pantalla: cambiar entre análisis e inferencia conserva la consulta. */
  const marco = (consultada: Record<string, string | undefined>) => {
    const a = (v?: string) => `/red-monitoreo/mineria?${direccionRed({ red, ...consultada, vista: v })}`;
    return { vista: "/red-monitoreo/mineria", red, muestra, filtros: { vista }, encabezado: <PortadaAnalisis muestra={muestra} totales={totales} inferencia={inferencia} estadistico={a()} tecnica={a(INFERENCIA)} /> } as const;
  };
  // El periodo se cuenta sobre la estación analizada, que puede ser la elegida por defecto.
  const disponible = disponibilidad(propias.filter((s) => todas || s.estacionId === estacion?.id));
  if ((!estacion && !todas) || !disponible) {
    return (
      <MarcoRed {...marco({ parametro: p.codigo })}>
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>
      </MarcoRed>
    );
  }

  const periodo = leerPeriodo({ periodo: uno(sp.periodo), desde: uno(sp.desde), hasta: uno(sp.hasta) }, disponible, "todo");
  const { clave, desde, hasta } = periodo;
  const consulta: Consulta = { ...c, ...periodo, disponible, estacion, elegidas: estacion ? [estacion] : c.estaciones };
  const filtros = { red, parametro: p.codigo, ...(clave ? { periodo: clave } : { desde, hasta }) };
  const ids = c.estaciones.map((e) => e.id);
  const anios = await aniosPorEstacion(red, p.codigo, periodo, ids);
  const comparadas = compararEstaciones(anios);
  const m = await (estacion ? minarEstacion(red, estacion.id, p.codigo, periodo, anios) : minarRed(red, p.codigo, periodo, anios, ids));
  const unidad = p.unidad ?? "unidad por confirmar";
  const continua = esContinua(red, p.codigo);
  const datos = resumen(p, m);
  const nota = estacion && NOTAS_SERIE[`${estacion.id}|${p.codigo}`];
  const lectura = leerTendencia(m.tendencia, p);
  const nombres = new Map(c.estaciones.map((e) => [e.id, e.nombre]));
  const cortos = new Map(c.estaciones.map((e) => [e.id, nombreEstacion(e)]));
  const contexto: Contexto = { p, unidad: p.unidad ?? "unidades", continua, nombre: (id) => nombres.get(id) ?? id };
  const fichas = todas ? { ...FICHAS_MINERIA, ...FICHAS_MINERIA_TODAS } : FICHAS_MINERIA;
  const enlace = (id: string, aVista = vista) => `/red-monitoreo/mineria?${direccionRed({ ...filtros, estacion: id, vista: aVista })}`;
  const actual = estacion?.id ?? TODAS;
  const semana = (f: string, id: string) =>
    `/red-monitoreo?${new URLSearchParams({ red, parametro: p.codigo, estacion: id, desde: sumarDias(f, continua ? -3 : -365), hasta: sumarDias(f, continua ? 3 : 365) })}`;
  const anual = !continua ? "Mediana anual" : p.acumulado ? "Total anual" : "Promedio anual";
  const corto = (codigo: string) => nombreCorto(red, codigo);
  // Se calculan también en el análisis estadístico: cada tarjeta enlaza con la inferencia del mismo resultado.
  const filas = inferenciasDe(m, comparadas, { ...contexto, nombre: (id) => cortos.get(id) ?? id }, corto);
  const conInferencia = new Set(filas.map((f) => f.titulo));
  const aInferencia = (titulo: string) => conInferencia.has(titulo) && <EnlaceVista href={`${enlace(actual, INFERENCIA)}#${ancla(titulo)}`} nombre="Inferencia técnica" />;
  /** La gráfica estadística de una inferencia; las tres que tienen tarjeta propia no la tienen en el otro lado. */
  const aAnalisis = (titulo: string) => (CON_TARJETA.has(titulo) ? undefined : `/red-monitoreo/mineria?${direccionRed({ ...filtros, estacion: actual })}#${ancla(titulo, "analisis")}`);
  /** La inferencia de un resultado que tiene su propia tarjeta va dentro de ella. */
  const suya = (titulo: string) => <Inferencias enTarjeta filas={filas.filter((f) => f.titulo === titulo)} />;
  const mayor = Math.max(...comparadas.map((e) => e.ultimo.valor), 0);

  return (
    <MarcoRed {...marco({ ...filtros, estacion: actual })}>
      {/* En el PDF las tarjetas son más largas que una página: se parten entre un apartado y otro, sin separar la gráfica de su título. */}
      <div className="space-y-5 print:[&_section]:!block print:[&_section]:!break-inside-auto print:[&_section>:not(:last-child)]:break-after-avoid print:[&_section>:last-child>:first-child:not(:only-child)]:break-inside-avoid">
      <form key={enlace(actual)} action="/red-monitoreo/mineria" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)] print:hidden">
        <input type="hidden" name="red" value={red} />
        {vista && <input type="hidden" name="vista" value={vista} />}
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Parámetro</Rotulo>
          <select name="parametro" defaultValue={p.codigo} className={CAMPO}>
            {c.parametros.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Estación</Rotulo>
          <select name="estacion" defaultValue={actual} className={CAMPO}>
            {c.estaciones.length > 1 && <option value={TODAS}>Todas las estaciones ({c.estaciones.length.toLocaleString("es-CO")})</option>}
            {c.estaciones.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </label>
        <CampoPeriodo desde={desde} hasta={hasta} clave={clave} disponible={disponible} />
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700"><Search className="h-4 w-4" aria-hidden />Analizar</button>
        <ExplicacionParametro red={red} parametro={p.codigo} />
      </form>

      <EncabezadoInforme consulta={consulta} estaciones={estacion ? [estacion.nombre] : undefined} />
      <section className="rounded-md border border-stone-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-semibold text-stone-900"><Icono de="Estación" className="h-5 w-5 flex-none text-cdmb-600" />{estacion?.nombre ?? `Todas las estaciones de la jurisdicción (${m.conjunto?.estaciones.toLocaleString("es-CO")} con datos en el periodo)`}</h2>
          <Descargas consulta={consulta} estacion={estacion?.id} descarga={descarga} />
        </div>
        <p className="mt-2 text-sm text-stone-600">
          {p.nombre}
          {m.desde && m.hasta ? ` · ${m.dias.toLocaleString("es-CO")} ${continua ? (todas ? "días de medición, contados por estación" : "días") : "muestras"} · ${intervalo(m.desde, m.hasta)}` : " · Sin datos en el periodo"}
        </p>
        {nota && <p className="text-xs text-stone-500">{nota}</p>}
        {!inferencia && datos.length > 0 && (
          <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap print:flex">
            {datos.map((d, i) => {
              const { icono: Marca, color } = indicador(d.etiqueta, p.acumulado === true);
              return (
                <div key={d.etiqueta} className="rm-entra flex flex-1 basis-40 items-center gap-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5 [print-color-adjust:exact]" style={{ animationDelay: `${i * 70}ms` }}>
                  <span className="hidden h-9 w-9 flex-none items-center justify-center rounded-full text-white [print-color-adjust:exact] sm:flex" style={{ backgroundColor: color }}>
                    <Marca className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <dt className="text-xs leading-tight text-stone-500">{d.etiqueta}</dt>
                    <dd className="text-lg font-semibold leading-snug text-stone-900">{mayuscula(d.valor)}</dd>
                  </div>
                </div>
              );
            })}
          </dl>
        )}
      </section>

      {!inferencia && (
        <>
      <TarjetaTablero
        icon={TrendingUp}
        titulo="Evolución anual"
        descripcion={`${anual} (${unidad})${m.anios.length ? `, ${m.anios[0].anio} a ${m.anios[m.anios.length - 1].anio}` : ""}`} detalle={fichas.anual(p, continua)}
        id={ancla("Evolución anual", "analisis")}
        accion={<div className="flex flex-none items-center gap-2"><Chip tono={lectura.tono}>{lectura.texto}</Chip>{aInferencia("Evolución anual")}</div>}
      >
        <Analisis lectura={lecturaAnual(m, contexto)}>
          <Columnas datos={m.anios.map((a) => ({ etiqueta: String(a.anio), titulo: m.conjunto ? `${a.anio} (${a.n} ${a.n === 1 ? "estación" : "estaciones"})` : undefined, valor: a.valor }))} unidad={unidad} limite={p.limiteAnual} limite2030={p.limiteAnual2030} />
          {m.anios.length > 0 && <LimitesAnuales parametro={p} />}
        </Analisis>
      </TarjetaTablero>

      {m.mes && (
        <TarjetaTablero icon={CalendarDays} titulo="Comportamiento mensual" id={ancla("Comportamiento mensual", "analisis")} accion={aInferencia("Comportamiento mensual")} descripcion={`${p.acumulado ? "Total" : "Promedio"} por mes (${unidad}), ${m.meses[0].anio} a ${m.meses[m.meses.length - 1].anio}`} detalle={fichas.mensual(p)}>
          <Analisis lectura={lecturaMensual(m, contexto)}>
            <Columnas datos={m.mes.map((v, i) => ({ etiqueta: MESES[i].slice(0, 3), titulo: MESES[i], valor: v }))} unidad={unidad} destacar colorAlto={p.acumulado ? "#2a78d6" : undefined} />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.semana && (
        <TarjetaTablero icon={CalendarDays} titulo="Comportamiento semanal" id={ancla("Comportamiento semanal", "analisis")} accion={aInferencia("Comportamiento semanal")} descripcion={`Promedio por día (${unidad}), ${m.desde!.slice(0, 4)} a ${m.hasta!.slice(0, 4)}`} detalle={fichas.semanal(p)}>
          <Analisis lectura={lecturaSemanal(m, contexto)}>
            <Columnas datos={m.semana.map((v, i) => ({ etiqueta: DIAS_SEMANA[i].slice(0, 3), titulo: DIAS_SEMANA[i], valor: v }))} unidad={unidad} destacar />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.lluvia && (
        <TarjetaTablero icon={CloudRain} titulo="Contraste entre días con y sin precipitación" id={ancla("Contraste entre días con y sin precipitación", "analisis")} accion={aInferencia("Contraste entre días con y sin precipitación")} descripcion={`Promedio (${unidad}), ${intervalo(m.lluvia.desde, m.lluvia.hasta)}`} detalle={fichas.lluvia}>
          <Analisis lectura={lecturaLluvia(m, contexto)}>
            <Columnas
              datos={[
                { etiqueta: `Con lluvia (${m.lluvia.diasCon.toLocaleString("es-CO")} días)`, valor: m.lluvia.conLluvia, color: "#2a78d6" },
                { etiqueta: `Sin lluvia (${m.lluvia.diasSin.toLocaleString("es-CO")} días)`, valor: m.lluvia.sinLluvia, color: "#ff8623" },
              ]}
              unidad={unidad}
            />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.excedencias && m.excedencias.anios.length > 0 && (
        <TarjetaTablero icon={Gauge} titulo="Excedencias del límite diario" id={ancla("Excedencias del límite diario", "analisis")} accion={aInferencia("Excedencias del límite diario")} descripcion={`${todas ? "Días por año con al menos una estación sobre el límite" : "Días por año"}, ${m.excedencias.anios[0].anio} a ${m.excedencias.anios[m.excedencias.anios.length - 1].anio}`} detalle={fichas.excedencias(p)}>
          <Analisis lectura={lecturaExcedencias(m, contexto)}>
            <Columnas datos={m.excedencias.anios.map((a) => ({ etiqueta: String(a.anio), titulo: `${a.anio} (${a.validos} días medidos)`, valor: a.dias }))} unidad="días" />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.proporcion.length > 0 && (
        <TarjetaTablero icon={Wind} titulo="Proporción de PM2.5 en el PM10" id={ancla("Proporción de PM2.5 en el PM10", "analisis")} accion={aInferencia("Proporción de PM2.5 en el PM10")} descripcion={`Porcentaje por año, ${m.proporcion[0].anio} a ${m.proporcion[m.proporcion.length - 1].anio}`} detalle={fichas.proporcion}>
          <Analisis lectura={lecturaProporcion(m)}>
            <Columnas datos={m.proporcion.map((a) => ({ etiqueta: String(a.anio), titulo: `${a.anio} (${a.n} días)`, valor: a.valor }))} unidad="%" />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.desviaciones.length > 0 && (
        <TarjetaTablero icon={CalendarDays} titulo="Anomalía mensual frente a los años anteriores" id={ancla("Anomalía mensual frente a los años anteriores", "analisis")} accion={aInferencia("Anomalía mensual frente a los años anteriores")} descripcion={unidad} detalle={fichas.desviaciones(p.acumulado === true)}>
          <Analisis lectura={lecturaDesviaciones(m, contexto)}>
            <Desviaciones datos={m.desviaciones} unidad={unidad} lluvia={p.acumulado} />
          </Analisis>
        </TarjetaTablero>
      )}

      {m.categorias.length > 0 && (
        <TarjetaTablero icon={Droplets} titulo="Muestras por categoría del ICA7" id={ancla("Muestras por categoría del ICA7", "analisis")} accion={aInferencia("Muestras por categoría del ICA7")} descripcion={`Muestras por año según el índice de calidad del agua ICA7 del IDEAM, ${m.categorias[0].anio} a ${m.categorias[m.categorias.length - 1].anio}`} detalle={fichas.categorias}>
          <ColumnasCategorias filas={m.categorias.map((a) => ({ etiqueta: String(a.anio), cuentas: a.cuentas }))} categorias={CATEGORIAS_AGUA} unidad="muestras" />
          <Analisis lectura={lecturaCategorias(m, contexto)} />
        </TarjetaTablero>
      )}

      {m.calendario.length > 0 && (
        <TarjetaTablero icon={CalendarDays} titulo="Calendario del ICA del aire" id={ancla("Calendario del ICA del aire", "analisis")} accion={aInferencia("Calendario del ICA del aire")} descripcion={`Resolución 2254 de 2017. ${todas ? "Estación con el valor más alto de cada día. " : ""}Últimos 12 meses del periodo, ${intervalo(m.calendario[0].fecha, m.calendario[m.calendario.length - 1].fecha)}`} detalle={fichas.calendario}>
          <CalendarioIca dias={m.calendario} parametro={p.codigo} />
          <Analisis lectura={lecturaCalendario(m.calendario, p.codigo)} />
        </TarjetaTablero>
      )}

      {m.meses.length > 0 && (
        <TarjetaTablero icon={CalendarDays} titulo="Serie mensual" id={ancla("Serie mensual", "analisis")} accion={aInferencia("Serie mensual")} descripcion={unidad} detalle={fichas.historico(p)}>
          <MesesPorAnio filas={m.meses} unidad={unidad} />
          <Analisis lectura={lecturaHistorico(m, contexto)} />
        </TarjetaTablero>
      )}

      <TarjetaTablero
        icon={TriangleAlert}
        tono="ambar"
        titulo={p.acumulado ? "Días de mayor precipitación" : "Valores atípicos"}
        id={ancla(p.acumulado ? "Días de mayor precipitación" : "Valores atípicos", "analisis")}
        accion={aInferencia(p.acumulado ? "Días de mayor precipitación" : "Valores atípicos")}
        descripcion={m.desde && m.hasta ? intervalo(m.desde, m.hasta) : unidad} detalle={p.acumulado ? fichas.maximos : fichas.atipicos}
        sinRelleno
      >
        {m.atipicos.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-600">Sin registros.</p>
        ) : (
          <ul className="divide-y divide-stone-100 lg:columns-2 lg:gap-0 print:columns-2">
            {m.atipicos.map((x) => (
              <li key={`${x.estacionId}|${x.fecha}`} className="break-inside-avoid">
                <Link prefetch={false} href={semana(x.fecha, x.estacionId)} className="flex justify-between gap-3 px-5 py-2 text-sm hover:bg-stone-50">
                  <span className="text-stone-800">
                    {fechaTexto(x.fecha)}
                    {todas && <span className="block text-xs text-stone-500">{contexto.nombre(x.estacionId)}</span>}
                  </span>
                  <span className="text-right tabular-nums text-stone-700">
                    {numero(x.valor)} {unidad}
                    {x.veces >= 1.5 && <span className="text-stone-500"> · {numero(x.veces)} veces la mediana{todas && " de la estación"}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Analisis lectura={lecturaAtipicos(m, contexto)} className="mx-5 mb-4" />
      </TarjetaTablero>

      <TarjetaTablero
        icon={MapPin}
        titulo="Comparación de estaciones"
        id={ancla("Comparación de estaciones", "analisis")}
        accion={aInferencia("Comparación de estaciones")}
        descripcion={`Último año ${continua ? "con datos suficientes" : "con muestras"} del periodo (${unidad})`} detalle={fichas.comparacion(p, continua)}
        sinRelleno
      >
        <ul className="divide-y divide-stone-100 lg:columns-2 lg:gap-0 print:columns-2">
          {comparadas.slice(0, todas ? undefined : MAX_COMPARADAS).map((e) => {
            const l = leerTendencia(e.tendencia, p);
            return (
              <li key={e.estacionId} className="break-inside-avoid">
                <Link prefetch={false} href={enlace(e.estacionId)} aria-current={e.estacionId === estacion?.id ? "true" : undefined} className={`block px-5 py-2 text-sm hover:bg-stone-50 ${e.estacionId === estacion?.id ? "bg-cdmb-50" : ""}`}>
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-stone-800">{contexto.nombre(e.estacionId)}</span>
                    <span className="flex flex-none items-center gap-2 tabular-nums text-stone-700">
                      {numero(e.ultimo.valor)}
                      <span className="text-xs text-stone-500">{e.ultimo.anio}</span>
                      {e.grupo !== null && <Chip tono="neutro">{GRUPOS_ESTACIONES[e.grupo]}</Chip>}
                      <Chip tono={l.tono}>{l.texto}</Chip>
                    </span>
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-stone-100">
                    <span className="block h-full rounded-full bg-cdmb-600" style={{ width: `${mayor > 0 ? (e.ultimo.valor / mayor) * 100 : 0}%` }} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {comparadas.length === 0 && <p className="px-5 py-6 text-sm text-stone-600">El periodo no tiene años con datos suficientes.</p>}
        {!todas && comparadas.length > MAX_COMPARADAS && (
          <p className="border-t border-stone-100 px-5 py-2 text-xs text-stone-500">
            {MAX_COMPARADAS} de {comparadas.length} estaciones.{" "}
            <Link prefetch={false} href={enlace(TODAS)} className="font-medium text-cdmb-700 hover:underline">
              Ver todas
            </Link>
          </p>
        )}
        {comparadas.length > 0 && <Analisis lectura={lecturaComparacion(comparadas, estacion?.id ?? null, contexto)} className="mx-5 mb-4" />}
      </TarjetaTablero>

        </>
      )}

      {inferencia && (
        <>
      <TarjetaTablero icon={GitCompare} titulo="Inferencias y datos que se cruzan">
        {/* En el mismo orden en que aparecen abajo. */}
        <Cruces filas={[...filas.filter((f) => !CON_TARJETA.has(f.titulo)), ...[...CON_TARJETA].flatMap((t) => filas.filter((f) => f.titulo === t))]} />
      </TarjetaTablero>
      <TarjetaTablero icon={Microscope} titulo="Soporte de cada inferencia" descripcion={`${p.nombre}${m.desde && m.hasta ? `, ${intervalo(m.desde, m.hasta)}` : ""}`} detalle={fichas.inferencias}>
        <Inferencias filas={filas.filter((f) => !CON_TARJETA.has(f.titulo))} analisis={aAnalisis} />
      </TarjetaTablero>
      {m.asociaciones.length > 0 && (
        <TarjetaTablero icon={GitCompare} titulo="Asociación con otros parámetros" descripcion="Correlación de Spearman (ρ), de −1 a +1" detalle={fichas.asociaciones(continua)}>
          {suya("Asociación con otros parámetros")}
          <Analisis className="mt-5 border-t border-stone-200 pt-5" lectura={{ ...lecturaAsociaciones(m, contexto, corto), interpretacion: "", resultado: "" }}>
            <BarrasDivergentes
              tope={1}
              etiquetas="w-32"
              datos={m.asociaciones.map((a) => ({
                clave: a.parametro,
                etiqueta: mayuscula(corto(a.parametro)),
                valor: a.rho,
                texto: signo(a.rho, decimales(Math.abs(a.rho))),
                apagada: !a.clara,
                titulo: `${a.n.toLocaleString("es-CO")} pares de datos${a.clara ? "" : "; sin relación comprobada"}`,
              }))}
            />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.efectoEnso && (
        <TarjetaTablero icon={ThermometerSun} titulo="Asociación con El Niño y La Niña (ENSO)" descripcion="Diferencia media frente al promedio de cada mes" detalle={fichas.enso}>
          {suya("El Niño y La Niña")}
          <Analisis className="mt-5 border-t border-stone-200 pt-5" lectura={{ ...lecturaEnso(m), interpretacion: "", resultado: "" }}>
            <BarrasDivergentes
              datos={m.efectoEnso.fases.map((f) => ({ clave: f.fase, etiqueta: FASES_ENSO[f.fase], valor: f.cambio, texto: signo(f.cambio, porcentaje(f.cambio)), nota: `${f.n} meses` }))}
            />
          </Analisis>
        </TarjetaTablero>
      )}
      {m.aportes && (
        <TarjetaTablero icon={FlaskConical} titulo="Variables que determinan el ICA7" descripcion="Parte de la pérdida de calidad que corresponde a cada variable" detalle={fichas.aportes}>
          {suya("Variables que determinan el ICA7")}
          <Analisis className="mt-5 border-t border-stone-200 pt-5" lectura={{ ...lecturaAportes(m), interpretacion: "", resultado: "" }}>
            <ul className="space-y-1.5 text-xs">
              {m.aportes.variables.map((v) => (
                <li key={v.variable} className="flex items-center gap-2" title={`Subíndice medio: ${decimales(v.subindice)}`}>
                  <span className="w-40 flex-none text-stone-700">{mayuscula(VARIABLES[v.variable])}</span>
                  <span className="h-4 flex-1">
                    <span className="block h-full rounded-r bg-cdmb-600 [print-color-adjust:exact]" style={{ width: `${(v.parte / m.aportes!.variables[0].parte) * 100}%` }} />
                  </span>
                  <span className="w-10 flex-none text-right tabular-nums text-stone-700">{porcentaje(v.parte)}</span>
                </li>
              ))}
            </ul>
          </Analisis>
        </TarjetaTablero>
      )}
        </>
      )}
      </div>
    </MarcoRed>
  );
}
