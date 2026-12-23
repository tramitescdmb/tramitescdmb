import { Suspense } from "react";
import type { Metadata } from "next";
import { ChartColumn, Gauge } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { PRIMER_MES, temperaturaMedida, temperaturaSatelite, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { diasDelMes, elegirMes, extremo, nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { Destacado, Texto } from "@/components/red-monitoreo/Destacado";
import { FichaPlegada } from "@/components/red-monitoreo/FichaMetodo";
import { BarrasMensuales, CabeceraSatelite, Consultando, Enlace, FranjaFuente, PeriodoMes, SinFuente } from "@/components/red-monitoreo/Satelite";

export const metadata: Metadata = { title: "Temperatura del aire — Red de monitoreo — CDMB" };

const grados = (v: number) => (Number.isFinite(v) ? v.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "—");
/** Con un decimal, para que la diferencia coincida con las dos cifras que se muestran. */
const redondeada = (v: number) => Math.round(v * 10) / 10;
const conSigno = (v: number) => (Number.isFinite(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${grados(Math.abs(v))} °C` : "—");

export default async function TemperaturaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const { temperatura: ultimo } = await ultimosMeses();
  const mes = elegirMes((await searchParams).mes, PRIMER_MES, ultimo);
  const d = await temperaturaSatelite(mes);
  const lugar = d && extremo(d.puesto, mes, "frío", "cálido");

  return (
    <>
      <CabeceraSatelite
        titulo="Temperatura del aire"
        muestra="Temperatura de cada mes en la jurisdicción frente a lo normal, que es el promedio de ese mismo mes de 1991 a 2020, según el modelo de la NASA. Junto a ella, los grados que midieron las estaciones del IDEAM. Son meses terminados, no datos en tiempo real."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=temperatura&mes=${mes}` : undefined}
      />
      <FranjaFuente
        titulo={<>Datos satelitales: <Enlace href="https://power.larc.nasa.gov/">NASA POWER</Enlace></>}
        detalle="Modelo MERRA-2, que asimila observaciones de satélite · celdas de unos 55 por 70 km"
      />
      <PeriodoMes ruta="/red-monitoreo/satelite/temperatura" mes={mes} primero={PRIMER_MES} ultimo={ultimo} />

      {!d ? (
        <SinFuente>La NASA no respondió o todavía no publica este mes. Vuelva a consultar en unos minutos.</SinFuente>
      ) : (
        <>
          <Destacado
            grande
            rotulo="Conclusión"
            apoyo={
              <>
                <Suspense key={mes} fallback={<p>Consultando la medición del IDEAM…</p>}>
                  <Medicion mes={mes} />
                </Suspense>
                {lugar && <p>Según el modelo, es {lugar} desde 2001.</p>}
                <p>Margen: frente a la estación del aeropuerto Palonegro (281 meses, 2001 a 2025), el modelo acertó si el mes fue más caliente o más frío que lo normal en 3 de cada 4 meses, y en 9 de cada 10 cuando la diferencia superó 0,5 °C. Error medio: 0,47 °C.</p>
              </>
            }
          >
            <Texto>{`En ${nombreMes(mes)} la temperatura del aire en la jurisdicción estuvo **${grados(Math.abs(d.anomalia))} °C ${d.anomalia >= 0 ? "por encima" : "por debajo"} de lo normal** de ${soloMes(mes)} (promedio de 1991 a 2020).`}</Texto>
          </Destacado>
          <TarjetaTablero icon={ChartColumn} titulo="Cada mes frente a lo normal, últimos 24 meses" descripcion="Grados por encima (rojo) o por debajo (azul) del promedio 1991-2020 de ese mismo mes.">
            <BarrasMensuales datos={d.serie.map((x) => ({ mes: x.mes, valor: x.anomalia }))} unidad="°C" color="#d6604d" colorBajo="#4393c3" decimales={1} />
          </TarjetaTablero>
        </>
      )}

      <Suspense key={mes} fallback={<Consultando>Consultando las estaciones del IDEAM…</Consultando>}>
        <Estaciones mes={mes} />
      </Suspense>
      <FichaPlegada metodo={metodo("sat-temperatura")} enlace={acceso.mineria} />
    </>
  );
}

/** Los grados medidos y los normales del mismo sitio, para que se vea qué se compara contra qué. */
async function Medicion({ mes }: { mes: string }) {
  const filas = (await temperaturaMedida(mes))?.filter((e) => e.completo && e.temperaturaNormal) ?? [];
  const e = filas.find((x) => x.nombre === "Aeropuerto Palonegro") ?? filas[0];
  const normal = e?.temperaturaNormal?.[Number(mes.slice(5)) - 1];
  if (!e || typeof normal !== "number") return null;
  const diferencia = redondeada(e.media) - normal;
  return (
    <p>
      <Texto>{`Medido en la estación ${e.nombre} (${e.municipio}): **${grados(e.media)} °C** de temperatura media; lo normal de ${soloMes(mes)} allí es **${grados(normal)} °C** (${grados(Math.abs(diferencia))} °C ${diferencia >= 0 ? "más" : "menos"}).`}</Texto>
    </p>
  );
}

async function Estaciones({ mes }: { mes: string }) {
  const filas = await temperaturaMedida(mes);
  if (!filas) return <SinFuente>El portal de datos del IDEAM no respondió. Vuelva a consultar en unos minutos.</SinFuente>;
  if (!filas.length) return <SinFuente>El IDEAM no publica registros de temperatura de las estaciones de la jurisdicción en {nombreMes(mes)}.</SinFuente>;
  const m = Number(mes.slice(5)) - 1;
  return (
    <TarjetaTablero icon={Gauge} titulo="Lo que midieron las estaciones del IDEAM" descripcion={`${nombreMes(mes)}, grados medidos frente a lo normal de cada estación`}>
      <table className="w-full text-sm">
        <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
          <tr>
            <th scope="col" className="py-1.5 font-medium">Estación y municipio</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">Media del mes</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">Normal</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">Diferencia</th>
            <th scope="col" className="hidden py-1.5 pl-2 text-right font-medium sm:table-cell">Mínima</th>
            <th scope="col" className="hidden py-1.5 pl-2 text-right font-medium sm:table-cell">Máxima</th>
            <th scope="col" className="hidden py-1.5 text-right font-medium sm:table-cell">Días con registro</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums text-stone-700">
          {filas.map((e) => {
            const normal = e.temperaturaNormal?.[m];
            return (
            <tr key={e.codigo} className={e.completo ? "" : "text-stone-400"}>
              <th scope="row" className="py-1.5 text-left font-medium">
                <span className={e.completo ? "text-stone-900" : ""}>{e.nombre}</span>
                <span className="block text-xs font-normal">{e.municipio} · {e.entidad}<span className="sm:hidden"> · {e.dias} de {diasDelMes(mes)} días</span></span>
              </th>
              <td className="py-1.5 pl-2 text-right font-medium">{grados(e.media)}</td>
              <td className="py-1.5 pl-2 text-right">{typeof normal === "number" ? grados(normal) : "—"}</td>
              <td className="py-1.5 pl-2 text-right">{typeof normal === "number" && e.completo ? conSigno(redondeada(e.media) - normal) : "—"}</td>
              <td className="hidden py-1.5 pl-2 text-right sm:table-cell">{grados(e.minima)}</td>
              <td className="hidden py-1.5 pl-2 text-right sm:table-cell">{grados(e.maxima)}</td>
              <td className="hidden py-1.5 text-right sm:table-cell">{e.dias} de {diasDelMes(mes)}</td>
            </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-stone-500">En grados Celsius. «Normal» es la temperatura media de ese mes entre 1991 y 2020; el IDEAM solo la publica para algunas estaciones. En gris, las estaciones a las que les faltan más días.</p>
    </TarjetaTablero>
  );
}
