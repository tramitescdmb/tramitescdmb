import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, CalendarDays, Gauge, TriangleAlert } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed, direccionRed, filtrosDe, leerConsulta, type Busqueda } from "@/lib/red-monitoreo-datos";
import { FRACCION_MES, parametroDe } from "@/lib/red-monitoreo";
import { capturaDatos, DIAS_SIN_REPORTE, seriesDetenidas } from "@/lib/red-monitoreo-estado";
import { representa } from "@/lib/red-monitoreo-informe";
import { MESES } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-lecturas";
import { AyudaCampo } from "@/components/Field";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";

export const metadata: Metadata = { title: "Estado de la red de monitoreo — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const color = (x: number) => (x >= FRACCION_MES ? "#b7e4cf" : x > 0 ? "#fde3a7" : "#f5bcbc");
const fechaCorta = (f: string) => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)} ${f.slice(0, 4)}`;
const LEYENDA = [
  ["#b7e4cf", "75 % o más"],
  ["#fde3a7", "Menos del 75 %"],
  ["#f5bcbc", "Sin datos válidos"],
];

export default async function EstadoRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga, esAdmin } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const c = await leerConsulta({ ...(await searchParams), red: "AIRE" }, esAdmin, "1");
  const { estaciones, series } = await catalogoRed();
  if (!c.disponible) return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>;

  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  const elegidas = new Set(c.elegidas.map((e) => e.id));
  const { tramos, filas } = await capturaDatos(
    c.parametro.codigo,
    series.filter((s) => s.parametro === c.parametro.codigo && elegidas.has(s.estacionId)),
    c,
  );
  filas.sort((a, b) => a.total - b.total || nombres.get(a.estacionId)!.localeCompare(nombres.get(b.estacionId)!, "es"));
  const visibles = series.filter((s) => esAdmin || parametroDe("AIRE", s.parametro)?.unidad != null);
  const { ultimo, activas, detenidas } = seriesDetenidas(visibles);
  const suficientes = filas.filter((f) => f.total >= FRACCION_MES).length;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-stone-900">Estado de la red</h1>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Indicador icon={CalendarDays} valor={ultimo ? fechaCorta(ultimo) : "Sin datos"} etiqueta="Último dato de la red" tono="neutro" />
        <Indicador icon={Activity} valor={activas} etiqueta="Mediciones que reportan" titulo="Una medición es un parámetro en una estación" tono="verde" />
        <Indicador icon={TriangleAlert} valor={detenidas.length} etiqueta="Mediciones que dejaron de reportar" titulo="Una medición es un parámetro en una estación" tono={detenidas.length ? "rojo" : "neutro"} />
        <Indicador icon={Gauge} valor={`${suficientes} de ${filas.length}`} etiqueta={`Estaciones con 75 % o más de ${c.parametro.nombre}`} tono="cielo" />
      </div>

      <form key={direccionRed(filtrosDe(c))} action="/red-monitoreo/estado" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-medium text-stone-600">
          Parámetro
          <select name="parametro" defaultValue={c.parametro.codigo} className={CAMPO}>
            {c.parametros.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <SelectorEstaciones opciones={c.estaciones.map(({ id, nombre, municipio }) => ({ id, nombre, municipio }))} elegidas={filtrosDe(c).estacion} />
        <CampoPeriodo desde={c.desde} hasta={c.hasta} clave={c.clave} disponible={c.disponible} />
        <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Consultar</button>
      </form>

      <TarjetaTablero
        icon={Gauge}
        titulo={
          <>
            Días con dato válido
            <AyudaCampo texto="Porcentaje de días con 18 horas o más. Se cuenta desde el primer dato de cada estación." />
          </>
        }
        descripcion={`${c.parametro.nombre}, ${intervalo(c.desde, c.hasta)}`}
      >
        {filas.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-600">Sin datos en el periodo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-xs">
              <thead className="text-stone-500">
                <tr>
                  <th scope="col" className="pr-3 text-left font-medium">
                    Estación
                  </th>
                  <th scope="col" className="px-2 font-medium">
                    Periodo
                  </th>
                  {tramos.map((t) => (
                    <th key={t.desde} scope="col" className="min-w-12 font-medium">
                      {t.etiqueta}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.estacionId}>
                    <th scope="row" className="whitespace-nowrap pr-3 text-left text-sm font-normal text-stone-800">
                      <Link prefetch={false} href={`/red-monitoreo?${direccionRed({ ...filtrosDe(c), estacion: f.estacionId })}`} className="hover:underline">
                        {nombres.get(f.estacionId)}
                      </Link>
                    </th>
                    <td className="px-2 py-1.5 text-center font-semibold tabular-nums text-stone-900">{representa(f.total)}</td>
                    {f.tramos.map((x, i) => (
                      <td
                        key={tramos[i].desde}
                        title={`${tramos[i].etiqueta}: ${x === null ? "antes del primer dato" : representa(x)}`}
                        className="rounded py-1.5 text-center tabular-nums text-stone-900 [print-color-adjust:exact]"
                        style={{ backgroundColor: x === null ? undefined : color(x) }}
                      >
                        {x === null ? "" : Math.floor(x * 100 + 1e-9)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          {LEYENDA.map(([fondo, texto]) => (
            <li key={texto} className="flex items-center gap-1.5">
              <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: fondo }} aria-hidden />
              {texto}
            </li>
          ))}
        </ul>
      </TarjetaTablero>

      <TarjetaTablero
        icon={TriangleAlert}
        tono="ambar"
        titulo={
          <>
            Dejaron de reportar
            <AyudaCampo texto={`Mediciones con más de ${DIAS_SIN_REPORTE} días de atraso frente al último dato de la red. Después de un año sin datos se consideran históricas y salen de la lista.`} />
          </>
        }
        descripcion="Todos los parámetros"
        sinRelleno
      >
        {detenidas.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-600">Ninguna.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">
                  Estación
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Parámetro
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Último dato
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Días de atraso
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {detenidas.map((d) => (
                <tr key={`${d.estacionId}|${d.parametro}`}>
                  <td className="px-5 py-2 text-stone-800">{nombres.get(d.estacionId) ?? d.estacionId}</td>
                  <td className="px-3 py-2 text-stone-700">{parametroDe("AIRE", d.parametro)?.nombre ?? d.parametro}</td>
                  <td className="px-3 py-2 text-stone-700">{fechaTexto(d.ultimo)}</td>
                  <td className="px-5 py-2 text-right tabular-nums text-stone-800">{d.atraso}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TarjetaTablero>
    </div>
  );
}
