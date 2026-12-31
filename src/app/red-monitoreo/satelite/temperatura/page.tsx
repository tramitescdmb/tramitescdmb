import { Suspense } from "react";
import type { Metadata } from "next";
import { ChartColumn, Gauge, Mountain } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { MUNICIPIOS, PRIMER_MES, temperaturaMedida, temperaturaPorMunicipio, temperaturaSatelite, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { apartamiento, diasDelMes, elegirMes, elegirMunicipio, extremo, nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Texto } from "@/components/red-monitoreo/Destacado";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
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
        muestra="Temperatura de cada mes en la jurisdicción frente a lo normal, que es el promedio de ese mismo mes de 1991 a 2020, según el modelo de la NASA. Junto a ella, los grados estimados en cada municipio y los que midieron las estaciones del IDEAM. Son meses terminados, no datos en tiempo real."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=temperatura&mes=${mes}${municipio ? `&municipio=${encodeURIComponent(municipio)}` : ""}` : undefined}
      />
      <FranjaFuente
        titulo={<>Datos satelitales: <Enlace href="https://power.larc.nasa.gov/">NASA POWER</Enlace></>}
        detalle="Modelo MERRA-2, que asimila observaciones de satélite · un valor por cada zona de unos 55 por 70 km"
      />
      <PeriodoConEstaciones ruta="/red-monitoreo/satelite/temperatura" mes={mes} primero={PRIMER_MES} ultimo={ultimo} municipio={municipio} medir={conTemperatura} />

      {municipio && (
        <Suspense key={`c${mes}${municipio}`} fallback={<Consultando>{`Calculando la temperatura de ${municipio}…`}</Consultando>}>
          <DelMunicipio mes={mes} municipio={municipio} anomalia={d?.anomalia} />
        </Suspense>
      )}

      {!d ? (
        <SinFuente>La consulta a la NASA no obtuvo respuesta o el mes aún no está publicado. Vuelva a consultar en unos minutos.</SinFuente>
      ) : (
        <>
          <Interpretacion
            sobre={municipio ? "toda la jurisdicción, según el modelo" : undefined}
            lectura={{
              resultado: `En ${nombreMes(mes)}, según el modelo de la NASA, la temperatura del aire en la jurisdicción estuvo **${grados(Math.abs(d.anomalia))} °C ${d.anomalia >= 0 ? "por encima" : "por debajo"} de lo normal** de ${soloMes(mes)} (promedio de 1991 a 2020).${lugar ? ` Según el modelo, es ${lugar} desde 2001.` : ""}`,
              ...lecturaTemperatura(d.anomalia),
            }}
          >
            <div className="mt-2 space-y-1 text-xs text-stone-600">
              {municipio ? (
                <p>Es una cifra de toda la jurisdicción: la diferencia frente a lo normal no se puede medir en cada municipio.</p>
              ) : (
                <Suspense key={mes} fallback={<p>Consultando la medición del IDEAM…</p>}>
                  <Medicion mes={mes} />
                </Suspense>
              )}
              <p>Margen: frente a la estación del aeropuerto Palonegro (281 meses, 2001 a 2025), el modelo acertó si el mes fue más caliente o más frío que lo normal en 3 de cada 4 meses, y en 9 de cada 10 cuando la diferencia superó 0,5 °C. Error medio: 0,47 °C.</p>
            </div>
          </Interpretacion>
        </>
      )}

      <UnoALaVez
        rotulo="Resultados de la temperatura"
        resultados={[
          { nombre: "Temperatura por municipio", icono: "Municipio", contenido: (
      <Suspense key={`p${mes}${municipio ?? ""}`} fallback={<Consultando>Calculando la temperatura de cada municipio…</Consultando>}>
        <PorMunicipio mes={mes} municipio={municipio} anomalia={d?.anomalia} />
      </Suspense>
          ) },
          ...(d ? [{ nombre: "Últimos 24 meses", icono: "Comportamiento mensual", contenido: (
          <TarjetaTablero icon={ChartColumn} titulo={municipio ? "Toda la jurisdicción: cada mes frente a lo normal, últimos 24 meses" : "Cada mes frente a lo normal, últimos 24 meses"} descripcion="Grados por encima (rojo) o por debajo (azul) del promedio 1991-2020 de ese mismo mes.">
            <BarrasMensuales datos={d.serie.map((x) => ({ mes: x.mes, valor: x.anomalia }))} unidad="°C" color="#d6604d" colorBajo="#4393c3" decimales={1} />
          </TarjetaTablero>
          ) }] : []),
          { nombre: "Estaciones del IDEAM", icono: "Estaciones", contenido: (
      <Suspense key={`${mes}${municipio ?? ""}`} fallback={<Consultando>Consultando las estaciones del IDEAM…</Consultando>}>
        <Estaciones mes={mes} municipio={municipio} />
      </Suspense>
          ) },
        ]}
      />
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

type Filas = Awaited<ReturnType<typeof temperaturaMedida>>;

/**
 * Cuánto se apartó el mes de lo normal, con las dos fuentes a la vista: el modelo (toda la jurisdicción) y las estaciones con
 * normal publicada. No hay dato por municipio, así que no se repite una cifra exacta en cada uno.
 */
function frenteALaNormal(filas: Filas, mes: string, modelo?: number) {
  const medidas = (filas ?? []).flatMap((e) => {
    const normal = e.temperaturaNormal?.[Number(mes.slice(5)) - 1];
    return e.completo && typeof normal === "number" ? [{ lugar: `${e.nombre} (${e.municipio})`, d: redondeada(e.media) - normal }] : [];
  });
  const delModelo = typeof modelo === "number" && Number.isFinite(modelo) ? [modelo] : [];
  const valores = [...delModelo, ...medidas.map((x) => x.d)];
  if (!valores.length) return null;
  const fuentes = [
    ...delModelo.map((v) => `modelo de la NASA, ${conSigno(redondeada(v))}`),
    ...medidas.map((x) => `${x.lugar}, ${conSigno(redondeada(x.d))}`),
  ].join("; ");
  return { ...apartamiento(valores), fuentes };
}

const NOTA_ERROR = "Al estimar cada estación sin usar sus propios datos, el error central fue de 0,3 °C (2024 a 2026).";

/** Significado y seguimiento del mes según los grados frente a lo normal; medio grado es la diferencia que el modelo distingue. */
const lecturaTemperatura = (anomalia: number) =>
  anomalia >= 0.5
    ? { significado: "Por lo anterior, el mes fue más cálido de lo normal, condición que favorece los incendios y la formación de ozono.", seguimiento: "En consecuencia, se recomienda vigilar los puntos de calor y el ozono." }
    : anomalia <= -0.5
      ? { significado: "Por lo anterior, el mes fue más frío de lo normal.", seguimiento: "En consecuencia, se recomienda continuar el seguimiento mensual." }
      : { significado: "Por lo anterior, la temperatura fue cercana a la normal.", seguimiento: "En consecuencia, no se requiere una medida; se recomienda continuar el seguimiento mensual." };

/** Qué municipios se pueden escoger: todos si el mes permite estimar; si no, los que tienen estaciones. */
const conTemperatura = async (mes: string) => (await temperaturaPorMunicipio(mes))?.municipios ?? temperaturaMedida(mes);

/**
 * La conclusión del municipio: los grados estimados según la altura y si el mes fue más cálido o más frío de lo normal en la
 * región, con el rango de las fuentes.
 */
async function DelMunicipio({ mes, municipio, anomalia }: { mes: string; municipio: string; anomalia?: number }) {
  const [estimada, filas] = await Promise.all([temperaturaPorMunicipio(mes), temperaturaMedida(mes)]);
  const propias = (filas ?? []).filter((e) => e.municipio === municipio && e.completo);
  const medido = propias.length > 0 && <p>Medido allí: {propias.map((e) => `${grados(e.media)} °C en ${e.nombre}`).join("; ")}.</p>;
  const x = estimada?.municipios.find((m) => m.municipio === municipio);
  const normal = frenteALaNormal(filas, mes, anomalia);
  if (!estimada || !x) {
    return (
      <SinFuente>
        En {nombreMes(mes)} no hay estaciones suficientes para estimar la temperatura de {municipio}.
        {propias.length > 0 && ` Medido allí: ${propias.map((e) => `${grados(e.media)} °C en ${e.nombre}`).join("; ")}.`}
        {normal && ` En la jurisdicción el mes fue ${normal.tono}: ${normal.cuanto}.`}
      </SinFuente>
    );
  }
  return (
    <Interpretacion
      sobre={municipio}
      lectura={{
        resultado: `En ${nombreMes(mes)} la temperatura media en la cabecera de ${municipio}, a ${numero(x.altura)} m de altura, fue de cerca de **${grados(x.cabecera)} °C**.${normal ? ` En la región fue un mes **${normal.tono}**.` : ""}`,
        ...(normal?.tono.includes("cálido")
          ? lecturaTemperatura(1)
          : normal?.tono.includes("frío")
            ? lecturaTemperatura(-1)
            : normal
              ? lecturaTemperatura(0)
              : { significado: "Por lo anterior, no es posible establecer si el mes fue más cálido o más frío de lo normal.", seguimiento: "En consecuencia, se recomienda continuar el seguimiento mensual." }),
      }}
    >
      <div className="mt-2 space-y-1 text-xs text-stone-600">
        {normal && <p>Frente a lo normal de {soloMes(mes)}: {normal.cuanto}. Es una cifra de la región, no propia del municipio ({normal.fuentes}).</p>}
        <p>En la mayor parte del municipio, según la altura, entre {grados(x.fria)} y {grados(x.calida)} °C.{x.cabecera > x.calida && " La cabecera tiene menor altitud que la mayor parte del municipio; por esta razón, su temperatura es mayor."}</p>
        {medido}
        <p>Es una estimación con {numero(estimada.estaciones)} estaciones del IDEAM y la altura del terreno. {NOTA_ERROR}</p>
      </div>
    </Interpretacion>
  );
}

async function PorMunicipio({ mes, municipio, anomalia }: { mes: string; municipio?: string; anomalia?: number }) {
  const [d, filas] = await Promise.all([temperaturaPorMunicipio(mes), temperaturaMedida(mes)]);
  if (!d) return <SinFuente>En {nombreMes(mes)} no hay estaciones suficientes para estimar la temperatura de cada municipio.</SinFuente>;
  const enLoBajo = d.municipios.filter((x) => x.cabecera > x.calida).map((x) => x.municipio);
  const normal = frenteALaNormal(filas, mes, anomalia);
  return (
    <TarjetaTablero icon={Mountain} titulo="Temperatura estimada en cada municipio" descripcion={`${nombreMes(mes)}. Algoritmo: gradiente altitudinal sobre las estaciones del IDEAM`}>
      {normal && <p className="mb-2 text-sm text-stone-700">Frente a lo normal de {soloMes(mes)}, en toda la jurisdicción el mes fue <b>{normal.tono}</b>: {normal.cuanto}.</p>}
      <table className="w-full text-sm">
        <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
          <tr>
            <th scope="col" className="py-1.5 font-medium">Municipio</th>
            <th scope="col" className="hidden py-1.5 pl-2 text-right font-medium sm:table-cell">Altura de la cabecera</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">En la cabecera</th>
            <th scope="col" className="py-1.5 pl-2 text-right font-medium">En la mayor parte del municipio</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums text-stone-700">
          {d.municipios.toSorted((a, b) => b.cabecera - a.cabecera).map((x) => (
            <tr key={x.municipio} className={x.municipio === municipio ? "bg-cdmb-50 [print-color-adjust:exact]" : ""} aria-current={x.municipio === municipio ? "true" : undefined}>
              <th scope="row" className="py-1.5 text-left font-medium text-stone-900">{x.municipio}</th>
              <td className="hidden py-1.5 pl-2 text-right sm:table-cell">{numero(x.altura)} m</td>
              <td className="py-1.5 pl-2 text-right font-medium">{grados(x.cabecera)} °C</td>
              <td className="py-1.5 pl-2 text-right">{grados(x.fria)} a {grados(x.calida)} °C</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-stone-500">Temperatura media del mes. Es una estimación, no una medición en cada municipio: la temperatura disminuye 5,8 °C por cada 1.000 m de altura y el nivel del mes lo fijan {numero(d.estaciones)} estaciones. {NOTA_ERROR}{enLoBajo.length > 0 && ` Cuando la cabecera tiene menor altitud que la mayor parte del municipio (${enLoBajo.join(", ")}), su cifra queda por encima del rango.`}</p>
    </TarjetaTablero>
  );
}

async function Estaciones({ mes, municipio }: { mes: string; municipio?: string }) {
  const todas = await temperaturaMedida(mes);
  if (!todas) return <SinFuente>El portal de datos del IDEAM no respondió. Vuelva a consultar en unos minutos.</SinFuente>;
  const filas = todas.filter((e) => !municipio || e.municipio === municipio);
  if (!filas.length) return <SinFuente>El IDEAM no publica registros de temperatura de las estaciones de {municipio ?? "la jurisdicción"} en {nombreMes(mes)}.</SinFuente>;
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
