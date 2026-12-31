import type { Metadata } from "next";
import { CalendarDays, ChartColumn, Globe } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { aerosolesSatelite, MUNICIPIOS, polvoModelo, PRIMER_MES_POLVO, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { elegirMes, elegirMunicipio, nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Columnas } from "@/components/red-monitoreo/Columnas";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { FichaPlegada } from "@/components/red-monitoreo/FichaMetodo";
import { BarrasMensuales, CabeceraSatelite, Enlace, FranjaFuente, PeriodoMes, SinFuente } from "@/components/red-monitoreo/Satelite";

export const metadata: Metadata = { title: "Polvo y aerosoles — Red de monitoreo — CDMB" };

const n = (v: number, d = 1) => v.toLocaleString("es-CO", { maximumFractionDigits: d, minimumFractionDigits: d });

/** Los aerosoles del mes frente a su promedio, comparados con las dos cifras decimales que se muestran. */
function lecturaAerosoles({ mes, valor, normal }: { mes: string; valor: number; normal: number }) {
  const sentido = Math.sign(Math.round(valor * 100) - Math.round(normal * 100));
  return {
    resultado: `En ${nombreMes(mes)}, el espesor óptico de aerosoles fue de **${n(valor, 2)}**, ${sentido < 0 ? "inferior" : sentido > 0 ? "superior" : "igual"} al promedio de ${soloMes(mes)} de 2001 a 2020 (${n(normal, 2)}).`,
    significado: `Por lo anterior, la cantidad de partículas en la columna de la atmósfera fue ${sentido < 0 ? "menor que la usual" : sentido > 0 ? "mayor que la usual" : "igual a la usual"} del mes.`,
    seguimiento: sentido > 0 ? "En consecuencia, se recomienda revisar el PM10 y el PM2.5 de las estaciones en ese mes." : "En consecuencia, no se requiere una medida; se recomienda mantener el seguimiento mensual.",
  };
}

export default async function PolvoPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const ultimos = await ultimosMeses();
  const pedido = await searchParams;
  const mes = elegirMes(pedido.mes, PRIMER_MES_POLVO, ultimos.polvo);
  const municipio = elegirMunicipio(pedido.municipio, MUNICIPIOS);
  const mesAerosoles = mes > ultimos.aerosoles ? ultimos.aerosoles : mes;
  const [polvo, aerosoles] = await Promise.all([polvoModelo(mes), aerosolesSatelite(mesAerosoles)]);
  const maximo = polvo?.dias.reduce((a, b) => (b.valor > a.valor ? b : a));
  // Por debajo de 1 µg/m³ no hay nada que graficar día por día.
  const sinPolvo = maximo !== undefined && maximo.valor < 1;

  return (
    <>
      <CabeceraSatelite
        titulo="Polvo y aerosoles"
        muestra="Polvo mineral, como el procedente del Sahara, según el modelo europeo CAMS, y aerosoles totales que mide la NASA sobre la jurisdicción. No hay medición de polvo en tierra para comprobarlo."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=polvo&mes=${mes}` : undefined}
      />
      <FranjaFuente
        titulo={<>Modelo <Enlace href="https://atmosphere.copernicus.eu/">CAMS de Copernicus</Enlace> y satélites de la <Enlace href="https://ceres.larc.nasa.gov/">NASA</Enlace></>}
        detalle="Polvo: modelo europeo, un valor por cada zona de unos 40 km (vía Open-Meteo) · Aerosoles: CERES, uno por cada zona de unos 110 km"
      />
      <PeriodoMes ruta="/red-monitoreo/satelite/polvo" mes={mes} primero={PRIMER_MES_POLVO} ultimo={ultimos.polvo} municipio={municipio} />
      <p className="text-sm text-stone-600">
        Estas cifras son de toda la jurisdicción: las fuentes dan un solo valor para zonas de 40 km o más, donde caben varios municipios{municipio ? `; por esta razón, no se dispone de una cifra propia de ${municipio}` : ""}.
      </p>

      {!polvo || !maximo ? (
        <SinFuente>El modelo de polvo no respondió. Vuelva a consultar en unos minutos.</SinFuente>
      ) : (
        <>
          <Interpretacion
            lectura={{
              resultado: `${
                sinPolvo
                  ? `En ${nombreMes(mes)} el modelo **no estimó polvo mineral apreciable** en la jurisdicción: ningún día alcanzó 1 µg/m³.`
                  : `En ${nombreMes(mes)} el polvo mineral estimado en superficie promedió **${n(polvo.valor)} µg/m³**, con un máximo diario de ${n(maximo.valor)} µg/m³ el día ${Number(maximo.fecha.slice(8))}.`
              }${polvo.anteriores ? ` El promedio de ${soloMes(mes)} de ${polvo.anteriores.anios === 1 ? "el año anterior" : `los otros ${polvo.anteriores.anios} años`} fue de ${n(polvo.anteriores.media)} µg/m³.` : ""}`,
              significado: sinPolvo
                ? "Por lo anterior, no se presentó un aporte apreciable de polvo mineral."
                : maximo.valor < 75
                  ? "Por lo anterior, el polvo estimado se mantuvo por debajo del nivel máximo diario de PM10 de la Resolución 2254 de 2017 (75 µg/m³)."
                  : "Por lo anterior, el polvo estimado alcanzó valores del orden del nivel máximo diario de PM10 de la Resolución 2254 de 2017 (75 µg/m³).",
              seguimiento: "En consecuencia, se recomienda confirmar con la medición de PM10 de las estaciones antes de relacionar un aumento con el polvo.",
            }}
          >
            <p className="mt-2 text-xs text-stone-600">Es una estimación de modelo; en las pruebas con el PM10 medido, los días de más polvo no coincidieron con más PM10.</p>
          </Interpretacion>
        </>
      )}

      <UnoALaVez
        rotulo="Resultados del polvo"
        resultados={[
          ...(polvo && !sinPolvo ? [{ nombre: "Polvo de cada día", icono: "Días con dato", contenido: (
            <TarjetaTablero icon={CalendarDays} titulo="Polvo estimado cada día" descripcion={`${nombreMes(mes)}, µg/m³`}>
              <Columnas datos={polvo.dias.map((d) => ({ etiqueta: String(Number(d.fecha.slice(8))), valor: Math.round(d.valor * 10) / 10, color: "#b08d57" }))} unidad="µg/m³" />
            </TarjetaTablero>
          ) }] : []),
          ...(polvo ? [{ nombre: "Polvo de cada mes", icono: "Comportamiento mensual", contenido: (
          <TarjetaTablero icon={ChartColumn} titulo="Polvo estimado, promedio de cada mes" descripcion="Últimos 24 meses, µg/m³">
            <BarrasMensuales datos={polvo.serie.map((x) => ({ mes: x.mes, valor: x.valor }))} unidad="µg/m³" color="#b08d57" decimales={1} />
          </TarjetaTablero>
          ) }] : []),
          { nombre: "Aerosoles, NASA", icono: "Datos satelitales", contenido: (
      aerosoles ? (
        <>
        <Interpretacion lectura={lecturaAerosoles(aerosoles)}>
          <p className="mt-2 text-xs text-stone-600">El espesor óptico incluye polvo, humo y sal a cualquier altura, no solo en el aire a nivel del suelo.{aerosoles.mes !== mes && ` La NASA aún no publica ${nombreMes(mes)}.`}</p>
        </Interpretacion>
        <TarjetaTablero icon={Globe} titulo="Aerosoles en toda la columna de aire (NASA)" descripcion="Espesor óptico a 550 nm. La raya negra es el promedio 2001-2020 de cada mes.">
          <BarrasMensuales datos={aerosoles.serie.map((x) => ({ mes: x.mes, valor: x.valor, referencia: x.normal }))} unidad="" color="#7c6f9b" decimales={2} />
        </TarjetaTablero>
        </>
      ) : (
        <SinFuente>La NASA no entregó los aerosoles. Vuelva a consultar en unos minutos.</SinFuente>
      )
          ) },
        ]}
      />
      <FichaPlegada metodo={metodo("sat-polvo")} enlace={acceso.mineria} />
    </>
  );
}
