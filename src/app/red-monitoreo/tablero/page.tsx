import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CloudRain, Droplets, Gauge, MapPin, TriangleAlert, Wind } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed, type EstacionRed, type SerieDisponible } from "@/lib/red-monitoreo-datos";
import { calcularIca, categoriaIca, CATEGORIAS_ICA, diasEntre, esRed, FRACCION_MES, NOTAS_SERIE, parametroDe, sumarDias, type Red } from "@/lib/red-monitoreo";
import { tableroAgua, tableroAire, tableroLluvia } from "@/lib/red-monitoreo-analisis";
import { categoriaAgua, CATEGORIAS_AGUA, media, MESES } from "@/lib/red-monitoreo-estadistica";
import { AyudaCampo } from "@/components/Field";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { BarrasCategorias } from "@/components/red-monitoreo/BarrasCategorias";
import { Columnas } from "@/components/red-monitoreo/Columnas";
import { MarcoRed } from "@/components/red-monitoreo/Marco";

export const metadata: Metadata = { title: "Tablero de la red de monitoreo — CDMB" };

type Sp = Record<string, string | string[] | undefined>;
type Datos = { sp: Sp; estaciones: Map<string, EstacionRed>; series: SerieDisponible[] };

const fecha = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const porcentaje = (parte: number, total: number) => (total ? `${Math.round((parte / total) * 100)} %` : "Sin datos");
const PILDORA = "rounded-full px-3 py-1 text-sm font-medium";
const pildora = (activa: boolean) => `${PILDORA} ${activa ? "bg-stone-900 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50"}`;
const TARJETAS = "grid gap-4 lg:grid-cols-2";
const INDICADORES = "grid grid-cols-2 gap-2 lg:grid-cols-4";

function SinDatos() {
  return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>;
}

async function Aire({ sp, estaciones, series }: Datos) {
  const parametro = sp.parametro === "PM10" ? "PM10" : "PM25";
  const p = parametroDe("AIRE", parametro)!;
  const propias = series.filter((s) => s.parametro === parametro && s.estacionId.startsWith("AIRE:"));
  if (propias.length === 0) return <SinDatos />;
  const ultimo = propias.reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
  const primero = propias.reduce((m, s) => (s.desde < m ? s.desde : m), ultimo);
  const anios = Array.from({ length: Number(ultimo.slice(0, 4)) - Number(primero.slice(0, 4)) + 1 }, (_, i) => Number(ultimo.slice(0, 4)) - i);
  const anio = anios.find((a) => String(a) === sp.anio);
  const hasta = anio ? `${anio}-12-31` : ultimo;
  const desde = anio ? `${anio}-01-01` : sumarDias(ultimo, -364);
  const { dias, ultimos } = await tableroAire(parametro, desde, hasta);

  const nombre = (id: string) => estaciones.get(id)?.nombre ?? id;
  const ids = [...new Set(dias.map((d) => d.estacionId))].sort((a, b) => nombre(a).localeCompare(nombre(b), "es"));
  const filas = ids.map((id) => {
    const cuentas = CATEGORIAS_ICA.map(() => 0);
    const valores = dias.filter((d) => d.estacionId === id).map((d) => d.valor);
    for (const v of valores) cuentas[CATEGORIAS_ICA.indexOf(categoriaIca(calcularIca(parametro, v)!))]++;
    return { id, etiqueta: nombre(id), cuentas, valores };
  });
  const sobre = dias.filter((d) => d.valor > p.limite!.valor);
  const buenos = filas.reduce((s, f) => s + f.cuentas[0], 0);
  const completas = filas.filter((f) => f.valores.length >= diasEntre(desde, hasta) * FRACCION_MES);
  const enlace = (q: Record<string, string | undefined>) =>
    `/red-monitoreo/tablero?${new URLSearchParams(Object.entries({ red: "AIRE", parametro, anio: anio ? String(anio) : undefined, ...q }).filter((e): e is [string, string] => Boolean(e[1])))}`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link prefetch={false} href={enlace({ parametro: "PM25" })} className={pildora(parametro === "PM25")}>
          PM2.5
        </Link>
        <Link prefetch={false} href={enlace({ parametro: "PM10" })} className={pildora(parametro === "PM10")}>
          PM10
        </Link>
        <form action="/red-monitoreo/tablero" className="ml-auto flex items-center gap-2 text-sm">
          <input type="hidden" name="red" value="AIRE" />
          <input type="hidden" name="parametro" value={parametro} />
          <label className="flex items-center gap-2 text-stone-600">
            Periodo
            <select key={anio ?? ""} name="anio" defaultValue={anio ?? ""} className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900">
              <option value="">Últimos 12 meses</option>
              {anios.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <button className="rounded-md bg-cdmb-600 px-3 py-1.5 font-medium text-white hover:bg-cdmb-700">Ver</button>
        </form>
      </div>

      <section>
        <h2 className="mb-2 text-lg font-semibold text-stone-900">Último dato por estación</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ultimos.map((u) => {
            const ica = calcularIca(parametro, u.valor)!;
            const cat = categoriaIca(ica);
            const nota = NOTAS_SERIE[`${u.estacionId}|${parametro}`];
            return (
              <Link
                key={u.estacionId}
                prefetch={false}
                href={`/red-monitoreo?red=AIRE&parametro=${parametro}&estacion=${encodeURIComponent(u.estacionId)}`}
                className="flex flex-col overflow-hidden rounded-md border border-stone-200 bg-white hover:border-stone-400"
              >
                <span className="px-4 py-3 [print-color-adjust:exact]" style={{ backgroundColor: cat.fondo, color: cat.texto }}>
                  <span className="block text-3xl font-semibold leading-none">{ica}</span>
                  <span className="mt-1 block text-sm font-medium">{cat.nombre}</span>
                </span>
                <span className="px-4 py-3 text-sm">
                  <span className="block font-semibold text-stone-900">{nombre(u.estacionId)}</span>
                  <span className="block text-stone-600">
                    {u.valor.toLocaleString("es-CO", { maximumFractionDigits: 1 })} {p.unidad}
                  </span>
                  <span className="block text-xs text-stone-500">{fecha(u.fecha)}</span>
                  {nota && <span className="mt-1 block text-xs text-stone-500">{nota}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <h2 className="text-lg font-semibold text-stone-900">{anio ? `Año ${anio}` : `Del ${fecha(desde)} al ${fecha(hasta)}`}</h2>
      {dias.length === 0 ? (
        <SinDatos />
      ) : (
        <>
          <div className={INDICADORES}>
            <Indicador icon={Wind} valor={porcentaje(buenos, dias.length)} etiqueta="Días en categoría Buena" tono="verde" />
            <Indicador icon={TriangleAlert} valor={sobre.length} etiqueta={`Días sobre el límite de ${p.limite!.valor} ${p.unidad}`} tono={sobre.length ? "rojo" : "neutro"} />
            <Indicador icon={Gauge} valor={ids.length} etiqueta="Estaciones con datos" tono="cielo" />
            <Indicador icon={CalendarDays} valor={fecha(ultimo)} etiqueta="Último dato" tono="neutro" />
          </div>
          <div className={TARJETAS}>
            <TarjetaTablero icon={Wind} titulo="Días por categoría del ICA" descripcion={`${parametro === "PM25" ? "PM2.5" : "PM10"}, ${fecha(desde)} a ${fecha(hasta)}`}>
              <BarrasCategorias filas={filas} categorias={CATEGORIAS_ICA} unidad="días" />
            </TarjetaTablero>
            <TarjetaTablero icon={Gauge} titulo={
            <>
              Promedio por estación
              <AyudaCampo texto="Incluye las estaciones con datos en al menos el 75 % de los días del periodo." />
            </>
          } descripcion={`${p.unidad}, ${fecha(desde)} a ${fecha(hasta)}`}>
              <Columnas
                datos={completas.map((f) => ({ etiqueta: f.etiqueta.replace(/^ESTACION /, "").split(" - ")[0], titulo: f.etiqueta, valor: media(f.valores) }))}
                unidad={p.unidad!}
                limite={p.limiteAnual}
              />
              <p className="mt-3 flex items-center gap-2 text-xs text-stone-600">
                <span className="h-0.5 w-6 flex-none bg-[#d03b3b] [print-color-adjust:exact]" aria-hidden />
                Nivel máximo permisible anual (Resolución 2254 de 2017): {p.limiteAnual} {p.unidad}
              </p>
            </TarjetaTablero>
          </div>
        </>
      )}
    </>
  );
}

function ListaPuntos({ puntos, estaciones }: { puntos: { estacionId: string; fecha: string; valor: number }[]; estaciones: Map<string, EstacionRed> }) {
  return (
    <ul className="divide-y divide-stone-100">
      {puntos.map((u) => {
        const cat = CATEGORIAS_AGUA[categoriaAgua(u.valor)];
        return (
          <li key={u.estacionId}>
            <Link prefetch={false} href={`/red-monitoreo?red=MDC&parametro=ICA&estacion=${encodeURIComponent(u.estacionId)}`} className="flex items-center gap-3 px-5 py-2 text-sm hover:bg-stone-50">
              <span className="w-28 flex-none rounded px-2 py-0.5 text-center text-xs font-medium [print-color-adjust:exact]" style={{ backgroundColor: cat.fondo, color: cat.texto }}>
                {Math.round(u.valor)} · {cat.nombre}
              </span>
              <span className="min-w-0 flex-1 text-stone-800">{estaciones.get(u.estacionId)?.nombre ?? u.estacionId}</span>
              <span className="flex-none text-xs text-stone-500">{u.fecha}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

async function Agua({ estaciones }: Datos) {
  const { ultimos, anios } = await tableroAgua();
  if (ultimos.length === 0) return <SinDatos />;
  const cuentas = CATEGORIAS_AGUA.map((_, i) => ultimos.filter((u) => categoriaAgua(u.valor) === i).length);
  const ultimaFecha = ultimos.reduce((m, u) => (u.fecha > m ? u.fecha : m), "");
  const primeraFecha = ultimos.reduce((m, u) => (u.fecha < m ? u.fecha : m), ultimaFecha);
  const lista = [...new Set(anios.map((a) => a.anio))].sort((a, b) => b - a).slice(0, 6);
  const corte = Math.min(8, Math.floor(ultimos.length / 2));
  return (
    <>
      <div className={INDICADORES}>
        <Indicador icon={Droplets} valor={porcentaje(cuentas[3] + cuentas[4], ultimos.length)} etiqueta="Puntos en categoría Buena u Óptima" tono="verde" />
        <Indicador icon={TriangleAlert} valor={cuentas[0] + cuentas[1]} etiqueta="Puntos en categoría Inadecuada o Pésima" tono="rojo" />
        <Indicador icon={MapPin} valor={ultimos.length} etiqueta="Puntos con muestreo en los últimos dos años" tono="cielo" />
        <Indicador icon={CalendarDays} valor={fecha(ultimaFecha)} etiqueta="Último muestreo" tono="neutro" />
      </div>
      <div className={TARJETAS}>
        <TarjetaTablero icon={Droplets} titulo="Puntos por categoría" descripcion={`Índice de calidad del agua, último muestreo de cada punto (${primeraFecha.slice(0, 4)} a ${ultimaFecha.slice(0, 4)})`}>
          <Columnas datos={CATEGORIAS_AGUA.map((c, i) => ({ etiqueta: c.nombre, valor: cuentas[i], color: c.fondo }))} unidad="puntos" alto={300} />
        </TarjetaTablero>
        <TarjetaTablero icon={CalendarDays} titulo="Evolución anual" descripcion={`Puntos por categoría según la mediana del año, ${lista[lista.length - 1]} a ${lista[0]}`}>
          <BarrasCategorias
            filas={lista.map((a) => ({
              etiqueta: String(a),
              cuentas: CATEGORIAS_AGUA.map((_, i) => anios.filter((x) => x.anio === a && categoriaAgua(x.valor) === i).length),
            }))}
            categorias={CATEGORIAS_AGUA}
            unidad="puntos"
          />
        </TarjetaTablero>
        {corte > 0 && (
          <>
            <TarjetaTablero icon={TriangleAlert} tono="rojo" titulo="Índices más bajos" sinRelleno>
              <ListaPuntos puntos={ultimos.slice(0, corte)} estaciones={estaciones} />
            </TarjetaTablero>
            <TarjetaTablero icon={Droplets} tono="verde" titulo="Índices más altos" sinRelleno>
              <ListaPuntos puntos={ultimos.slice(-corte).reverse()} estaciones={estaciones} />
            </TarjetaTablero>
          </>
        )}
      </div>
    </>
  );
}

async function Lluvia({ estaciones, series }: Datos) {
  const propias = series.filter((s) => s.parametro === "PRECIPITACION" && s.estacionId.startsWith("RHC:"));
  if (propias.length === 0) return <SinDatos />;
  const { porEstacion, meses } = await tableroLluvia();
  const desde = propias.reduce((m, s) => (s.desde < m ? s.desde : m), propias[0].desde);
  const hasta = propias.reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
  const alto = meses ? meses.indexOf(Math.max(...meses)) : -1;
  return (
    <>
      <div className={INDICADORES}>
        <Indicador icon={CloudRain} valor={meses ? `${Math.round(meses.reduce((s, m) => s + m, 0)).toLocaleString("es-CO")} mm` : "Sin datos"} etiqueta="Precipitación media anual" tono="cielo" />
        <Indicador icon={CalendarDays} valor={alto >= 0 ? MESES[alto] : "Sin datos"} etiqueta="Mes de mayor precipitación" tono="cdmb" />
        <Indicador icon={MapPin} valor={propias.length} etiqueta="Estaciones" tono="verde" />
        <Indicador icon={CalendarDays} valor={`${desde.slice(0, 4)} a ${hasta.slice(0, 4)}`} etiqueta="Periodo de registro" tono="neutro" />
      </div>
      <div className={TARJETAS}>
        <TarjetaTablero icon={CloudRain} titulo="Precipitación media mensual" descripcion={`Promedio de cada mes (mm), ${desde.slice(0, 4)} a ${hasta.slice(0, 4)}`}>
          <Columnas datos={(meses ?? []).map((v, i) => ({ etiqueta: MESES[i].slice(0, 3), titulo: MESES[i], valor: v }))} unidad="mm" destacar alto={300} />
        </TarjetaTablero>
        <TarjetaTablero icon={MapPin} titulo={
            <>
              Precipitación media anual por estación
              <AyudaCampo texto="Incluye las estaciones con tres o más años completos." />
            </>
          } descripcion={`mm por año, ${desde.slice(0, 4)} a ${hasta.slice(0, 4)}`}>
          <BarChartHorizontal
            data={porEstacion.slice(0, 10).map((e) => ({ label: estaciones.get(e.estacionId)?.nombre ?? e.estacionId, value: Math.round(e.valor) }))}
            emptyMessage="Sin datos suficientes."
            formatValue={(n) => `${n.toLocaleString("es-CO")} mm`}
          />
        </TarjetaTablero>
      </div>
    </>
  );
}

const TABLEROS = { AIRE: Aire, MDC: Agua, RHC: Lluvia };

export default async function TableroRedPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const { puede } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const red: Red = esRed(sp.red) ? sp.red : "AIRE";
  const { estaciones, series } = await catalogoRed();
  const Tablero = TABLEROS[red];
  return (
    <MarcoRed vista="/red-monitoreo/tablero" red={red}>
      <Tablero sp={sp} estaciones={new Map(estaciones.map((e) => [e.id, e]))} series={series} />
    </MarcoRed>
  );
}
