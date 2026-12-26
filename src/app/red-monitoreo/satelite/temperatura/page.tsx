import { Suspense } from "react";
import type { Metadata } from "next";
import { ChartColumn, Gauge } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { MUNICIPIOS, PRIMER_MES, temperaturaMedida, temperaturaSatelite, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { diasDelMes, elegirMes, elegirMunicipio, extremo, nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { Destacado, Texto } from "@/components/red-monitoreo/Destacado";
import { FichaPlegada } from "@/components/red-monitoreo/FichaMetodo";
import { BarrasMensuales, CabeceraSatelite, Consultando, Enlace, FranjaFuente, SinFuente } from "@/components/red-monitoreo/Satelite";
import { PeriodoConEstaciones } from "@/components/red-monitoreo/PeriodoConEstaciones";

export const metadata: Metadata = { title: "Temperatura del aire — Red de monitoreo — CDMB" };

const grados = (v: number) => (Number.isFinite(v) ? v.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "—");
/** Con un decimal, para que la diferencia coincida con las dos cifras que se muestran. */
const redondeada = (v: number) => Math.round(v * 10) / 10;
const conSigno = (v: number) => (Number.isFinite(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${grados(Math.abs(v))} °C` : "—");

export default async function TemperaturaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const { temperatura: ultimo } = await ultimosMeses();
  const pedido = await searchParams;
  const mes = elegirMes(pedido.mes, PRIMER_MES, ultimo);
  const municipio = elegirMunicipio(pedido.municipio, MUNICIPIOS);
  const d = await temperaturaSatelite(mes);
  const lugar = d && extremo(d.puesto, mes, "frío", "cálido");

  return (
    <>
      <CabeceraSatelite
        titulo="Temperatura del aire"
        muestra="Temperatura de cada mes en la jurisdicción frente a lo normal, que es el promedio de ese mismo mes de 1991 a 2020, según el modelo de la NASA. Junto a ella, los grados que midieron las estaciones del IDEAM. Son meses terminados, no datos en tiempo real."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=temperatura&mes=${mes}${municipio ? `&municipio=${encodeURIComponent(municipio)}` : ""}` : undefined}
      />
      <FranjaFuente
        titulo={<>Datos satelitales: <Enlace href="https://power.larc.nasa.gov/">NASA POWER</Enlace></>}
        detalle="Modelo MERRA-2, que asimila observaciones de satélite · un valor por cada zona de unos 55 por 70 km"
      />
      <PeriodoConEstaciones ruta="/red-monitoreo/satelite/temperatura" mes={mes} primero={PRIMER_MES} ultimo={ultimo} municipio={municipio} medir={temperaturaMedida} />

      {municipio && (
        <Suspense key={`c${mes}${municipio}`} fallback={<Consultando>{`Consultando las estaciones de ${municipio}…`}</Consultando>}>
          <DelMunicipio mes={mes} municipio={municipio} />
        </Suspense>
      )}

      {!d ? (
        <SinFuente>La NASA no respondió o todavía no publica este mes. Vuelva a consultar en unos minutos.</SinFuente>
      ) : (
        <>
          <Destacado
            grande={!municipio}
            rotulo={municipio ? "Toda la jurisdicción, según el modelo" : "Conclusión"}
            apoyo={
              <>
                {municipio ? (
                  <p>El modelo de la NASA da un solo valor para una zona donde caben varios municipios; por eso esta cifra es de toda la jurisdicción.</p>
                ) : (
                  <Suspense key={mes} fallback={<p>Consultando la medición del IDEAM…</p>}>
                    <Medicion mes={mes} />
                  </Suspense>
                )}
                {lugar && <p>Según el modelo, es {lugar} desde 2001.</p>}
                <p>Margen: frente a la estación del aeropuerto Palonegro (281 meses, 2001 a 2025), el modelo acertó si el mes fue más caliente o más frío que lo normal en 3 de cada 4 meses, y en 9 de cada 10 cuando la diferencia superó 0,5 °C. Error medio: 0,47 °C.</p>
              </>
            }
          >
            <Texto>{`En ${nombreMes(mes)} la temperatura del aire en la jurisdicción estuvo **${grados(Math.abs(d.anomalia))} °C ${d.anomalia >= 0 ? "por encima" : "por debajo"} de lo normal** de ${soloMes(mes)} (promedio de 1991 a 2020).`}</Texto>
          </Destacado>
          <TarjetaTablero icon={ChartColumn} titulo={municipio ? "Toda la jurisdicción: cada mes frente a lo normal, últimos 24 meses" : "Cada mes frente a lo normal, últimos 24 meses"} descripcion="Grados por encima (rojo) o por debajo (azul) del promedio 1991-2020 de ese mismo mes.">
            <BarrasMensuales datos={d.serie.map((x) => ({ mes: x.mes, valor: x.anomalia }))} unidad="°C" color="#d6604d" colorBajo="#4393c3" decimales={1} />
          </TarjetaTablero>
        </>
      )}

      <Suspense key={`${mes}${municipio ?? ""}`} fallback={<Consultando>Consultando las estaciones del IDEAM…</Consultando>}>
        <Estaciones mes={mes} municipio={municipio} />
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

/** La conclusión del municipio: solo lo que midieron sus estaciones. Con varias, un rango, porque están a alturas distintas. */
async function DelMunicipio({ mes, municipio }: { mes: string; municipio: string }) {
  const filas = (await temperaturaMedida(mes))?.filter((e) => e.municipio === municipio);
  if (!filas) return null;
  if (!filas.length) return <SinFuente>El IDEAM no publica registros de temperatura de estaciones de {municipio} en {nombreMes(mes)}.</SinFuente>;
  const completas = filas.filter((e) => e.completo);
  if (!completas.length) return <SinFuente>Las estaciones de {municipio} tienen pocos días con registro en {nombreMes(mes)}: su promedio no se compara.</SinFuente>;
  const [e] = completas;
  const normal = e.temperaturaNormal?.[Number(mes.slice(5)) - 1];
  const medias = completas.map((x) => x.media);
  const frente = completas.length === 1 && typeof normal === "number" ? redondeada(e.media) - normal : null;
  return (
    <Destacado grande rotulo={`Conclusión para ${municipio}`} apoyo={completas.length > 1 && <p>Las estaciones están a alturas distintas; por eso se da el rango y no un promedio.</p>}>
      <Texto>
        {completas.length === 1
          ? `En ${nombreMes(mes)}, la estación ${e.nombre} midió en ${municipio} una temperatura media de **${grados(e.media)} °C**, con mínima de ${grados(e.minima)} °C y máxima de ${grados(e.maxima)} °C.${frente === null ? "" : ` Son ${grados(Math.abs(frente))} °C ${frente >= 0 ? "más" : "menos"} que lo normal de ${soloMes(mes)} allí.`}`
          : `En ${nombreMes(mes)}, las ${numero(completas.length)} estaciones de ${municipio} midieron temperaturas medias entre **${grados(Math.min(...medias))} y ${grados(Math.max(...medias))} °C**.`}
      </Texto>
    </Destacado>
  );
}

async function Estaciones({ mes, municipio }: { mes: string; municipio?: string }) {
  const todas = await temperaturaMedida(mes);
  if (!todas) return <SinFuente>El portal de datos del IDEAM no respondió. Vuelva a consultar en unos minutos.</SinFuente>;
  const filas = todas.filter((e) => !municipio || e.municipio === municipio);
  // Sin registro en el municipio ya lo dice la conclusión de arriba.
  if (!filas.length) return municipio ? null : <SinFuente>El IDEAM no publica registros de temperatura de las estaciones de la jurisdicción en {nombreMes(mes)}.</SinFuente>;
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
