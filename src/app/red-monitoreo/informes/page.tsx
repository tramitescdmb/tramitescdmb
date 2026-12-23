import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, Search } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { REDES } from "@/lib/red-monitoreo";
import { armarInforme, nombrePeriodo, tituloInforme } from "@/lib/red-monitoreo-informe";
import { armarInformeAgua, tituloInformeAgua } from "@/lib/red-monitoreo-informe-agua";
import { leerConsultaInforme, redInforme } from "@/lib/red-monitoreo-informe-consulta";
import { InformeAire } from "@/components/red-monitoreo/InformeAire";
import { InformeCorrientes } from "@/components/red-monitoreo/InformeCorrientes";
import { PestanasInforme } from "@/components/red-monitoreo/PestanasInforme";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";
import { FICHA_INFORMES } from "@/lib/red-monitoreo-fichas";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Alcance } from "@/components/red-monitoreo/UltimoDato";
import { Icono, Rotulo } from "@/components/red-monitoreo/iconos";

export const metadata: Metadata = { title: "Informes — Red de monitoreo — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";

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

  return (
    <div className="space-y-5">
      {encabezado}
      <form key={filtros} action="/red-monitoreo/informes" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input type="hidden" name="red" value={red} />
        <SelectorEstaciones
          {...(red === "MDC" && { titulo: "Puntos de monitoreo", todos: "Todos" })}
          opciones={c.estaciones.map(({ id, codigo, nombre, municipio }) => ({ id, nombre: red === "MDC" ? `${codigo} · ${nombre}` : nombre, municipio }))}
          elegidas={estacion}
        />
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Desde</Rotulo>
          <input type="date" name="desde" required defaultValue={c.rango.desde} className={CAMPO} />
        </label>
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Hasta</Rotulo>
          <input type="date" name="hasta" required defaultValue={c.rango.hasta} className={CAMPO} />
        </label>
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700"><Search className="h-4 w-4" aria-hidden />Consultar</button>
        <div className="col-span-full flex flex-wrap items-center gap-2">
          {c.rapidos.map((r) => {
            const actual = r.desde === c.rango.desde && r.hasta === c.rango.hasta;
            return (
              <Link
                key={`${r.desde}${r.hasta}`}
                prefetch={false}
                href={`/red-monitoreo/informes?${direccionRed({ red, ...r, estacion })}`}
                aria-current={actual ? "true" : undefined}
                className={`rounded-full px-3 py-1 text-xs font-medium ${actual ? "bg-stone-900 text-white" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
              >
                {nombrePeriodo(r)}
              </Link>
            );
          })}
          <Alcance disponible={c.disponible} />
        </div>
      </form>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-stone-900"><Icono de={REDES[red].nombre} className="h-5 w-5 text-cdmb-600" />{aire ? tituloInforme(aire.tipo) : tituloInformeAgua(agua!.tipo)}</h2>
          <p className="text-sm text-stone-600">{nombrePeriodo(c.rango)}</p>
        </div>
        {hay && (
          <a href={`/api/red-monitoreo/informe?${filtros}`} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">
            <FileText className="h-4 w-4" aria-hidden />
            Descargar informe (Word)
          </a>
        )}
      </section>

      {!hay && <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos en el periodo.</p>}
      {aire && <InformeAire informe={aire} />}
      {agua && hay && <InformeCorrientes informe={agua} />}
    </div>
  );
}
