import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, Wind } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { armarInforme, cifra, lecturaContaminante, nombrePeriodo, periodoEnFrase, porciento, representa, tituloInforme } from "@/lib/red-monitoreo-informe";
import { leerConsultaInforme } from "@/lib/red-monitoreo-informe-consulta";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-lecturas";
import { TarjetaTablero } from "@/components/tablero";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";

export const metadata: Metadata = { title: "Informes de calidad del aire — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const COLUMNAS = ["Máxima", "Media", "Excedencias", "Representatividad"];

export default async function InformesRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const c = await leerConsultaInforme(await searchParams);
  if (!c) return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>;

  const informe = await armarInforme(c.elegidas, c.rango);
  const estacion = c.elegidas.length < c.estaciones.length ? c.elegidas.map((e) => e.id) : [];
  const nombres = new Map(informe.estaciones.map((e) => [e.id, e.nombre]));
  const filtros = direccionRed({ ...c.rango, estacion });

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-stone-900">Informes de calidad del aire</h1>
      <form key={filtros} action="/red-monitoreo/informes" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectorEstaciones opciones={c.estaciones.map(({ id, nombre, municipio }) => ({ id, nombre, municipio }))} elegidas={estacion} />
        <label className="text-xs font-medium text-stone-600">
          Desde
          <input type="date" name="desde" required defaultValue={c.rango.desde} className={CAMPO} />
        </label>
        <label className="text-xs font-medium text-stone-600">
          Hasta
          <input type="date" name="hasta" required defaultValue={c.rango.hasta} className={CAMPO} />
        </label>
        <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Consultar</button>
        <div className="col-span-full flex flex-wrap items-center gap-2">
          {c.rapidos.map((r) => {
            const actual = r.desde === c.rango.desde && r.hasta === c.rango.hasta;
            return (
              <Link
                key={`${r.desde}${r.hasta}`}
                prefetch={false}
                href={`/red-monitoreo/informes?${direccionRed({ ...r, estacion })}`}
                aria-current={actual ? "true" : undefined}
                className={`rounded-full px-3 py-1 text-xs font-medium ${actual ? "bg-stone-900 text-white" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
              >
                {nombrePeriodo(r)}
              </Link>
            );
          })}
          <p className="text-xs text-stone-600 sm:ml-auto">Datos disponibles: {intervalo(c.disponible.desde, c.disponible.hasta)}</p>
        </div>
      </form>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-stone-900">{tituloInforme(informe.tipo)}</h2>
          <p className="text-sm text-stone-600">{informe.periodo}</p>
        </div>
        {informe.contaminantes.length > 0 && (
          <a href={`/api/red-monitoreo/informe?${filtros}`} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">
            <FileText className="h-4 w-4" aria-hidden />
            Descargar informe (Word)
          </a>
        )}
      </section>

      {informe.contaminantes.length === 0 && <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos en el periodo.</p>}
      {informe.contaminantes.map((k) => (
        <TarjetaTablero key={k.codigo} icon={Wind} titulo={`Material particulado ${k.sigla}`} descripcion={`Promedio de 24 horas (µg/m³), ${periodoEnFrase(informe.periodo)}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-xs text-stone-500">
                <tr>
                  <th scope="col" className="py-2 pr-3 text-left font-medium">
                    Estación
                  </th>
                  {COLUMNAS.map((t) => (
                    <th key={t} scope="col" className="px-3 py-2 text-right font-medium">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {k.resumen.map((r) => (
                  <tr key={r.estacionId}>
                    <th scope="row" className="py-2 pr-3 text-left font-normal text-stone-800">
                      {nombres.get(r.estacionId)}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums" title={fechaTexto(r.maxima.fecha)}>
                      {cifra(r.maxima.valor)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{cifra(r.media)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.excedencias === 0 ? "0 %" : `${porciento(r.excedencias / r.dias)} (${r.excedencias} ${r.excedencias === 1 ? "día" : "días"})`}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${r.cumple ? "" : "font-semibold text-red-700"}`}>{representa(r.representatividad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 list-disc space-y-1 border-t border-stone-200 pt-3 pl-5 text-sm text-stone-800">
            {lecturaContaminante(k, informe.tipo).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </TarjetaTablero>
      ))}
    </div>
  );
}
