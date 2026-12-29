import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { PARAMETROS, parametroDe, REDES, tieneIca } from "@/lib/red-monitoreo";
import { armarInforme, nombrePeriodo, tituloInforme } from "@/lib/red-monitoreo-informe";
import { armarInformeAgua, tituloInformeAgua } from "@/lib/red-monitoreo-informe-agua";
import { leerConsultaInforme, redInforme } from "@/lib/red-monitoreo-informe-consulta";
import { InformeAire } from "@/components/red-monitoreo/InformeAire";
import { InformeCorrientes } from "@/components/red-monitoreo/InformeCorrientes";
import { BotonConsultar, CoberturaPeriodo } from "@/components/red-monitoreo/Cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { PestanasInforme } from "@/components/red-monitoreo/PestanasInforme";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";
import { FICHA_INFORMES } from "@/lib/red-monitoreo-fichas";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Alcance } from "@/components/red-monitoreo/UltimoDato";
import { Icono } from "@/components/red-monitoreo/iconos";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN, type Parte } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Informes — Red de monitoreo — CDMB" };


export default async function InformesRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const sp = await searchParams;
  const red = redInforme(sp.red);
  const encabezado = (
    <>
      <TituloVista titulo="Informes" muestra={FICHA_INFORMES[red]} />
      <PestanasInforme actual={red} />
    </>
  );
  const c = await leerConsultaInforme(sp);
  if (!c) {
    return (
      <div className="space-y-5">
        {encabezado}
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>
      </div>
    );
  }

  const aire = red === "AIRE" ? await armarInforme(c.elegidas, c.rango) : null;
  const agua = red === "MDC" ? await armarInformeAgua(c.elegidas, c.rango) : null;
  const hay = aire ? aire.contaminantes.length > 0 : agua!.puntos.length > 0;
  const estacion = c.elegidas.length < c.estaciones.length ? c.elegidas.map((e) => e.id) : [];
  const filtros = direccionRed({ red, ...c.rango, estacion });
  // Un trimestre puede cerrar después del último muestreo: esos periodos también se pueden escoger.
  const limites = [c.disponible, ...c.rapidos].reduce((a, r) => ({ desde: r.desde < a.desde ? r.desde : a.desde, hasta: r.hasta > a.hasta ? r.hasta : a.hasta }));
  const cubiertas = await coberturaRed(red, c.rango);
  const meses = c.meses;

  return (
    <div className="space-y-5">
      {encabezado}
      <CoberturaPeriodo key={filtros} red={red} inicial={cubiertas} periodo={c.rango} parametros={red === "AIRE" ? PARAMETROS.filter((p) => p.red === "AIRE" && tieneIca(p.codigo)).map((p) => p.codigo) : null}>
      <form action="/red-monitoreo/informes" className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <input type="hidden" name="red" value={red} />
        <CampoPeriodo desde={c.rango.desde} hasta={c.rango.hasta} clave={null} disponible={c.disponible} limites={limites} meses={meses} conRapidos={false} />
        <SelectorEstaciones
          {...(red === "MDC" && { titulo: "Puntos de monitoreo", todos: "Todos" })}
          opciones={c.estaciones.map(({ id, codigo, nombre, municipio }) => ({ id, nombre: red === "MDC" ? `${codigo} · ${nombre}` : nombre, municipio }))}
          elegidas={estacion}
        />
        <BotonConsultar />
        <div className="col-span-full flex flex-wrap items-center gap-2">
          {c.rapidos.map((r) => {
            const actual = r.desde === c.rango.desde && r.hasta === c.rango.hasta;
            return (
              <Link
                key={`${r.desde}${r.hasta}`}
                prefetch={false}
                href={`/red-monitoreo/informes?${direccionRed({ red, ...r, estacion })}`}
                aria-current={actual ? "true" : undefined}
                className={`rounded-full px-3 py-1 text-xs font-medium ${actual ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
              >
                {nombrePeriodo(r)}
              </Link>
            );
          })}
          <Alcance disponible={c.disponible} />
        </div>
      </form>
      </CoberturaPeriodo>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-stone-900"><Icono de={REDES[red].nombre} className="h-5 w-5 text-cdmb-600" />{aire ? tituloInforme(aire.tipo) : tituloInformeAgua(agua!.tipo)}</h2>
          <p className="text-sm text-stone-600">{nombrePeriodo(c.rango)}</p>
        </div>
        {hay && (
          <a href={`/api/red-monitoreo/informe?${filtros}`} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
            <FileText className="h-4 w-4" aria-hidden />
            Descargar informe (Word)
          </a>
        )}
      </section>

      {!hay && <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos en el periodo.</p>}
      {aire && <InformeAire informe={aire} />}
      {agua && hay && <InformeCorrientes informe={agua} />}
      {aire && <OrigenDatos partes={aire.contaminantes.map((k): Parte => [k.sigla, ORIGEN.informeAire(parametroDe("AIRE", k.codigo)!)])} />}
      {agua && hay && <OrigenDatos partes={[["Índice de calidad del agua", ORIGEN.informeIca7()], ["Índices de contaminación", ORIGEN.informeIcos()], ["Objetivos de calidad", ORIGEN.objetivos()]]} />}
    </div>
  );
}
