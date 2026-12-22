import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CloudRain, Lightbulb, MapPin, Sparkles, TrendingUp, TriangleAlert } from "lucide-react";
import { accesoRedMonitoreo, catalogoRed, leerConsulta } from "@/lib/red-monitoreo-datos";
import { NOTAS_SERIE, sumarDias } from "@/lib/red-monitoreo";
import { compararEstaciones, esContinua, minarEstacion } from "@/lib/red-monitoreo-analisis";
import { ANIOS_TENDENCIA, DIAS_SEMANA, hallazgos, leerTendencia, MESES } from "@/lib/red-monitoreo-estadistica";
import { Chip, TarjetaTablero } from "@/components/tablero";
import { Columnas } from "@/components/red-monitoreo/Columnas";
import { EnPreparacion, MarcoRed } from "@/components/red-monitoreo/Marco";

export const metadata: Metadata = { title: "Minería de datos de la red de monitoreo — CDMB" };

const MAX_COMPARADAS = 12;
const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 });
const fecha = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function MesesPorAnio({ filas, unidad }: { filas: { anio: number; valores: (number | null)[] }[]; unidad: string }) {
  const todos = filas.flatMap((f) => f.valores).filter((v): v is number => v !== null);
  const min = Math.min(...todos);
  const max = Math.max(...todos);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-xs">
        <thead className="text-stone-500">
          <tr>
            <th scope="col" className="pr-2 text-left font-medium">
              Año
            </th>
            {MESES.map((m) => (
              <th key={m} scope="col" className="min-w-10 font-medium">
                {m.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.anio}>
              <th scope="row" className="pr-2 text-left font-normal text-stone-700">
                {f.anio}
              </th>
              {f.valores.map((v, i) => {
                const t = v === null ? 0 : max > min ? (v - min) / (max - min) : 0.5;
                return (
                  <td
                    key={MESES[i]}
                    title={`${MESES[i]} de ${f.anio}: ${v === null ? "sin datos suficientes" : `${numero(v)} ${unidad}`}`}
                    className="rounded py-1 text-center tabular-nums [print-color-adjust:exact]"
                    style={v === null ? { backgroundColor: "#f5f5f4" } : { backgroundColor: `rgba(3,111,80,${0.08 + 0.92 * t})`, color: t > 0.5 ? "#ffffff" : "#1c1917" }}
                  >
                    {v === null ? "" : numero(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-stone-500">Más oscuro, valor más alto. En blanco, meses con datos en menos del 75 % de los días.</p>
    </div>
  );
}

export default async function MineriaRedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { abierto, esAdmin } = await accesoRedMonitoreo();
  if (!abierto && !esAdmin) return <EnPreparacion />;
  const c = await leerConsulta(await searchParams, esAdmin);
  const { red, parametro: p } = c;
  const { series } = await catalogoRed();
  const propias = series.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith(`${red}:`));
  const reciente = [...propias].sort((a, b) => b.hasta.slice(0, 4).localeCompare(a.hasta.slice(0, 4)) || b.registros - a.registros)[0];
  const estacion = c.estacion ?? c.estaciones.find((e) => e.id === reciente?.estacionId) ?? null;
  const marco = { vista: "/red-monitoreo/mineria", red, abierto, esAdmin } as const;
  if (!estacion) {
    return (
      <MarcoRed {...marco}>
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Todavía no hay datos de esta red.</p>
      </MarcoRed>
    );
  }

  const [m, comparadas] = await Promise.all([minarEstacion(red, estacion.id, p.codigo), compararEstaciones(red, p.codigo)]);
  const unidad = p.unidad ?? "unidad por confirmar";
  const continua = esContinua(red, p.codigo);
  const frases = hallazgos(p, m);
  const lectura = leerTendencia(m.tendencia, p);
  const nombres = new Map(c.estaciones.map((e) => [e.id, e.nombre]));
  const enlace = (id: string) => `/red-monitoreo/mineria?${new URLSearchParams({ red, parametro: p.codigo, estacion: id })}`;
  const semana = (f: string) =>
    `/red-monitoreo?${new URLSearchParams({ red, parametro: p.codigo, estacion: estacion.id, desde: sumarDias(f, continua ? -3 : -365), hasta: sumarDias(f, continua ? 3 : 365) })}`;
  const anual = !continua ? "Mediana de las muestras de cada año" : p.acumulado ? "Total de cada año" : "Promedio de cada año";
  const mayor = Math.max(...comparadas.map((e) => e.ultimo.valor), 0);

  return (
    <MarcoRed {...marco}>
      <form key={`${p.codigo}|${estacion.id}`} action="/red-monitoreo/mineria" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-3 print:hidden">
        <input type="hidden" name="red" value={red} />
        <label className="text-xs font-medium text-stone-600">
          Parámetro
          <select name="parametro" defaultValue={p.codigo} className={CAMPO}>
            {c.parametros.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-600">
          Estación
          <select name="estacion" defaultValue={estacion.id} className={CAMPO}>
            {c.estaciones.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Analizar</button>
      </form>

      <section className="rounded-md border border-stone-200 bg-white px-5 py-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-stone-900">
          <Lightbulb className="h-5 w-5 text-acento-600" aria-hidden />
          Lo que muestran los datos
        </h2>
        <p className="text-sm text-stone-600">
          {p.nombre} en {estacion.nombre}
          {m.desde && m.hasta ? `, ${m.dias.toLocaleString("es-CO")} ${continua ? "días" : "muestras"} entre ${m.desde.slice(0, 4)} y ${m.hasta.slice(0, 4)}` : ""}
        </p>
        {NOTAS_SERIE[`${estacion.id}|${p.codigo}`] && <p className="text-xs text-stone-500">{NOTAS_SERIE[`${estacion.id}|${p.codigo}`]}</p>}
        {frases.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-stone-900">
            {frases.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-stone-700">Todavía no hay datos suficientes para sacar conclusiones de esta estación.</p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <TarjetaTablero
          icon={TrendingUp}
          titulo={p.mejor ? "¿Mejora o empeora con los años?" : "¿Cambia con los años?"}
          descripcion={`${anual} (${unidad})`}
          accion={<Chip tono={lectura.tono}>{lectura.texto}</Chip>}
          className={m.mes || m.semana ? "" : "lg:col-span-2"}
        >
          <Columnas datos={m.anios.map((a) => ({ etiqueta: String(a.anio), valor: a.valor }))} unidad={unidad} limite={p.limiteAnual} />
          {p.limiteAnual && m.anios.length > 0 && (
            <p className="mt-3 flex items-center gap-2 text-xs text-stone-600">
              <span className="h-0.5 w-6 flex-none bg-[#d03b3b] [print-color-adjust:exact]" aria-hidden />
              Nivel máximo permisible anual (Resolución 2254 de 2017): {p.limiteAnual} {unidad}
            </p>
          )}
        </TarjetaTablero>

        {m.mes && (
          <TarjetaTablero icon={CalendarDays} titulo="¿En qué mes es más alto?" descripcion={`${p.acumulado ? "Total" : "Promedio"} de un mes típico (${unidad})`}>
            <Columnas datos={m.mes.map((v, i) => ({ etiqueta: MESES[i].slice(0, 3), titulo: MESES[i], valor: v }))} unidad={unidad} destacar />
          </TarjetaTablero>
        )}
        {m.semana && (
          <TarjetaTablero icon={CalendarDays} titulo="¿Qué día de la semana es más alto?" descripcion={`Promedio (${unidad})`}>
            <Columnas datos={m.semana.map((v, i) => ({ etiqueta: DIAS_SEMANA[i].slice(0, 3), titulo: DIAS_SEMANA[i], valor: v }))} unidad={unidad} destacar />
          </TarjetaTablero>
        )}
        {m.lluvia && (
          <TarjetaTablero icon={CloudRain} titulo="¿Cambia cuando llueve?" descripcion={`Promedio (${unidad}). Con lluvia: 1 mm o más en el día`}>
            <Columnas
              datos={[
                { etiqueta: `Con lluvia (${m.lluvia.diasCon.toLocaleString("es-CO")} días)`, valor: m.lluvia.conLluvia, color: "#2a78d6" },
                { etiqueta: `Sin lluvia (${m.lluvia.diasSin.toLocaleString("es-CO")} días)`, valor: m.lluvia.sinLluvia, color: "#ff8623" },
              ]}
              unidad={unidad}
            />
          </TarjetaTablero>
        )}
      </div>

      {m.meses.length > 0 && (
        <TarjetaTablero icon={Sparkles} titulo="Mes a mes, todos los años" descripcion={unidad}>
          <MesesPorAnio filas={m.meses} unidad={unidad} />
        </TarjetaTablero>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <TarjetaTablero
          icon={TriangleAlert}
          tono="ambar"
          titulo={p.acumulado ? "Los días más lluviosos" : continua ? "Días fuera de lo común" : "Muestras fuera de lo común"}
          descripcion={p.acumulado ? "Milímetros en el día" : "Valores muy lejos de lo habitual en esta estación"}
          sinRelleno
        >
          {m.atipicos.length === 0 ? (
            <p className="px-5 py-6 text-sm text-stone-600">No se encontraron.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {m.atipicos.map((x) => (
                <li key={x.fecha}>
                  <Link prefetch={false} href={semana(x.fecha)} className="flex justify-between gap-3 px-5 py-2 text-sm hover:bg-stone-50">
                    <span className="text-stone-800">{fecha(x.fecha)}</span>
                    <span className="text-right tabular-nums text-stone-700">
                      {numero(x.valor)} {unidad}
                      {x.veces >= 1.5 && <span className="text-stone-500"> · {numero(x.veces)} veces lo habitual</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </TarjetaTablero>

        <TarjetaTablero
          icon={MapPin}
          titulo="Comparación de estaciones"
          descripcion={`Año más reciente con datos (${unidad}). El cambio requiere ${ANIOS_TENDENCIA} años o más`}
          sinRelleno
        >
          <ul className="divide-y divide-stone-100">
            {comparadas.slice(0, MAX_COMPARADAS).map((e) => {
              const l = leerTendencia(e.tendencia, p);
              return (
                <li key={e.estacionId}>
                  <Link prefetch={false} href={enlace(e.estacionId)} aria-current={e.estacionId === estacion.id ? "true" : undefined} className={`block px-5 py-2 text-sm hover:bg-stone-50 ${e.estacionId === estacion.id ? "bg-cdmb-50" : ""}`}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-stone-800">{nombres.get(e.estacionId) ?? e.estacionId}</span>
                      <span className="flex flex-none items-center gap-2 tabular-nums text-stone-700">
                        {numero(e.ultimo.valor)}
                        <span className="text-xs text-stone-500">{e.ultimo.anio}</span>
                        <Chip tono={l.tono}>{l.texto}</Chip>
                      </span>
                    </span>
                    <span className="mt-1 block h-1.5 rounded-full bg-stone-100">
                      <span className="block h-full rounded-full bg-cdmb-600" style={{ width: `${mayor > 0 ? (e.ultimo.valor / mayor) * 100 : 0}%` }} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {comparadas.length === 0 && <p className="px-5 py-6 text-sm text-stone-600">Ninguna estación tiene un año completo.</p>}
          {comparadas.length > MAX_COMPARADAS && (
            <p className="border-t border-stone-100 px-5 py-2 text-xs text-stone-500">
              Se muestran las {MAX_COMPARADAS} más altas de {comparadas.length}.
            </p>
          )}
        </TarjetaTablero>
      </div>
    </MarcoRed>
  );
}
