import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { fechaValida, parametroDe, sumarDias } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo, catalogoRed, direccionRed, disponibilidad, type Busqueda } from "@/lib/red-monitoreo-datos";
import { FICHA_SEMANAL } from "@/lib/red-monitoreo-fichas";
import { archivoSemana, armarSemana, contaminanteSemana, CONTAMINANTES_SEMANA, estacionesSemana, semanaDe, ultimaSemana } from "@/lib/red-monitoreo-semanal";
import { DescargarReporte } from "@/components/red-monitoreo/DescargarReporte";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Alcance } from "@/components/red-monitoreo/UltimoDato";
import { CampoFecha } from "@/components/red-monitoreo/SelectorFecha";
import { PestanasInforme } from "@/components/red-monitoreo/PestanasInforme";
import { ID_REPORTE, ReporteSemanal } from "@/components/red-monitoreo/ReporteSemanal";
import { Icono, Rotulo } from "@/components/red-monitoreo/iconos";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Reporte semanal — Red de monitoreo — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const PASO = "inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50";
const AVISO = "rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600";

export default async function ReporteSemanalPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const [sp, { estaciones, series, meses }, config] = await Promise.all([searchParams, catalogoRed(), getConfiguracionSitio()]);
  const contaminante = contaminanteSemana([sp.contaminante].flat()[0]);
  const disponible = disponibilidad(series.filter((s) => s.estacionId.startsWith("AIRE:") && s.parametro === contaminante.codigo));
  const encabezado = (
    <div className="space-y-5 print:hidden">
      <TituloVista titulo="Informes" muestra={FICHA_SEMANAL} seccion="Reporte semanal" />
      <PestanasInforme actual="SEMANAL" />
    </div>
  );
  if (!disponible) {
    return (
      <div className="space-y-5">
        {encabezado}
        <p className={AVISO}>Sin datos registrados.</p>
      </div>
    );
  }
  const pedida = fechaValida([sp.semana].flat()[0]);
  const rango = pedida ? semanaDe(pedida) : ultimaSemana(disponible.hasta);
  const reporte = await armarSemana(contaminante, rango, estacionesSemana(estaciones, series, contaminante.codigo, rango));
  const hay = reporte.estaciones.some((e) => e.dias.some((d) => d.valor !== null));
  const enlace = (semana: string) => `/red-monitoreo/informes/semanal?${direccionRed({ contaminante: contaminante.codigo, semana })}`;
  const [anterior, siguiente] = [sumarDias(rango.desde, -7), sumarDias(rango.desde, 7)];

  return (
    <div className="space-y-5">
      <style>{`@media print { @page { size: letter landscape; margin: 8mm } body { background: #fff } header { display: none } }`}</style>
      {encabezado}
      <form key={`${contaminante.codigo}${rango.desde}`} action="/red-monitoreo/informes/semanal" className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-3 print:hidden">
        <CampoFecha name="semana" rotulo="Semana que contiene el día" inicial={pedida ?? disponible.hasta} limites={disponible} meses={meses.AIRE} />
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Contaminante</Rotulo>
          <select name="contaminante" defaultValue={contaminante.codigo} className={CAMPO}>
            {CONTAMINANTES_SEMANA.map((c) => (
              <option key={c.codigo} value={c.codigo}>
                {c.sigla}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><Search className="h-4 w-4" aria-hidden />Consultar</button>
        <div className="col-span-full flex flex-wrap items-center gap-2">
          {anterior >= semanaDe(disponible.desde).desde && (
            <Link prefetch={false} href={enlace(anterior)} className={PASO}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Semana anterior
            </Link>
          )}
          {siguiente <= disponible.hasta && (
            <Link prefetch={false} href={enlace(siguiente)} className={PASO}>
              Semana siguiente
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
          <Alcance disponible={disponible} />
        </div>
      </form>

      <section className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-stone-900"><Icono de="Reporte semanal del aire" className="h-5 w-5 text-cdmb-600" />Reporte semanal de {contaminante.sigla}</h2>
          <p className="text-sm text-stone-600">{reporte.periodo}</p>
        </div>
        {hay && <DescargarReporte id={ID_REPORTE} archivo={archivoSemana(contaminante, reporte.numero, rango)} />}
      </section>
      {hay ? <ReporteSemanal reporte={reporte} logoUrl={config.logoUrl} /> : <p className={AVISO}>Sin datos en la semana del {reporte.periodo}.</p>}
      {hay && <OrigenDatos className="print:hidden" partes={[[`Reporte semanal de ${contaminante.sigla}`, ORIGEN.semanal(parametroDe("AIRE", contaminante.codigo)!)]]} />}
    </div>
  );
}
