import { Suspense } from "react";
import type { Metadata } from "next";
import { Globe, Wind } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { PRIMER_MES, ultimosMeses, vientoMedido, vientoSatelite } from "@/lib/red-monitoreo-satelite";
import { diasDelMes, elegirMes, nombreMes, rosa, SECTORES } from "@/lib/red-monitoreo-satelite-calculos";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { Destacado, Texto } from "@/components/red-monitoreo/Destacado";
import { FichaPlegada } from "@/components/red-monitoreo/FichaMetodo";
import { CabeceraSatelite, Consultando, Enlace, FranjaFuente, PeriodoMes, RosaViento, SinFuente } from "@/components/red-monitoreo/Satelite";

export const metadata: Metadata = { title: "Viento — Red de monitoreo — CDMB" };

const velocidad = (v: number) => v.toLocaleString("es-CO", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const PALONEGRO = "0023195502";

export default async function VientoPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const { viento: ultimo } = await ultimosMeses();
  const mes = elegirMes((await searchParams).mes, PRIMER_MES, ultimo);

  return (
    <>
      <CabeceraSatelite
        titulo="Viento"
        muestra="Dirección y velocidad del viento de cada mes en las estaciones automáticas de la jurisdicción, junto al viento regional que calcula el modelo de la NASA. Son meses terminados, no datos en tiempo real."
        csv={acceso.descarga ? `/api/red-monitoreo/satelite?dato=viento&mes=${mes}` : undefined}
      />
      <FranjaFuente
        titulo={<>Estaciones del <Enlace href="https://www.datos.gov.co/d/sgfv-3yp8">IDEAM</Enlace> y modelo de la <Enlace href="https://power.larc.nasa.gov/">NASA</Enlace></>}
        detalle="El viento de los municipios es el medido; el de la NASA es regional"
      />
      <PeriodoMes ruta="/red-monitoreo/satelite/viento" mes={mes} primero={PRIMER_MES} ultimo={ultimo} />
      <Suspense key={`m${mes}`} fallback={<Consultando>Consultando las estaciones del IDEAM…</Consultando>}>
        <Medido mes={mes} />
      </Suspense>
      <Suspense key={`n${mes}`} fallback={<Consultando>Consultando el modelo de la NASA…</Consultando>}>
        <Regional mes={mes} />
      </Suspense>
      <FichaPlegada metodo={metodo("sat-viento")} enlace={acceso.mineria} />
    </>
  );
}

const predominio = (sectores: number[]) => {
  const r = rosa(sectores);
  return { sector: SECTORES[r.dominante], porcentaje: Math.round(r.porcentajes[r.dominante]) };
};

async function Medido({ mes }: { mes: string }) {
  const estaciones = await vientoMedido(mes);
  if (!estaciones) return <SinFuente>El portal de datos del IDEAM no respondió. Vuelva a consultar en unos minutos.</SinFuente>;
  if (!estaciones.length) return <SinFuente>El IDEAM no publica registros de viento de las estaciones de la jurisdicción en {nombreMes(mes)}.</SinFuente>;
  const principal = estaciones.find((e) => e.codigo === PALONEGRO && e.completo) ?? estaciones.toSorted((a, b) => b.dias - a.dias)[0];
  const p = predominio(principal.sectores);
  return (
    <>
      <Destacado grande rotulo="Conclusión">
        <Texto>{`En ${nombreMes(mes)}, en la estación ${principal.nombre} (${principal.municipio}) predominó el viento del **${p.sector}** (${p.porcentaje} % del tiempo), con **${velocidad(principal.media)} m/s** de velocidad media y un máximo registrado de ${velocidad(principal.maxima)} m/s.`}</Texto>
      </Destacado>
      <TarjetaTablero icon={Wind} titulo="Viento medido en cada estación" descripcion="El gajo apunta a donde viene el viento">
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
  if (!r) return <SinFuente>La NASA no respondió o todavía no publica este mes.</SinFuente>;
  const p = predominio(r.sectores);
  return (
    <TarjetaTablero icon={Globe} titulo="Viento regional según el modelo de la NASA" descripcion={`${nombreMes(mes)}, celda de unos 55 por 70 km`}>
      <div className="flex flex-wrap items-center gap-5">
        <RosaViento sectores={r.sectores} titulo="Modelo de la NASA" />
        <div className="min-w-0 flex-1 basis-72 space-y-2 text-sm text-stone-700">
          <p>Predomina el viento del {p.sector} ({p.porcentaje} % de las horas), con {velocidad(r.media)} m/s de media.</p>
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">El modelo no sigue los valles: frente a los anemómetros del SVCA (2024 y 2025) la dirección difirió entre 41° y 76° y la velocidad fue cerca de la mitad de la medida. No describe el viento de un municipio.</p>
        </div>
      </div>
    </TarjetaTablero>
  );
}
