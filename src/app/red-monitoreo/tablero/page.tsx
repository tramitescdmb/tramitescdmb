import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, CloudRain, Droplets, Gauge, MapPin, TriangleAlert, Wind } from "lucide-react";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { EscalaIca7 } from "@/components/red-monitoreo/EscalaIca7";
import { MapaEstaciones } from "@/components/red-monitoreo/MapaEstaciones";
import { accesoRedMonitoreo, catalogoRed, disponibilidad, direccionRed, filtrosDe, leerConsulta, type Busqueda, type Consulta, type EstacionRed } from "@/lib/red-monitoreo-datos";
import { calcularIca, categoriaIca, CATEGORIAS_ICA, esRed, NOTAS_SERIE, parametroDe, sumarDias, type ClavePeriodo, type Red } from "@/lib/red-monitoreo";
import { GASES, resumenGases, tableroAgua, tableroAire, tableroLluvia, type PuntoAgua, type ResumenGas } from "@/lib/red-monitoreo-analisis";
import { categoriaAgua, CATEGORIAS_AGUA, MESES, numero, textoIca7, type LluviaReciente } from "@/lib/red-monitoreo-estadistica";
import { comentarioTableroAgua, comentarioTableroAire, comentarioTableroLluvia, nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { BarrasCategorias } from "@/components/red-monitoreo/BarrasCategorias";
import { resultadoComentario } from "@/components/red-monitoreo/Comentario";
import { BotonConsultar, CoberturaPeriodo, SelectorConDatos } from "@/components/red-monitoreo/Cobertura";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { LimitesAnuales } from "@/components/red-monitoreo/LimitesAnuales";
import { Columnas } from "@/components/red-monitoreo/Columnas";
import { Desviaciones } from "@/components/red-monitoreo/Desviaciones";
import { Descargas } from "@/components/red-monitoreo/Descargas";
import { ExplicacionParametro } from "@/components/red-monitoreo/ExplicacionParametro";
import { EncabezadoInforme } from "@/components/red-monitoreo/EncabezadoInforme";
import { cifrasRedes } from "@/lib/red-monitoreo-portada";
import { MarcoRed } from "@/components/red-monitoreo/Marco";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";
import { FICHA_TABLERO, FICHAS_TABLERO } from "@/lib/red-monitoreo-fichas";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { plural } from "@/lib/red-monitoreo-formato";
import { partir } from "@/components/red-monitoreo/Destacado";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Tablero de la red de monitoreo — CDMB" };

const fecha = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const porcentaje = (parte: number, total: number) => (total ? `${Math.round((parte / total) * 100)} %` : "Sin datos");
const TARJETAS = "grid gap-4 lg:grid-cols-2 print:grid-cols-2";
/** Lo primero después de las cifras: el mapa y, a su lado, el color de cada estación o categoría. */
const MAPA_Y_COLOR = "grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] print:block";
const FICHA_ICA = partir(FICHAS_TABLERO.ultimoIca);
const INDICADORES = "grid grid-cols-2 gap-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none print:auto-cols-fr print:grid-flow-col print:grid-cols-none";

/** La cifra que ya está arriba, en el cuadro de su red, solo sale impresa. */
async function Portada({ red, valor, children }: { red: Red; valor: string; children: ReactNode }) {
  return <div className={(await cifrasRedes())[red]?.valor === valor ? "hidden print:block" : undefined}>{children}</div>;
}

/** Cada tablero gira en torno a un solo parámetro; el del aire permite elegir entre los que tienen ICA. */
const PARAMETROS_TABLERO: Record<Red, [string, ...string[]]> = { AIRE: ["PM25", "PM10", "O38H", "CO8H", "SO21H", "NO21H"], MDC: ["ICA7"], RHC: ["PRECIPITACION"] };
const PERIODO_INICIAL: Record<Red, ClavePeriodo> = { AIRE: "1", MDC: "2", RHC: "todo" };

const corto = (estaciones: Map<string, EstacionRed>) => (id: string) => (estaciones.has(id) ? nombreCorto(estaciones.get(id)!) : id);

type Datos = { c: Consulta; estaciones: Map<string, EstacionRed> };

function SinDatos({ children = "Sin datos registrados." }: { children?: ReactNode }) {
  return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">{children}</p>;
}

async function Filtros({ c }: { c: Consulta }) {
  const parametros = c.parametros.filter((p) => PARAMETROS_TABLERO[c.red].includes(p.codigo));
  const { series } = await catalogoRed();
  const limites = disponibilidad(series.filter((s) => s.estacionId.startsWith(`${c.red}:`) && PARAMETROS_TABLERO[c.red].includes(s.parametro))) ?? c.limites;
  const periodo = c.clave === "todo" ? limites : { desde: c.desde, hasta: c.hasta };
  const cubiertas = await coberturaRed(c.red, periodo);
  return (
    <CoberturaPeriodo key={direccionRed(filtrosDe(c))} red={c.red} inicial={cubiertas} periodo={periodo} parametros={[c.parametro.codigo]}>
      <form
        action="/red-monitoreo/tablero"
        className={`grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 print:hidden ${parametros.length > 1 ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1.3fr)_minmax(0,0.8fr)]" : "lg:grid-cols-4"}`}
      >
        <input type="hidden" name="red" value={c.red} />
        <CampoPeriodo desde={c.desde} hasta={c.hasta} clave={c.clave} disponible={c.disponible!} limites={limites} meses={c.meses} />
        {parametros.length > 1 && <SelectorConDatos name="parametro" rotulo="Parámetro" defecto={c.parametro.codigo} opciones={parametros.map((p) => ({ valor: p.codigo, nombre: p.nombre, parametros: [p.codigo] }))} />}
        <SelectorEstaciones opciones={c.estacionesRed.map(({ id, nombre, municipio }) => ({ id, nombre, municipio }))} elegidas={filtrosDe(c).estacion} />
        <BotonConsultar />
        <ExplicacionParametro red={c.red} parametro={c.parametro.codigo} />
      </form>
    </CoberturaPeriodo>
  );
}

type Categoria = { nombre: string; rango: string; fondo: string; texto: string };

function MapaCategorias({ titulo, detalle, rotulo, puntos, categorias, c, estaciones }: { titulo: string; detalle: string; /** Qué es la cifra de cada punto. */ rotulo: string; puntos: { id: string; texto: string; categoria: Categoria }[]; categorias: readonly Categoria[]; c: Consulta; estaciones: Map<string, EstacionRed> }) {
  const ubicados = puntos.flatMap(({ id, texto, categoria }) => {
    const e = estaciones.get(id);
    if (e?.latitud == null || e.longitud == null) return [];
    return [{ id, nombre: e.nombre, parametro: c.parametro.codigo, cifra: { rotulo, texto, categoria }, lat: e.latitud, lon: e.longitud, href: `/red-monitoreo?${direccionRed({ ...filtrosDe(c), estacion: id })}`, elegida: false }];
  });
  if (ubicados.length === 0) return null;
  const sinCoordenadas = puntos.length - ubicados.length;
  return (
    <TarjetaTablero icon={MapPin} titulo={titulo} detalle={detalle} className="print:hidden">
      <MapaEstaciones puntos={ubicados} alto="h-[34rem]" jurisdiccion />
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {categorias
          .filter((x) => puntos.some((p) => p.categoria.nombre === x.nombre))
          .map((x) => (
            <li key={x.nombre} className="flex items-center gap-1.5">
              <span className="h-3 w-3 flex-none rounded-full border border-stone-600" style={{ backgroundColor: x.fondo }} aria-hidden />
              {x.nombre} ({x.rango})
            </li>
          ))}
        {sinCoordenadas > 0 && <li>Sin coordenadas: {sinCoordenadas}</li>}
      </ul>
    </TarjetaTablero>
  );
}

const cifraGas = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: n >= 100 ? 0 : 1 });

function Gases({ datos, c, nombre }: { datos: ResumenGas[]; c: Consulta; nombre: (id: string) => string }) {
  const estaciones = [...new Set(datos.map((d) => d.estacionId))].sort((a, b) => nombre(a).localeCompare(nombre(b), "es"));
  const gases = GASES.filter((g) => datos.some((d) => d.parametro === g));
  return (
    <TarjetaTablero
      icon={Wind}
      titulo="Gases"
      descripcion="Promedios diarios en µg/m³"
      detalle={FICHAS_TABLERO.gases}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-xs text-stone-500">
            <tr>
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                Estación
              </th>
              {gases.map((g) => (
                <th key={g} scope="col" className="px-3 py-2 text-right font-medium">
                  {parametroDe("AIRE", g)!.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {estaciones.map((id) => (
              <tr key={id}>
                <th scope="row" className="py-2 pr-3 text-left font-normal text-stone-800">
                  {nombre(id)}
                </th>
                {gases.map((g) => {
                  const d = datos.find((x) => x.estacionId === id && x.parametro === g);
                  return (
                    <td key={g} className="px-3 py-2 text-right tabular-nums">
                      {d && (
                        <Link
                          prefetch={false}
                          href={`/red-monitoreo?${direccionRed({ ...filtrosDe(c), parametro: g, estacion: id })}`}
                          title={`${d.dias} ${d.dias === 1 ? "día" : "días"} con dato válido`}
                          className="block hover:underline"
                        >
                          <span className="block font-semibold text-stone-900">{cifraGas(d.promedio)}</span>
                          <span className="block text-xs text-stone-500">máx. {cifraGas(d.maximo)}</span>
                        </Link>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TarjetaTablero>
  );
}

async function Aire({ c, estaciones }: Datos) {
  const parametro = c.parametro.codigo;
  const p = c.parametro;
  const ids = c.elegidas.map((e) => e.id);
  const [t, gases] = await Promise.all([tableroAire(parametro, ids, c), resumenGases(ids, c)]);
  if (t.dias === 0) return <SinDatos>Sin datos en el periodo.</SinDatos>;
  const nombre = (id: string) => estaciones.get(id)?.nombre ?? id;
  const filas = t.estaciones.sort((a, b) => nombre(a.clave).localeCompare(nombre(b.clave), "es"));
  const ultimo = filas.reduce((m, f) => (f.ultimo.fecha > m ? f.ultimo.fecha : m), "");
  const recientes = filas.filter((f) => f.ultimo.fecha >= sumarDias(ultimo, -30));
  const completas = filas.filter((f) => f.completa);
  const mayorIca = filas.filter((f) => f.ultimo.fecha === ultimo).map((f) => ({ fecha: ultimo, estacionId: f.clave, ica: calcularIca(parametro, f.ultimo.valor)! })).reduce((m, x) => (x.ica > m.ica ? x : m));

  return (
    <>
      <div className={INDICADORES}>
        <Portada red="AIRE" valor={parametro === "PM25" ? String(mayorIca.ica) : ""}><Indicador icon={CalendarDays} valor={`${mayorIca.ica}, ${categoriaIca(mayorIca.ica).nombre}`} etiqueta={`Mayor ICA del aire, en ${corto(estaciones)(mayorIca.estacionId)}, el ${fecha(ultimo)}`} tono="verde" /></Portada>
        <Indicador icon={Wind} valor={porcentaje(t.buenos, t.dias)} etiqueta="Días con ICA del aire en categoría Buena" tono="cdmb" />
        <Indicador icon={TriangleAlert} valor={t.sobre} etiqueta={`Días sobre el límite de ${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`} tono={t.sobre ? "rojo" : "neutro"} />
        <Indicador icon={Gauge} valor={filas.length} etiqueta="Estaciones con datos" tono="cielo" />
      </div>


      <div className={MAPA_Y_COLOR}>
        <MapaCategorias
          titulo="Mapa por categoría del ICA del aire"
          detalle={FICHAS_TABLERO.mapaAire}
          rotulo={`ICA del aire por ${p.nombre.replace(/^Material particulado /, "")}, último día válido del periodo`}
          puntos={recientes.map(({ ultimo: u }) => {
            const ica = calcularIca(parametro, u.valor)!;
            return { id: u.estacionId, texto: String(ica), categoria: categoriaIca(ica) };
          })}
          categorias={CATEGORIAS_ICA}
          c={c}
          estaciones={estaciones}
        />
        <TarjetaTablero icon={Gauge} titulo="ICA del aire por estación" descripcion={`Último dato, ${fecha(ultimo)}`} detalle={FICHA_ICA[1]}>
          <div className="grid h-full auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-1 print:grid-cols-2">
            {recientes.map(({ ultimo: u }) => {
              const ica = calcularIca(parametro, u.valor)!;
              const cat = categoriaIca(ica);
              const nota = NOTAS_SERIE[`${u.estacionId}|${parametro}`];
              return (
                <Link
                  key={u.estacionId}
                  prefetch={false}
                  href={`/red-monitoreo?${direccionRed({ ...filtrosDe(c), estacion: u.estacionId })}`}
                  className="flex break-inside-avoid overflow-hidden rounded-md border border-stone-200 bg-white hover:border-stone-400"
                >
                  <span className="flex w-28 flex-none flex-col justify-center px-4 py-3 [print-color-adjust:exact]" style={{ backgroundColor: cat.fondo, color: cat.texto }}>
                    <span className="block text-3xl font-semibold leading-none">{ica}</span>
                    <span className="mt-1 block text-sm font-medium">{cat.nombre}</span>
                  </span>
                  <span className="min-w-0 self-center px-4 py-2 text-sm">
                    <span className="block font-semibold text-stone-900">{nombre(u.estacionId)}</span>
                    <span className="block text-stone-600">
                      {u.valor.toLocaleString("es-CO", { maximumFractionDigits: 1 })} {p.unidad}
                    </span>
                    {u.fecha !== ultimo && <span className="block text-xs text-stone-500">{fecha(u.fecha)}</span>}
                    {nota && <span className="mt-1 block text-xs text-stone-500">{nota}</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        </TarjetaTablero>
      </div>
      <UnoALaVez
        rotulo="Resultados del tablero"
        resultados={[
          { nombre: "Días por categoría del ICA del aire", icono: "Índice de calidad del aire", contenido: (
        <TarjetaTablero icon={Wind} titulo="Distribución de días por categoría del ICA del aire" detalle={FICHAS_TABLERO.diasCategoria}>
          <BarrasCategorias filas={filas.map((f) => ({ etiqueta: nombre(f.clave), cuentas: f.cuentas }))} categorias={CATEGORIAS_ICA} unidad="días" />
        </TarjetaTablero>
          ) },
          ...resultadoComentario(comentarioTableroAire({ p, rango: c, dias: t.dias, sobre: t.sobre, estaciones: filas, nombre: corto(estaciones) })),
          { nombre: "Promedio por estación", icono: "Promedio por estación", contenido: (
        <TarjetaTablero
          icon={Gauge}
          titulo={p.exposicion ? `Promedio de los máximos de ${p.exposicion} por estación` : "Promedio por estación"}
          descripcion={p.unidad}
          detalle={FICHAS_TABLERO.promedioEstacion(p)}
        >
          <Columnas
            datos={completas.map((f) => ({ etiqueta: nombre(f.clave).replace(/^ESTACION /, "").split(" - ")[0], titulo: nombre(f.clave), valor: f.promedio }))}
            unidad={p.unidad!}
            limite={p.limiteAnual}
            limite2030={p.limiteAnual2030}
          />
          <LimitesAnuales parametro={p} />
        </TarjetaTablero>
          ) },
          ...(gases.length > 0 ? [{ nombre: "Gases", icono: "Contaminante", contenido: (
            <Gases datos={gases} c={c} nombre={nombre} />
          ) }] : []),
          ...(t.anios.length > 1 ? [{ nombre: "Días por categoría y año", icono: "Evolución anual", contenido: (
          <TarjetaTablero icon={CalendarDays} titulo="Distribución anual de días por categoría del ICA del aire" detalle={FICHAS_TABLERO.diasCategoriaAnio}>
            <BarrasCategorias filas={[...t.anios].reverse().map((a) => ({ etiqueta: a.clave, cuentas: a.cuentas }))} categorias={CATEGORIAS_ICA} unidad="días" compacta />
          </TarjetaTablero>
          ) }] : []),
        ]}
      />
      <OrigenDatos
        partes={[
          ["Mapa y último dato", ORIGEN.icaEstacion(p)],
          ["Días por categoría del ICA del aire", ORIGEN.icaDias(p)],
          ["Datos técnicos", ORIGEN.tecnicosAire(p)],
          ["Promedio por estación", ORIGEN.promedioAire(p)],
          gases.length > 0 && ["Gases", ORIGEN.gases()],
          t.anios.length > 1 && ["Días por categoría y año", ORIGEN.icaDias(p)],
        ]}
      />
    </>
  );
}

function ListaPuntos({ puntos, c }: { puntos: PuntoAgua[]; c: Consulta }) {
  const nombres = new Map(c.estaciones.map((e) => [e.id, e.nombre]));
  return (
    <ul className="divide-y divide-stone-100">
      {puntos.map((u) => {
        return (
          <li key={u.estacionId}>
            <Link prefetch={false} href={`/red-monitoreo?${direccionRed({ ...filtrosDe(c), estacion: u.estacionId })}`} className="flex items-center gap-3 px-5 py-2 text-sm hover:bg-stone-50">
              <MuestraIca7 valor={u.valor} />
              <span className="min-w-0 flex-1 text-stone-800">{nombres.get(u.estacionId) ?? u.estacionId}</span>
              <span className="flex-none text-right text-xs text-stone-500" title={`Último muestreo: ${fecha(u.ultima)}`}>
                {u.muestras.toLocaleString("es-CO")} {u.muestras === 1 ? "muestra" : "muestras"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const MuestraIca7 = ({ valor }: { valor: number }) => {
  const cat = CATEGORIAS_AGUA[categoriaAgua(valor)];
  return (
    <span className="inline-block w-28 flex-none rounded px-2 py-0.5 text-center text-xs font-medium [print-color-adjust:exact]" style={{ backgroundColor: cat.fondo, color: cat.texto }}>
      {textoIca7(valor)} · {cat.nombre}
    </span>
  );
};

function UltimosMuestreos({ puntos, nombre }: { puntos: PuntoAgua[]; nombre: (id: string) => string }) {
  return (
    <Extenso total={plural(puntos.length, "punto", "puntos")}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 border-b border-stone-200 bg-white text-xs text-stone-500">
          <tr>
            {["Punto", "Último ICA7", "Muestreo anterior", "Diferencia", "Último muestreo"].map((t, i) => (
              <th key={t} scope="col" className={`py-2 font-medium ${i === 0 ? "pr-3 text-left" : "px-3 text-right"}`}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {[...puntos]
            .sort((a, b) => b.ultima.localeCompare(a.ultima) || a.valorUltimo - b.valorUltimo)
            .map((u) => {
              const cambio = u.anterior && Math.round((u.valorUltimo - u.anterior.valor) * 100) / 100;
              return (
                <tr key={u.estacionId}>
                  <th scope="row" className="py-2 pr-3 text-left font-normal text-stone-800">
                    {nombre(u.estacionId)}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <MuestraIca7 valor={u.valorUltimo} />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{u.anterior ? <span title={fecha(u.anterior.fecha)}>{textoIca7(u.anterior.valor)}</span> : <span className="text-stone-500">Sin otra muestra</span>}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{cambio !== null && `${cambio > 0 ? "+" : cambio < 0 ? "−" : ""}${textoIca7(Math.abs(cambio))}`}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fecha(u.ultima)}</td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </Extenso>
  );
}

async function Agua({ c, estaciones }: Datos) {
  const { puntos, anios, muestras, ultimoMes } = await tableroAgua(c.elegidas.map((e) => e.id), c);
  if (!ultimoMes) return <SinDatos>Sin datos en el periodo.</SinDatos>;
  const cuentas = CATEGORIAS_AGUA.map((_, i) => puntos.filter((u) => categoriaAgua(u.valor) === i).length);
  const lapso = `${fecha(c.desde)} a ${fecha(c.hasta)}`;
  const corte = Math.min(8, Math.floor(puntos.length / 2));
  return (
    <>
      <div className={INDICADORES}>
        <Portada red="MDC" valor={textoIca7(ultimoMes.valor)}><Indicador icon={CalendarDays} valor={`${textoIca7(ultimoMes.valor)}, ${CATEGORIAS_AGUA[categoriaAgua(ultimoMes.valor)].nombre}`} etiqueta={`Mediana del ICA7 de ${plural(ultimoMes.puntos, "punto", "puntos")} en ${MESES[ultimoMes.mes]} de ${ultimoMes.anio}, último mes con muestreo`} tono="verde" /></Portada>
        <Indicador icon={Droplets} valor={porcentaje(cuentas[3] + cuentas[4], puntos.length)} etiqueta="Puntos con ICA7 en categoría Buena o Aceptable" tono="cdmb" />
        <Indicador icon={TriangleAlert} valor={cuentas[0] + cuentas[1]} etiqueta="Puntos con ICA7 en categoría Mala o Muy mala" tono="rojo" />
        <Indicador icon={MapPin} valor={puntos.length} etiqueta={`Puntos con muestreo (${muestras.toLocaleString("es-CO")} muestras)`} tono="cielo" />
      </div>
      <div className={MAPA_Y_COLOR}>
        <MapaCategorias
          titulo="Mapa por categoría del ICA7"
          detalle={FICHAS_TABLERO.mapaAgua}
          rotulo={`ICA7, mediana del ${lapso.replace(" a ", " al ")}`}
          puntos={puntos.map((u) => ({ id: u.estacionId, texto: textoIca7(u.valor), categoria: CATEGORIAS_AGUA[categoriaAgua(u.valor)] }))}
          categorias={CATEGORIAS_AGUA}
          c={c}
          estaciones={estaciones}
        />
        <TarjetaTablero
          icon={Droplets}
          titulo="Puntos por categoría del ICA7"
          detalle={FICHAS_TABLERO.puntosCategoria}
        >
          <Columnas datos={CATEGORIAS_AGUA.map((x, i) => ({ etiqueta: x.nombre, valor: cuentas[i], color: x.fondo }))} unidad="puntos" alto={400} />
        </TarjetaTablero>
      </div>
      <UnoALaVez
        rotulo="Resultados del tablero"
        resultados={[
          { nombre: "Último muestreo por punto", icono: "Último mes con muestreo", contenido: (
        <TarjetaTablero icon={MapPin} titulo="Último muestreo por punto" detalle={FICHAS_TABLERO.aguaUltimo}>
          <UltimosMuestreos puntos={puntos} nombre={(id) => estaciones.get(id)?.nombre ?? id} />
        </TarjetaTablero>
          ) },
          ...resultadoComentario(comentarioTableroAgua({ puntos, anios, nombre: corto(estaciones) })),
          ...(corte > 0 ? [{ nombre: "Puntos con menor y mayor ICA7", icono: "Valores extremos", contenido: (
          <div className={TARJETAS}>
            <TarjetaTablero icon={TriangleAlert} tono="rojo" titulo="Puntos con menor ICA7" detalle={FICHAS_TABLERO.masBajos} sinRelleno>
              <ListaPuntos puntos={puntos.slice(0, corte)} c={c} />
            </TarjetaTablero>
            <TarjetaTablero icon={Droplets} tono="verde" titulo="Puntos con mayor ICA7" detalle={FICHAS_TABLERO.masAltos} sinRelleno>
              <ListaPuntos puntos={puntos.slice(-corte).reverse()} c={c} />
            </TarjetaTablero>
          </div>
          ) }] : []),
          { nombre: "Puntos por categoría y año", icono: "Evolución anual", contenido: (
        <TarjetaTablero icon={CalendarDays} titulo="Distribución anual de puntos por categoría del ICA7" detalle={FICHAS_TABLERO.puntosCategoriaAnio}>
          <BarrasCategorias filas={[...anios].reverse().map((a) => ({ etiqueta: a.anio, cuentas: a.cuentas }))} categorias={CATEGORIAS_AGUA} unidad="puntos" compacta />
        </TarjetaTablero>
          ) },
          { nombre: "Escala del ICA7", icono: "ICA7", contenido: (
        <TarjetaTablero icon={Droplets} titulo="Escala del ICA7">
          <EscalaIca7 />
        </TarjetaTablero>
          ) },
        ]}
      />
      <OrigenDatos
        partes={[
          ["Mapa y puntos por categoría", ORIGEN.ica7Mapa()],
          ["Último muestreo por punto", ORIGEN.ica7Ultimo()],
          ["Datos técnicos", ORIGEN.ica7Mapa()],
          corte > 0 && ["Puntos con menor y mayor ICA7", ORIGEN.ica7Mapa()],
          ["Puntos por categoría y año", ORIGEN.ica7Anio()],
        ]}
      />
    </>
  );
}

const MAX_ESTACIONES_LLUVIA = 15;

function LluviaUltimoMes({ filas, nombre, ultimaFecha }: { filas: LluviaReciente["estaciones"]; nombre: (id: string) => string; ultimaFecha: Map<string, string> }) {
  const mm = (v: number | null, vacio: string) => (v === null ? <span className="text-stone-500">{vacio}</span> : `${numero(v)} mm`);
  return (
    <Extenso total={plural(filas.length, "estación", "estaciones")}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 border-b border-stone-200 bg-white text-xs text-stone-500">
          <tr>
            {["Estación", "Lluvia del mes", "Promedio de años anteriores", "Diferencia", "Último dato"].map((t, i) => (
              <th key={t} scope="col" className={`py-2 font-medium ${i === 0 ? "pr-3 text-left" : "px-3 text-right"}`}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {filas.map((f) => {
            const cambio = f.valor !== null && f.historico ? Math.round((f.valor / f.historico - 1) * 100) : null;
            return (
              <tr key={f.estacionId}>
                <th scope="row" className="py-2 pr-3 text-left font-normal text-stone-800">
                  {nombre(f.estacionId)}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{mm(f.valor, "Sin mes válido")}</td>
                <td className="px-3 py-2 text-right tabular-nums">{mm(f.historico, "Sin historia suficiente")}</td>
                <td className="px-3 py-2 text-right tabular-nums">{cambio !== null && `${cambio > 0 ? "+" : cambio < 0 ? "−" : ""}${Math.abs(cambio)} %`}</td>
                <td className="px-3 py-2 text-right tabular-nums">{ultimaFecha.has(f.estacionId) && fecha(ultimaFecha.get(f.estacionId)!)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Extenso>
  );
}

async function Lluvia({ c, estaciones }: Datos) {
  const t = await tableroLluvia(c.elegidas.map((e) => e.id), c);
  if (t.estaciones === 0) return <SinDatos>Sin datos en el periodo.</SinDatos>;
  const conValor = (t.meses ?? []).flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  const alto = conValor.length ? conValor.reduce((x, m) => (m.v > x.v ? m : x)) : null;
  const anual = conValor.length === 12 ? conValor.reduce((s, m) => s + m.v, 0) : null;
  // Sin un año completo no hay «mm por año»: se muestra lo que llovió en el periodo.
  const porAnio = t.porEstacion.length > 0;
  const comparables = porAnio ? t.porEstacion : t.totales;
  const lista = comparables.slice(0, MAX_ESTACIONES_LLUVIA);
  const { reciente } = t;
  const ultimoMes = reciente ? `${MESES[reciente.ultimo.mes]} de ${reciente.ultimo.anio}` : "";
  // Los años sin datos dejan su casilla vacía: si no, 2010 queda al lado de 2024 como si fueran seguidos.
  const porAnios = new Map(t.anios.map((a) => [a.anio, a]));
  const seguidos = t.anios.length > 1 ? Array.from({ length: t.anios[t.anios.length - 1].anio - t.anios[0].anio + 1 }, (_, i) => t.anios[0].anio + i) : [];
  return (
    <>
      <div className={INDICADORES}>
        {reciente && <Portada red="RHC" valor={`${Math.round(reciente.ultimo.valor).toLocaleString("es-CO")} mm`}><Indicador icon={CloudRain} valor={`${Math.round(reciente.ultimo.valor).toLocaleString("es-CO")} mm`} etiqueta={`Lluvia media de ${ultimoMes}, último mes con datos, en ${plural(reciente.ultimo.estaciones, "estación", "estaciones")}`} tono="verde" /></Portada>}
        <Indicador icon={CloudRain} valor={anual === null ? "Sin año completo" : `${Math.round(anual).toLocaleString("es-CO")} mm`} etiqueta="Precipitación media anual" tono="cielo" />
        <Indicador icon={CalendarDays} valor={alto ? MESES[alto.i] : "Sin datos"} etiqueta="Mes de mayor precipitación" tono="cdmb" />
        <Indicador icon={MapPin} valor={t.estaciones} etiqueta="Estaciones con datos en el periodo" tono="neutro" />
      </div>
      <UnoALaVez
        rotulo="Resultados del tablero"
        resultados={[
          ...(reciente && reciente.meses.length > 0 ? [{ nombre: "Lluvia frente a los años anteriores", icono: "Anomalía mensual frente a los años anteriores", contenido: (
          <TarjetaTablero icon={CalendarDays} titulo="Anomalía mensual frente a los años anteriores" descripcion="mm por mes" detalle={FICHAS_TABLERO.lluviaUltimosMeses}>
            <Desviaciones datos={reciente.meses} unidad="mm" lluvia />
          </TarjetaTablero>
          ) }] : []),
          ...resultadoComentario(comentarioTableroLluvia({ ...t, nombre: corto(estaciones) })),
          ...(reciente ? [{ nombre: "Último mes por estación", icono: "Último mes con datos", contenido: (
          <TarjetaTablero icon={MapPin} titulo={`Lluvia de ${ultimoMes} por estación`} descripcion="mm en el mes" detalle={FICHAS_TABLERO.lluviaUltimoMes}>
            <LluviaUltimoMes filas={reciente.estaciones} nombre={corto(estaciones)} ultimaFecha={t.ultimaFecha} />
          </TarjetaTablero>
          ) }] : []),
          { nombre: "Lluvia media de cada mes", icono: "Comportamiento mensual", contenido: (
        <TarjetaTablero icon={CloudRain} titulo="Precipitación media mensual" descripcion="mm por mes" detalle={FICHAS_TABLERO.lluviaMensual(t.diasMinimosMes)}>
          <Columnas datos={(t.meses ?? []).map((v, i) => ({ etiqueta: MESES[i].slice(0, 3), titulo: MESES[i], valor: v }))} unidad="mm" destacar alto={260} />
        </TarjetaTablero>
          ) },
          { nombre: "Lluvia por estación", icono: "Por estación", contenido: (
        <TarjetaTablero
          icon={MapPin}
          titulo={porAnio ? "Precipitación media anual por estación" : "Precipitación del periodo por estación"}
          descripcion={porAnio ? "mm por año" : "mm"}
          detalle={porAnio ? FICHAS_TABLERO.lluviaAnualEstacion(t.aniosMinimos) : FICHAS_TABLERO.lluviaPeriodoEstacion}
        >
          <BarChartHorizontal
            data={lista.map((e) => ({ label: estaciones.get(e.estacionId)?.nombre ?? e.estacionId, value: Math.round(e.valor) }))}
            emptyMessage="Sin datos suficientes."
            formatValue={(n) => `${n.toLocaleString("es-CO")} mm`}
          />
          {comparables.length > lista.length && (
            <p className="mt-3 text-xs text-stone-500">
              {lista.length} de {comparables.length} estaciones
            </p>
          )}
        </TarjetaTablero>
          ) },
          ...(t.anios.length > 1 ? [{ nombre: "Lluvia por año", icono: "Evolución anual", contenido: (
          <TarjetaTablero
            icon={CalendarDays}
            titulo="Precipitación por año"
            descripcion="mm por año"
            detalle={FICHAS_TABLERO.lluviaAnio}
          >
            <Columnas
              datos={seguidos.map((anio) => {
                const a = porAnios.get(anio);
                return { etiqueta: String(anio), titulo: a ? `${anio} (${plural(a.estaciones, "estación", "estaciones")})` : String(anio), valor: a?.valor ?? null };
              })}
              unidad="mm"
            />
          </TarjetaTablero>
          ) }] : []),
        ]}
      />
      <OrigenDatos
        partes={[
          reciente && reciente.meses.length > 0 && ["Lluvia frente a los años anteriores", ORIGEN.lluviaMeses()],
          ["Datos técnicos", ORIGEN.lluviaTecnicos()],
          reciente && ["Último mes por estación", ORIGEN.lluviaMeses()],
          ["Lluvia media de cada mes", ORIGEN.lluviaRegimen()],
          ["Lluvia por estación", ORIGEN.lluviaEstacion(porAnio)],
          t.anios.length > 1 && ["Lluvia por año", ORIGEN.lluviaAnio()],
        ]}
      />
    </>
  );
}

const TABLEROS = { AIRE: Aire, MDC: Agua, RHC: Lluvia };

export default async function TableroRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, descarga, esAdmin } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const red: Red = esRed(sp.red) ? sp.red : "AIRE";
  const permitidos = PARAMETROS_TABLERO[red];
  const parametro = permitidos.find((p) => p === sp.parametro) ?? permitidos[0];
  const [{ estaciones }, c] = await Promise.all([catalogoRed(), leerConsulta({ ...sp, red, parametro }, esAdmin, PERIODO_INICIAL[red])]);
  const Tablero = TABLEROS[red];
  return (
    <MarcoRed vista="/red-monitoreo/tablero" red={red} muestra={FICHA_TABLERO[red]()} acciones={c.disponible && <Descargas consulta={c} descarga={descarga} />}>
      {c.disponible === null || !permitidos.includes(c.parametro.codigo) ? (
        <SinDatos />
      ) : (
        <>
          <Filtros c={c} />
          <EncabezadoInforme consulta={c} />
          <h2 className="sr-only">{c.parametro.nombre}</h2>
          <Tablero c={c} estaciones={new Map(estaciones.map((e) => [e.id, e]))} />
        </>
      )}
    </MarcoRed>
  );
}
