import { Suspense } from "react";
import type { Metadata } from "next";
import { Globe, Wind } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { MUNICIPIOS, PRIMER_MES, ultimosMeses, vientoMedido, vientoSatelite } from "@/lib/red-monitoreo-satelite";
import { diasDelMes, elegirMes, elegirMunicipio, nombreMes, rosa, SECTORES } from "@/lib/red-monitoreo-satelite-calculos";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { FichaPlegada } from "@/components/red-monitoreo/FichaMetodo";
import { CabeceraSatelite, Consultando, Enlace, FranjaFuente, RosaViento, SinFuente } from "@/components/red-monitoreo/Satelite";
import { PeriodoConEstaciones } from "@/components/red-monitoreo/PeriodoConEstaciones";

export const metadata: Metadata = { title: "Viento — Red de monitoreo — CDMB" };

const velocidad = (v: number) => v.toLocaleString("es-CO", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const PALONEGRO = "0023195502";

export default async function VientoPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const { viento: ultimo } = await ultimosMeses();
  const pedido = await searchParams;
  const mes = elegirMes(pedido.mes, PRIMER_MES, ultimo);
  const municipio = elegirMunicipio(pedido.municipio, MUNICIPIOS);

  return (
    <>
      <CabeceraSatelite
        titulo="Viento"
        muestra="Dirección y velocidad del viento de cada mes en las estaciones automáticas de la jurisdicción, junto al viento regional que calcula el modelo de la NASA. Son meses terminados, no datos en tiempo real."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=viento&mes=${mes}${municipio ? `&municipio=${encodeURIComponent(municipio)}` : ""}` : undefined}
      />
      <FranjaFuente
        titulo={<>Estaciones del <Enlace href="https://www.datos.gov.co/d/sgfv-3yp8">IDEAM</Enlace> y modelo de la <Enlace href="https://power.larc.nasa.gov/">NASA</Enlace></>}
        detalle="El viento de los municipios es el medido; el de la NASA es regional"
      />
      <PeriodoConEstaciones ruta="/red-monitoreo/satelite/viento" mes={mes} primero={PRIMER_MES} ultimo={ultimo} municipio={municipio} medir={vientoMedido} />
      <UnoALaVez
        rotulo="Resultados del viento"
        resultados={[
          { nombre: "Viento en cada estación", icono: "Viento", contenido: (
      <Suspense key={`m${mes}${municipio ?? ""}`} fallback={<Consultando>Consultando las estaciones del IDEAM…</Consultando>}>
        <Medido mes={mes} municipio={municipio} />
      </Suspense>
          ) },
          { nombre: "Viento regional, modelo NASA", icono: "Datos satelitales", contenido: (
      <Suspense key={`n${mes}`} fallback={<Consultando>Consultando el modelo de la NASA…</Consultando>}>
        <Regional mes={mes} />
      </Suspense>
          ) },
        ]}
      />
      <FichaPlegada metodo={metodo("sat-viento")} enlace={acceso.mineria} />
    </>
  );
}

const predominio = (sectores: number[]) => {
  const r = rosa(sectores);
  return { sector: SECTORES[r.dominante], porcentaje: Math.round(r.porcentajes[r.dominante]) };
};

async function Medido({ mes, municipio }: { mes: string; municipio?: string }) {
  const todas = await vientoMedido(mes);
  if (!todas) return <SinFuente>El portal de datos del IDEAM no respondió. Vuelva a consultar en unos minutos.</SinFuente>;
  const estaciones = todas.filter((e) => !municipio || e.municipio === municipio);
  if (!estaciones.length) return <SinFuente>El IDEAM no publica registros de viento de estaciones de {municipio ?? "la jurisdicción"} en {nombreMes(mes)}.</SinFuente>;
  const principal = estaciones.find((e) => e.codigo === PALONEGRO && e.completo) ?? estaciones.toSorted((a, b) => b.dias - a.dias)[0];
  const p = predominio(principal.sectores);
  return (
    <>
      <Interpretacion
        lectura={{
          resultado: `En ${nombreMes(mes)}, en la estación ${principal.nombre} (${principal.municipio}) predominó el viento del **${p.sector}** (${p.porcentaje} % del tiempo), con **${velocidad(principal.media)} m/s** de velocidad media y un máximo registrado de ${velocidad(principal.maxima)} m/s.`,
          significado: `Por lo anterior, en ese sitio el aire se desplazó principalmente desde el ${p.sector}, y las fuentes ubicadas en esa dirección son las que más pueden influir allí.`,
          seguimiento: "En consecuencia, se recomienda revisar esas fuentes cuando aumente la concentración de un contaminante en la zona.",
        }}
      />
      <TarjetaTablero icon={Wind} titulo="Viento medido en cada estación" descripcion="El sector señala la dirección de procedencia del viento">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {estaciones.map((e) => {
            const x = predominio(e.sectores);
            return (
              <li key={e.codigo} className="flex break-inside-avoid items-center gap-3 rounded-md border border-stone-200 p-3">
                <RosaViento sectores={e.sectores} titulo={e.nombre} />
                <div className="min-w-0 text-xs text-stone-600">
                  <p className="text-sm font-semibold text-stone-900">{e.nombre}</p>
                  <p>{e.municipio} · {e.entidad}</p>
                  <p className="mt-1">Del {x.sector}: {x.porcentaje} %</p>
                  <p>Media: {velocidad(e.media)} m/s</p>
                  <p>Máxima: {velocidad(e.maxima)} m/s</p>
                  <p className={e.completo ? "" : "text-amber-700"}>{e.dias} de {diasDelMes(mes)} días</p>
                </div>
              </li>
            );
          })}
        </ul>
      </TarjetaTablero>
    </>
  );
}

async function Regional({ mes }: { mes: string }) {
  const r = await vientoSatelite(mes);
  if (!r) return <SinFuente>La consulta a la NASA no obtuvo respuesta o el mes aún no está publicado.</SinFuente>;
  const p = predominio(r.sectores);
  return (
    <>
      <Interpretacion
        lectura={{
          resultado: `En ${nombreMes(mes)}, según el modelo de la NASA, predominó el viento del **${p.sector}** (${p.porcentaje} % de las horas), con **${velocidad(r.media)} m/s** de velocidad media.`,
          significado: `Por lo anterior, en la escala regional el aire se desplazó principalmente desde el ${p.sector}; este resultado no describe el viento de un municipio.`,
          seguimiento: "En consecuencia, para un sitio en particular se recomienda utilizar la medición de sus estaciones.",
        }}
      />
      <TarjetaTablero icon={Globe} titulo="Viento regional según el modelo de la NASA" descripcion={`${nombreMes(mes)}, un solo valor para una zona de unos 55 por 70 km`}>
        <div className="flex flex-wrap items-center gap-5">
          <RosaViento sectores={r.sectores} titulo="Modelo de la NASA" />
          <p className="min-w-0 flex-1 basis-72 text-sm text-stone-600">El modelo no representa los valles: frente a los anemómetros del SVCA (2024 y 2025), la dirección difirió entre 41° y 76° y la velocidad fue cercana a la mitad de la medida.</p>
        </div>
      </TarjetaTablero>
    </>
  );
}
