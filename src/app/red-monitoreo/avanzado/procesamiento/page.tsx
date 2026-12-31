import type { Metadata } from "next";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import { Blend, Calculator, Clock, Database, FileOutput, FolderTree, Satellite, ShieldAlert, ShieldCheck, Sigma } from "lucide-react";
import { db } from "@/lib/db";
import { accesoRedMonitoreo, catalogoRed, disponibilidad, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { PARAMETROS, REDES, type Red } from "@/lib/red-monitoreo";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { ARCHIVO, totalesArchivo } from "@/lib/red-monitoreo-incendios";
import { CODIGOS_INDICE } from "@/lib/red-monitoreo-indices-carga";
import { seriesMedidas, sinRepetidas } from "@/lib/red-monitoreo-portada";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Procesamiento de datos — Red de monitoreo — CDMB" };

const cifra = (n: number) => n.toLocaleString("es-CO");

const cargado = unstable_cache(
  async () => {
    const [horas, rechazos] = await Promise.all([
      // Las horas se cuentan una vez: en el aire y sin los máximos ni niveles que salen de ellas.
      db.monitoreoDato.aggregate({ _sum: { horas: true }, where: { estacionId: { startsWith: "AIRE:" }, parametro: { in: PARAMETROS.filter((p) => p.red === "AIRE" && !p.exposicion).map((p) => p.codigo) } } }),
      db.monitoreoRechazo.groupBy({ by: ["motivo"], _count: { _all: true } }),
    ]);
    const motivos = new Map<string, number>();
    // El rango posible cambia con cada parámetro: se cuentan como un solo motivo.
    for (const r of rechazos) {
      const motivo = r.motivo.startsWith("Valor fuera del rango") ? "Valor fuera del rango posible" : r.motivo;
      motivos.set(motivo, (motivos.get(motivo) ?? 0) + r._count._all);
    }
    return { horas: horas._sum.horas ?? 0, motivos: [...motivos].sort((a, b) => b[1] - a[1]) };
  },
  ["red-monitoreo-procesamiento-2"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

const TECNICAS: [string, string, string, string][] = [
  ["Prueba de Mann-Kendall (regional con varias estaciones) y pendiente de Sen", "Tendencia de un parámetro entre años, con cada estación comparada consigo misma.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["Prueba de Kruskal-Wallis", "Si hay diferencias entre los meses del año o temporadas de lluvia.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["Prueba de Friedman", "Si el valor cambia según el día de la semana.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["Prueba U de Mann-Whitney", "Si la concentración cambia entre días con y sin lluvia.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["Conteo por umbral y racha más larga", "Días sobre el límite de la Resolución 2254 y número de días consecutivos.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["Puntaje z modificado", "Registros muy alejados del valor central de la serie.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["K-medias en una dimensión", "Estaciones o puntos con nivel alto, medio o bajo.", "Análisis estadístico", "/red-monitoreo/mineria"],
  ["Correlación de Spearman", "Parámetros que cambian a la vez.", "Inferencia técnica", "/red-monitoreo/mineria?vista=inferencia"],
  ["Índice oceánico de El Niño (ONI, NOAA) y prueba de Kruskal-Wallis", "Diferencia de las mediciones entre fases de El Niño y La Niña.", "Inferencia técnica", "/red-monitoreo/mineria?vista=inferencia"],
  ["Distribución de Gumbel", "Periodo de retorno, en años, de una lluvia diaria extrema.", "Inferencia técnica", "/red-monitoreo/mineria?red=RHC&vista=inferencia"],
  ["Pérdida ponderada del ICA7", "Qué variable reduce más la calidad del agua.", "Inferencia técnica", "/red-monitoreo/mineria?red=MDC&parametro=ICA7&vista=inferencia"],
  ["Reglas de comparación con la norma y los meses anteriores", "Meses, estaciones y puntos que se apartan de lo usual.", "Hallazgos del mes", "/red-monitoreo/avanzado/hallazgos"],
  ["Cruce de concentraciones con puntos de calor", "Si los días de aire más contaminado coincidieron con más puntos de calor.", "Incendios y calidad del aire", "/red-monitoreo/avanzado/incendios"],
  ["Regresión con puntos de calor, comprobada con datos no usados en el ajuste", "ICA del aire estimado a cuatro días y su margen de error.", "Pronóstico del aire", "/red-monitoreo/avanzado/pronostico"],
  ["Índice de calidad del aire (Resolución 2254 de 2017)", "Categoría de cada día, desde Buena hasta Peligrosa.", "Tablero", "/red-monitoreo/tablero"],
  ["Índice de calidad del agua ICA7", "Categoría de cada muestra y efecto de reducir la carga contaminante.", "Simulador del ICA7", "/red-monitoreo/avanzado/simulador"],
];

export default async function ProcesamientoPage() {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const [{ series, actualizado }, { horas, motivos }] = await Promise.all([catalogoRed(), cargado()]);
  const medidas = seriesMedidas(series);
  const suma = (lista: typeof series) => lista.reduce((t, s) => t + s.registros, 0);
  const redes = (Object.keys(REDES) as Red[]).flatMap((red) => {
    const propias = medidas.filter((s) => s.estacionId.startsWith(`${red}:`));
    const rango = disponibilidad(propias);
    return rango ? [{ red, rango, registros: suma(propias), estaciones: new Set(propias.map((s) => s.estacionId)).size, parametros: new Set(propias.map((s) => s.parametro)).size }] : [];
  });
  const rechazados = motivos.reduce((t, [, n]) => t + n, 0);
  const incendios = totalesArchivo();
  const calculados = suma(series.filter((s) => CODIGOS_INDICE.includes(s.parametro)));

  const etapas = [
    { icono: Database, titulo: "Carga", texto: "El SIC consulta una vez al día la base institucional de la CDMB. Las mediciones no se cargan en tiempo real." },
    { icono: ShieldCheck, titulo: "Control de calidad", texto: "No se carga lo que no tiene estación, fecha válida o un valor posible; cada rechazo se registra con su motivo. Un día con menos de 18 horas válidas no se incluye en el ICA del aire." },
    { icono: FolderTree, titulo: "Organización", texto: `Queda un registro por estación, parámetro y día. Con las muestras de corrientes se calculan ${cifra(calculados)} valores de índices (ICA7, ICOMI, ICOMO e ICOSUS); con los datos por hora del aire, los máximos de 1 y 8 horas y los niveles de prevención, alerta y emergencia. Se guarda una copia en CSV con sus metadatos.` },
    { icono: Blend, titulo: "Integración de fuentes", texto: "Las mediciones se cruzan con los puntos de calor que detecta el satélite NOAA-20 (NASA FIRMS), el índice de El Niño de la NOAA y los límites de cada norma." },
    { icono: Calculator, titulo: "Cálculo", texto: "Las comparaciones, inferencias y pronósticos se calculan al hacer cada consulta, sobre el periodo que se elija." },
    { icono: FileOutput, titulo: "Entrega", texto: "Resultados en pantalla y en mapa, informes en Word o PDF y descarga de datos en CSV." },
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <TituloVista titulo="Procesamiento de datos" muestra="Recorrido de la información de la red, desde la estación o el satélite hasta cada resultado. Las cifras son las de lo que el SIC tiene cargado." />
        </div>
        <BotonImprimir />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador icon={Database} valor={cifra(suma(sinRepetidas(medidas)))} etiqueta="Registros diarios medidos" />
        <Indicador icon={Clock} valor={cifra(horas)} etiqueta="Datos horarios válidos de las estaciones automáticas" tono="cielo" />
        <Indicador icon={Satellite} valor={cifra(incendios.region)} etiqueta={`Puntos de calor en la jurisdicción y hasta 300 km, ${ARCHIVO.desde.slice(0, 4)} a ${ARCHIVO.hasta.slice(0, 4)}`} tono="ambar" />
        <Indicador icon={ShieldAlert} valor={cifra(rechazados)} etiqueta="Registros rechazados en el control de calidad" tono="neutro" />
      </div>

      <UnoALaVez
        rotulo="Recorrido de los datos"
        resultados={[
          { nombre: "Datos cargados por red", icono: "Alcance de los datos", contenido: (
      <TarjetaTablero icon={Database} titulo="Datos cargados por red" descripcion={actualizado ? `Última carga: ${fechaTexto(new Date(actualizado).toLocaleDateString("en-CA", { timeZone: "America/Bogota" }))}` : undefined} sinRelleno>
        <ul className="divide-y divide-stone-100 text-sm">
          <li className="hidden grid-cols-[2fr_1fr_1fr_1fr_3fr] gap-3 px-5 py-2 text-xs font-medium text-stone-600 md:grid" aria-hidden>
            <span>Red</span>
            <span className="text-right">Estaciones y puntos</span>
            <span className="text-right">Parámetros</span>
            <span className="text-right">Registros</span>
            <span>Periodo</span>
          </li>
          {redes.map((r) => (
            <li key={r.red} className="grid grid-cols-3 gap-x-3 gap-y-1 px-5 py-2.5 tabular-nums text-stone-700 md:grid-cols-[2fr_1fr_1fr_1fr_3fr]">
              <span className="col-span-3 font-medium text-stone-900 md:col-span-1">{REDES[r.red].nombre}</span>
              <span className="md:text-right">
                {cifra(r.estaciones)} <span className="text-xs text-stone-500 md:sr-only">estaciones</span>
              </span>
              <span className="md:text-right">
                {cifra(r.parametros)} <span className="text-xs text-stone-500 md:sr-only">parámetros</span>
              </span>
              <span className="md:text-right">
                {cifra(r.registros)} <span className="text-xs text-stone-500 md:sr-only">registros</span>
              </span>
              <span className="col-span-3 text-xs text-stone-600 md:col-span-1 md:text-sm md:text-stone-700">{intervalo(r.rango.desde, r.rango.hasta)}</span>
            </li>
          ))}
        </ul>
        {medidas.length > sinRepetidas(medidas).length && (
          <p className="border-t border-stone-100 px-5 py-2 text-xs text-stone-600">Las estaciones automáticas del aire aparecen también en Hidrometeorología con su lluvia, temperatura y humedad; en los totales se cuentan una vez.</p>
        )}
      </TarjetaTablero>
          ) },
          { nombre: "Etapas del procesamiento", icono: "Procesamiento de datos", contenido: (
      <TarjetaTablero icon={FolderTree} titulo="Etapas del procesamiento">
        <ol className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          {etapas.map((e, i) => (
            <li key={e.titulo} className="flex gap-3">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cdmb-50 text-cdmb-700 [print-color-adjust:exact]">
                <e.icono className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-stone-900">
                  {i + 1}. {e.titulo}
                </h3>
                <p className="mt-0.5 text-sm leading-relaxed text-stone-700">{e.texto}</p>
                {e.titulo === "Control de calidad" && motivos.length > 0 && (
                  <ul className="mt-1.5 divide-y divide-stone-100 text-xs text-stone-600">
                    {motivos.slice(0, 5).map(([motivo, n]) => (
                      <li key={motivo} className="flex justify-between gap-3 py-1">
                        <span>{motivo}</span>
                        <span className="font-semibold tabular-nums text-stone-900">{cifra(n)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      </TarjetaTablero>
          ) },
          { nombre: "Técnicas de análisis", icono: "Método de cálculo", contenido: (
      <TarjetaTablero icon={Sigma} titulo="Técnicas de análisis aplicadas" sinRelleno className="print:break-inside-auto!">
        <ul className="divide-y divide-stone-100 text-sm">
          <li className="hidden grid-cols-[2fr_2.4fr_1.2fr] gap-4 px-5 py-2 text-xs font-medium text-stone-600 md:grid" aria-hidden>
            <span>Técnica</span>
            <span>Resultado</span>
            <span>Pantalla</span>
          </li>
          {TECNICAS.map(([tecnica, establece, pantalla, href]) => (
            <li key={tecnica} className="grid break-inside-avoid gap-x-4 gap-y-0.5 px-5 py-2.5 text-stone-700 md:grid-cols-[2fr_2.4fr_1.2fr]">
              <span className="font-medium text-stone-900">{tecnica}</span>
              <span>{establece}</span>
              <Link prefetch={false} href={href} className="font-medium text-cdmb-700 hover:underline">
                {pantalla}
              </Link>
            </li>
          ))}
        </ul>
      </TarjetaTablero>
          ) },
        ]}
      />
      <OrigenDatos partes={[["Datos cargados por red", ORIGEN.cargados()], ["Etapas del procesamiento", ORIGEN.cargados()]]} nota="Las fórmulas de cada método están en «Técnicas de análisis»." />
    </>
  );
}
