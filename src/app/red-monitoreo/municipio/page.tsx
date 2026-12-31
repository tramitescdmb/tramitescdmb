import type { Metadata } from "next";
import { loPermitido } from "@/lib/red-monitoreo-rios";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, Lightbulb, MapPin, Target, TriangleAlert } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import { avanceAgua } from "@/lib/red-monitoreo-avance-datos";
import { detalleMunicipios } from "@/lib/red-monitoreo-detalle-datos";
import { interpretar } from "@/lib/red-monitoreo-interpretacion";
import { ejemploIca7, leerPeriodoPanorama, panorama, periodosPanorama } from "@/lib/red-monitoreo-panorama";
import { cifrasPanel, fechasVista, subtitulo, totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { claseAgua, VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { sustentoPanorama } from "@/lib/red-monitoreo-sustento";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { CargaLugar } from "@/components/red-monitoreo/CargaLugar";
import { EmblemaFicha } from "@/components/red-monitoreo/EmblemaFicha";
import { EncabezadoImpreso } from "@/components/red-monitoreo/EncabezadoInforme";
import { FiltroMunicipio } from "@/components/red-monitoreo/FiltroMunicipio";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { resultadosDetalle } from "@/components/red-monitoreo/DetalleMunicipio";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Icono } from "@/components/red-monitoreo/iconos";
import { MapaMunicipio } from "@/components/red-monitoreo/MapaMunicipio";
import { DescripcionDe, HOJA } from "@/components/red-monitoreo/Marco";
import { PeriodoPanorama } from "@/components/red-monitoreo/PeriodoPanorama";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { Sustento } from "@/components/red-monitoreo/Sustento";
import { EXTERNAS_VISTA, partesDetalle } from "@/lib/red-monitoreo-origen";
import { CuerpoOrigen } from "@/components/red-monitoreo/OrigenDatos";
import { SismosLugar } from "@/components/red-monitoreo/SismosLugar";
import { ORIGEN } from "@/lib/red-monitoreo-origen";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";
import { cifraSismos, sismosDelLugar } from "@/lib/red-monitoreo-sismos-panel";

export const metadata: Metadata = { title: "Ficha ambiental de la jurisdicción — Red de monitoreo — CDMB" };

/** En toda la jurisdicción hay más de cien puntos evaluados: se muestran los de menor cumplimiento. */
const MAX_PUNTOS = 20;

export default async function MunicipioPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, verTablas } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const { nombre } = sp;
  const periodos = await periodosPanorama();
  const periodo = leerPeriodoPanorama(sp, periodos?.limites);
  const p = await panorama(periodo);
  const f = p.municipios.find((x) => x.municipio === nombre) ?? totalJurisdiccion(p);
  const m = f.municipio || null;
  const ejemplo = await ejemploIca7(p.puntos, m);
  const lugar = m ?? "la jurisdicción";
  const de = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (m ? x.municipio === m : x.municipio));
  const puntos = de(p.puntos);
  const focos = de(p.focos);
  const evaluados = de(p.prioridades);
  const tramos = m ? evaluados : evaluados.slice(0, MAX_PUNTOS);
  const categorias = [...new Map(puntos.map((x) => [x.categoria.nombre, x.categoria])).values()];

  const lecturas = interpretar(p, f);
  const fechas = fechasVista(p);
  const detalle = m ? (await detalleMunicipios(p, await avanceAgua(periodo), [m]))[m] : [];
  const carga = { lugar, puntos, frases: lecturas.carga, interno: verTablas, conMunicipio: !m, conLectura: true };
  const calculos = sustentoPanorama(p, f, ejemplo);
  const envio = await leerSismos();
  return (
    <div className={HOJA}>
      <div data-guia="municipio" className="space-y-3 print:contents">
      {periodos && <PeriodoPanorama ruta="/red-monitoreo/municipio" filtros={{ nombre: m }} periodo={periodo} {...periodos} />}
      <FiltroMunicipio municipios={p.municipios.map((x) => x.municipio)} elegido={m} enlace={(x) => `/red-monitoreo/municipio?${direccionRed({ nombre: x, ...periodo })}`} />
      </div>
      <header data-guia="titulo" className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-80">
          <Link prefetch={false} href={`/red-monitoreo/panorama?${direccionRed({ ...periodo })}`} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline print:hidden">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Panorama de la jurisdicción
          </Link>
          <div className="mt-1 flex items-center gap-4">
            <EmblemaFicha className="h-16 w-16 sm:h-[72px] sm:w-[72px]" />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold leading-tight text-stone-900">Ficha ambiental de {lugar}</h1>
              <p className="text-sm text-stone-600">{subtitulo(f)}. {fechas.relieve}.</p>
            </div>
          </div>
        </div>
        <div data-guia="descargas" className="print:hidden"><BotonImprimir texto="Ficha (PDF)" /></div>
      </header>
      <div className="flex flex-wrap"><DescripcionDe seccion="Ficha ambiental" /></div>
      <EncabezadoImpreso filas={[[m ? "Municipio" : "Territorio", m ?? "Jurisdicción de la CDMB, 13 municipios"], ["Periodo", fechas.relieve.replace("Datos usados: ", "")], ["Fuentes", `Red de monitoreo de la CDMB, NASA IMERG, NASA FIRMS, IDEAM${envio ? ", USGS, Observatorio Sismológico" : ""}`]]} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] print:grid-cols-2">
        <TarjetaTablero icon={MapPin} titulo={m ? "Red de monitoreo en el municipio" : "Red de monitoreo en la jurisdicción"}>
          <MapaMunicipio municipio={m} puntos={puntos} focos={focos} />
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 border border-stone-900 bg-white" aria-hidden />Estación de aire</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-stone-900 bg-white" aria-hidden />Punto de agua</li>
            {focos.length > 0 && <li className="flex items-center gap-1.5"><svg viewBox="0 0 8 7" className="h-3 w-3" aria-hidden><path d="M4,0l4,7h-8z" fill="#c2410c" /></svg>Punto de calor</li>}
            {categorias.map((c) => (
              <li key={c.nombre} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />{c.nombre}</li>
            ))}
          </ul>
        </TarjetaTablero>
        <dl className="grid auto-rows-fr gap-2">
          {[...cifrasPanel(p, f), ...(envio ? [cifraSismos(envio, m, periodo)] : [])].map((d) => (
            <div key={d.rotulo} className="flex overflow-hidden rounded-md border border-stone-200 bg-white">
              <span className="w-2 flex-none [print-color-adjust:exact]" style={{ backgroundColor: d.color?.fondo ?? "#d6d3c9" }} aria-hidden />
              <div className="grid flex-1 items-center gap-x-4 px-4 py-2 sm:grid-cols-[13rem_minmax(0,1fr)] print:grid-cols-[11rem_minmax(0,1fr)]">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-stone-600"><Icono de={d.icono} className="h-4 w-4 text-cdmb-600" />{d.rotulo}</dt>
                  <dd className="text-xl font-semibold leading-tight tabular-nums text-stone-900">{d.valor}</dd>
                </div>
                <dd className="text-xs leading-snug text-stone-600">{d.detalle}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>

      <UnoALaVez
        rotulo="Datos de la ficha"
        resultados={[
          { nombre: "Interpretación de los datos", icono: "Interpretación", contenido: (
      <TarjetaTablero icon={Lightbulb} titulo={`Interpretación de los datos de ${lugar}`} className="print:break-inside-auto!">
        <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2 print:grid-cols-2">
          {(["agua", "lluvia", "incendios", "territorio"] as ClaveVista[]).filter((k) => lecturas[k].length > 0).map((k) => (
            <div key={k} className="print:break-inside-avoid">
              <dt className="text-sm font-semibold text-stone-900">{VISTAS_RELIEVE[k].nombre}{fechas[k] && <span className="font-normal text-stone-600">, {fechas[k]}</span>}</dt>
              {lecturas[k].map((t) => <dd key={t} className="text-sm leading-relaxed text-stone-700">{t}</dd>)}
            </div>
          ))}
        </dl>
      </TarjetaTablero>
          ) },
          { nombre: "Carga contaminante", contenido: (
            <CargaLugar parte="comparacion" {...carga} />
          ) },
          ...(puntos.some((x) => x.carga) ? [{ nombre: "Cálculo de la carga", icono: "Fórmula", contenido: <CargaLugar parte="calculo" {...carga} /> }] : []),
          ...(tramos.length > 0 && p.rangoAgua ? [{ nombre: "Cumplimiento por punto", icono: "Objetivos de calidad", contenido: (
        <TarjetaTablero icon={Target} titulo="Cumplimiento de los objetivos de calidad por punto" descripcion={`${intervalo(p.rangoAgua.desde, p.rangoAgua.hasta)}${tramos.length < evaluados.length ? `. Los ${tramos.length} puntos con menor cumplimiento, de ${evaluados.length} evaluados` : ""}`} detalle={<Presentacion item={{ algoritmo: "Porcentaje de resultados que cumplen el objetivo de calidad del tramo", mide: "Resultados de laboratorio y de campo que cumplen, sobre los evaluados, de menor a mayor.", objetivo: `Mostrar qué puntos de las corrientes de ${m ? "este municipio" : "la jurisdicción"} requieren atención y por cuál parámetro.` }} />}>
          <Extenso total={plural(tramos.length, "punto", "puntos")}>
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr><th scope="col" className="py-2 pr-3 font-medium">Punto</th><th scope="col" className="px-3 font-medium">Corriente y uso</th><th scope="col" className="w-48 px-3 font-medium">Cumple</th><th scope="col" className="pl-3 font-medium">Parámetro más alejado de su objetivo</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {tramos.map((t) => (
                  <tr key={t.id}>
                    <th scope="row" className="py-2 pr-3 text-left font-medium text-stone-900">{t.nombre.includes(t.codigo) ? t.nombre : `${t.codigo} · ${t.nombre}`}</th>
                    <td className="px-3 text-stone-700">{t.corriente}, {t.uso.toLowerCase()}{!m && `, ${t.municipio}`}</td>
                    <td className="px-3">
                      <span className="flex items-center gap-2">
                        <span className={`h-2 flex-1 overflow-hidden rounded-full [print-color-adjust:exact] ${t.cumplen ? "bg-stone-100" : "bg-red-500"}`}><span className="block h-full rounded-full [print-color-adjust:exact]" style={{ width: `${(t.cumplen / t.evaluados) * 100}%`, backgroundColor: claseAgua(t.cumplen / t.evaluados).fondo }} /></span>
                        <span className={`w-20 flex-none text-right text-xs tabular-nums ${t.cumplen ? "text-stone-900" : "font-semibold text-red-700"}`}>{!t.cumplen && <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-label="No cumple" />}{t.cumplen} de {t.evaluados}</span>
                      </span>
                    </td>
                    <td className="pl-3 text-stone-700">{t.peor ? <>{t.peor.parametro}: <strong className="font-semibold text-stone-900">{`${numero(t.peor.valor)} ${t.peor.unidad}`.trim()}</strong>; {loPermitido(t.peor.objetivo, t.peor.unidad)}. No cumple.{t.peor.cuando && <span className="mt-0.5 block text-xs text-stone-600">{t.peor.cuando}.</span>}</> : "Ninguno por fuera de su objetivo"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Extenso>
          <p className="mt-3 text-xs text-stone-600">Con varias muestras en el periodo, el valor de cada parámetro es el central (mediana).</p>
        </TarjetaTablero>
          ) }] : []),
          ...(m && puntos.length > 0 ? [{ nombre: "Última medición de cada punto", icono: "Último día con datos", contenido: (
        <TarjetaTablero icon={ClipboardCheck} titulo="Última medición de cada punto">
          <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
            {puntos.map((x) => (
              <li key={x.id} className="flex items-center gap-3 border-b border-stone-100 py-2">
                <span className="flex h-8 w-12 flex-none items-center justify-center rounded text-sm font-semibold [print-color-adjust:exact]" style={{ backgroundColor: x.categoria.fondo, color: x.categoria.texto }}>{x.valor}</span>
                <span className="min-w-0 text-xs text-stone-600"><span className="block truncate text-sm font-medium text-stone-900" title={x.nombre}>{x.nombre.includes(x.codigo) ? x.nombre : `${x.codigo} · ${x.nombre}`}</span>{x.red === "AIRE" ? "ICA del aire" : "ICA7 del agua"}, {fechaTexto(x.fecha)}</span>
              </li>
            ))}
          </ul>
        </TarjetaTablero>
          ) }] : []),
          ...(envio ? [{ nombre: "Sismos", icono: "Sismos", contenido: <SismosLugar datos={sismosDelLugar(envio, m, periodo)} lugar={lugar} municipio={m} /> }] : []),
          ...resultadosDetalle(detalle),
        ]}
      />
      <Plegado opcional titulo={`Sustento técnico: ${verTablas ? "tablas, campos, fórmulas" : "datos, fórmulas"} y entidades de origen`}>
        <Sustento interno={verTablas} calculos={calculos} />
        <div className="mt-6 border-t border-stone-200 pt-6">
          <CuerpoOrigen partes={partesDetalle(detalle)} externas={EXTERNAS_VISTA.relieve} sin={calculos.flatMap((x) => x.formulas.map((y) => y.latex))} />
          {envio && <CuerpoOrigen partes={[["Sismos", ORIGEN.sismos()], ["Movimiento del suelo", ORIGEN.sismosMovimiento()]]} />}
        </div>
      </Plegado>
    </div>
  );
}
