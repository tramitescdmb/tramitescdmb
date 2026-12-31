import { Suspense } from "react";
import type { Metadata } from "next";
import { ChartColumn, CloudRain, Gauge, MapPinned } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { lluviaMedida, lluviaSatelite, MUNICIPIOS, PRIMER_MES, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { diasDelMes, elegirMes, elegirMunicipio, extremo, frenteALoNormal, lecturaFrenteALoNormal, nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { detalleLluvia } from "@/lib/red-monitoreo-detalle-datos";
import { resultadosDetalle } from "@/components/red-monitoreo/DetalleMunicipio";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { FichaPlegada } from "@/components/red-monitoreo/FichaMetodo";
import { MapaLluvia } from "@/components/red-monitoreo/MapaLluvia";
import { BarrasMensuales, CabeceraSatelite, Consultando, Enlace, FranjaFuente, PeriodoMes, SinFuente } from "@/components/red-monitoreo/Satelite";
import { partesDetalle } from "@/lib/red-monitoreo-origen";
import { CuerpoOrigen } from "@/components/red-monitoreo/OrigenDatos";

export const metadata: Metadata = { title: "Lluvia por satélite — Red de monitoreo — CDMB" };

const mm = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString("es-CO") : "sin dato");
const diferencia = (v: number, normal: number) => (Number.isFinite(v / normal) ? `${v >= normal ? "+" : "−"}${Math.abs(Math.round((v / normal - 1) * 100))} %` : "—");

export default async function LluviaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const { lluvia: ultimo } = await ultimosMeses();
  const pedido = await searchParams;
  const mes = elegirMes(pedido.mes, PRIMER_MES, ultimo);
  const municipio = elegirMunicipio(pedido.municipio, MUNICIPIOS);
  const d = await lluviaSatelite(mes, municipio);
  const acumulada = municipio ? await detalleLluvia(municipio, mes) : null;
  const donde = municipio ?? "la jurisdicción";
  const lugar = d && extremo(d.puesto, mes, "seco", "lluvioso");

  return (
    <>
      <CabeceraSatelite
        titulo="Lluvia por satélite"
        muestra="Lluvia de cada mes en los 13 municipios, estimada por satélite y ajustada con las normales del IDEAM. Junto a ella, lo que registraron las estaciones del IDEAM. Son meses terminados, no datos en tiempo real."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=lluvia&mes=${mes}${municipio ? `&municipio=${encodeURIComponent(municipio)}` : ""}` : undefined}
      />
      <FranjaFuente
        titulo={<>Datos satelitales: <Enlace href="https://gpm.nasa.gov/data/imerg">NASA IMERG</Enlace></>}
        detalle="Misión GPM · un valor por cada zona de unos 11 por 11 km · ajustado con las normales 1991-2020 del IDEAM"
      />
      <PeriodoMes ruta="/red-monitoreo/satelite" mes={mes} primero={PRIMER_MES} ultimo={ultimo} municipio={municipio} municipios={MUNICIPIOS.map((nombre) => ({ nombre }))} />

      {!d ? (
        <SinFuente>La consulta a la NASA no obtuvo respuesta o el mes aún no está publicado. Vuelva a consultar en unos minutos.</SinFuente>
      ) : (
        <>
          <Interpretacion
            lectura={{
              resultado: `En ${nombreMes(mes)} la precipitación fue de cerca de **${mm(d.total.mm)} mm** en ${donde}, **${frenteALoNormal(d.total.mm, d.total.normal)}** de ${soloMes(mes)} (${mm(d.total.normal)} mm).${lugar ? ` Según el satélite, es ${lugar} desde 2001.` : ""}`,
              ...lecturaFrenteALoNormal(d.total.mm, d.total.normal),
            }}
          >
            <div className="mt-2 space-y-1 text-xs text-stone-600">
              {municipio ? (
                <>
                  {d.celdas !== undefined && d.celdas < 1 && <p>El satélite proporciona un solo valor por cada zona de unos 11 por 11 km, más grande que {municipio}: la cifra incluye parte de su entorno.</p>}
                  <p>Margen medido: la lluvia mensual estimada para la jurisdicción difiere entre 22 y 31 % de la que midieron los pluviómetros de la CDMB y del IDEAM; en un solo punto, 36 %. No se ha medido por municipio.</p>
                </>
              ) : (
                <p>Margen: la lluvia mensual estimada para la jurisdicción difiere entre 22 y 31 % de la que midieron los pluviómetros de la CDMB y del IDEAM; en un solo punto, 36 %. Cuando el satélite difiere más de 30 % de lo normal, el aeropuerto Palonegro coincide en que fue más seco o más lluvioso en 8 de cada 10 meses.</p>
              )}
            </div>
          </Interpretacion>
        </>
      )}

      {d && (
        <TarjetaTablero icon={MapPinned} titulo="Frente a lo normal, por municipio" descripcion={nombreMes(mes)}>
          <MapaLluvia municipios={d.municipios} resaltado={municipio} />
        </TarjetaTablero>
      )}
      <UnoALaVez
        rotulo="Resultados de la lluvia"
        resultados={[
          ...(d ? [
          { nombre: "Lluvia por municipio", icono: "Municipio", contenido: (
            <TarjetaTablero icon={CloudRain} titulo="Lluvia estimada por municipio" descripcion={`${nombreMes(mes)}, en milímetros`}>
              <table className="w-full text-sm">
                <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                  <tr>
                    <th scope="col" className="py-1.5 font-medium">Municipio</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Lluvia</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Normal</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Diferencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums text-stone-700">
                  {d.municipios.toSorted((a, b) => a.mm / a.normal - b.mm / b.normal).map((x) => (
                    <tr key={x.municipio} className={x.municipio === municipio ? "bg-cdmb-50 [print-color-adjust:exact]" : ""} aria-current={x.municipio === municipio ? "true" : undefined}>
                      <th scope="row" className="py-1.5 text-left font-medium text-stone-900">{x.municipio}</th>
                      <td className="py-1.5 text-right">{mm(x.mm)}</td>
                      <td className="py-1.5 text-right">{mm(x.normal)}</td>
                      <td className="py-1.5 text-right font-medium">{diferencia(x.mm, x.normal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TarjetaTablero>
          ) },
          { nombre: "Últimos 24 meses", icono: "Comportamiento mensual", contenido: (
          <TarjetaTablero icon={ChartColumn} titulo={`Lluvia de los últimos 24 meses en ${donde}`} descripcion="Milímetros al mes. La raya negra es lo normal de cada mes.">
            <BarrasMensuales datos={d.serie.map((x) => ({ mes: x.mes, valor: x.mm, referencia: x.normal }))} unidad="mm" color="#3b82c4" />
          </TarjetaTablero>
          ) },
          ] : []),
          ...(acumulada ? resultadosDetalle([acumulada]) : []),
          { nombre: "Estaciones del IDEAM", icono: "Estaciones", contenido: (
      <Suspense key={`${mes}${municipio ?? ""}`} fallback={<Consultando>Consultando las estaciones del IDEAM…</Consultando>}>
        <Estaciones mes={mes} municipio={municipio} />
      </Suspense>
          ) },
        ]}
      />
      <FichaPlegada metodo={metodo("sat-lluvia")} enlace={acceso.mineria}>{acumulada && <CuerpoOrigen partes={partesDetalle([acumulada]).map(([n, o]) => [n, { ...o, externas: [] }])} />}</FichaPlegada>
    </>
  );
}

async function Estaciones({ mes, municipio }: { mes: string; municipio?: string }) {
  const todas = await lluviaMedida(mes);
  if (!todas) return <SinFuente>El portal de datos del IDEAM no respondió. Vuelva a consultar en unos minutos.</SinFuente>;
  const filas = todas.filter((e) => !municipio || e.municipio === municipio);
  if (!filas.length) return <SinFuente>El IDEAM no publica registros de lluvia de estaciones de {municipio ?? "la jurisdicción"} en {nombreMes(mes)}.</SinFuente>;
  const m = Number(mes.slice(5)) - 1;
  const conNormal = filas.filter((e) => e.completo && e.lluviaNormal);
  const [medido, normal] = [conNormal.reduce((t, e) => t + e.mm, 0), conNormal.reduce((t, e) => t + e.lluviaNormal![m], 0)];
  return (
    <TarjetaTablero icon={Gauge} titulo="Lo que midieron las estaciones del IDEAM" descripcion={`${nombreMes(mes)}, en milímetros`}>
      {conNormal.length > 1 && (
        <Interpretacion
          className="mb-4"
          lectura={{
            resultado: `Las ${numero(conNormal.length)} estaciones con registro casi completo y normal publicada registran en conjunto **${frenteALoNormal(medido, normal)}** de ${soloMes(mes)}.`,
            ...lecturaFrenteALoNormal(medido, normal),
          }}
        />
      )}
      <table className="w-full text-sm">
        <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
          <tr>
            <th scope="col" className="py-1.5 font-medium">Estación y municipio</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">Medido</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">Frente a su normal</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">Satélite</th>
            <th scope="col" className="hidden py-1.5 text-right font-medium sm:table-cell">Días con registro</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums text-stone-700">
          {filas.map((e) => (
            <tr key={e.codigo} className={e.completo ? "" : "text-stone-400"}>
              <th scope="row" className="py-1.5 text-left font-medium">
                <span className={e.completo ? "text-stone-900" : ""}>{e.nombre}</span>
                <span className="block text-xs font-normal">{e.municipio} · {e.entidad}<span className="sm:hidden"> · {e.dias} de {diasDelMes(mes)} días</span></span>
              </th>
              <td className="py-1.5 pl-2 text-right font-medium">{mm(e.mm)}</td>
              <td className="py-1.5 pl-2 text-right">{e.lluviaNormal && e.completo ? diferencia(e.mm, e.lluviaNormal[m]) : "—"}</td>
              <td className="py-1.5 pl-2 text-right">{mm(e.satelite)}</td>
              <td className="hidden py-1.5 text-right sm:table-cell">{e.dias} de {diasDelMes(mes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-stone-500">En gris, las estaciones a las que les faltan más días: su total no se compara.</p>
    </TarjetaTablero>
  );
}
