import type { Metadata } from "next";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { FICHA_VISOR } from "@/lib/red-monitoreo-fichas";
import { consultarVisor } from "@/lib/red-monitoreo-visor-datos";
import { GeovisorRed } from "@/components/red-monitoreo/GeovisorRed";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Visor de la Red de Monitoreo — CDMB" };

export default async function VisorRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, descarga } = await accesoRedMonitoreo();
  if (!puede) return null;
  const visor = await consultarVisor(await searchParams);
  return (
    <div className="space-y-4">
      <TituloVista titulo="Visor de la Red de Monitoreo" muestra={FICHA_VISOR} />
      {visor ? <GeovisorRed key={`${visor.redes}|${visor.parametro}|${visor.agua}|${visor.hidro}|${visor.ultimo}|${visor.periodo.desde}|${visor.periodo.hasta}`} visor={visor} descarga={descarga} /> : <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>}
      {visor && <OrigenDatos partes={[["Visor", ORIGEN.visor()]]} />}
    </div>
  );
}
