import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ListChecks, Siren, TriangleAlert } from "lucide-react";
import { db } from "@/lib/db";
import { CONTAMINANTES_NIVEL, leerPeriodo, sumarDias, umbralesNivel } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo, catalogoRed, direccionRed, disponibilidad, type Busqueda } from "@/lib/red-monitoreo-datos";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-lecturas";
import { diasPorAnio, episodios, NIVELES } from "@/lib/red-monitoreo-niveles";
import { AyudaCampo } from "@/components/Field";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";

export const metadata: Metadata = { title: "Niveles de prevención, alerta y emergencia — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const cifra = (n: number, decimales = 0) => n.toLocaleString("es-CO", { maximumFractionDigits: decimales });

function Nivel({ n }: { n: number }) {
  const { nombre, fondo, texto } = NIVELES[n - 1];
  return (
    <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium [print-color-adjust:exact]" style={{ backgroundColor: fondo, color: texto }}>
      {nombre}
    </span>
  );
}

export default async function NivelesPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const { estaciones: todas, series } = await catalogoRed();
  const picos = series.filter((s) => s.estacionId.startsWith("AIRE:") && s.parametro.startsWith("PICO"));
  const contaminantes = CONTAMINANTES_NIVEL.filter((c) => picos.some((s) => s.parametro === `PICO${c.codigo}`));
  const elegido = contaminantes.find((c) => c.codigo === uno("contaminante"));
  const propias = picos.filter((s) => !elegido || s.parametro === `PICO${elegido.codigo}`);
  const ids = new Set(propias.map((s) => s.estacionId));
  const estaciones = todas.filter((e) => ids.has(e.id));
  const pedidas = new Set([sp.estacion ?? []].flat());
  const marcadas = estaciones.filter((e) => pedidas.has(e.id));
  const elegidas = marcadas.length ? marcadas : estaciones;
  const enConsulta = new Set(elegidas.map((e) => e.id));
  const disponible = disponibilidad(propias.filter((s) => enConsulta.has(s.estacionId)));

  if (!disponible) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-semibold text-stone-900">Niveles de prevención, alerta y emergencia</h1>
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos por hora registrados.</p>
        <Rangos />
      </div>
    );
  }

  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "todo");
  const parametros = (elegido ? [elegido] : contaminantes).flatMap(({ codigo }) => [`PICO${codigo}`, ...NIVELES.map((_, i) => `NIVEL${i + 1}${codigo}`)]);
  const filas = await db.monitoreoDato.findMany({
    where: { estacionId: { in: [...enConsulta] }, parametro: { in: parametros }, fecha: { gte: new Date(periodo.desde), lte: new Date(periodo.hasta) } },
    select: { estacionId: true, parametro: true, fecha: true, valor: true, horas: true },
  });
  const lista = episodios(filas.map((f) => ({ ...f, fecha: f.fecha.toISOString().slice(0, 10) })));
  const nombres = new Map(todas.map((e) => [e.id, e.nombre]));
  const condicion = lista.filter((e) => e.declaratoria > 0).length;
  const seleccion = marcadas.length ? marcadas.map((e) => e.id) : [];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-stone-900">Niveles de prevención, alerta y emergencia</h1>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Indicador icon={TriangleAlert} valor={lista.length} etiqueta="Episodios" titulo="Días seguidos de una estación y un contaminante con al menos una hora en prevención o más" tono={lista.length ? "ambar" : "neutro"} />
        <Indicador icon={Siren} valor={lista.filter((e) => e.nivel > 1).length} etiqueta="Llegaron a alerta o emergencia" tono={lista.some((e) => e.nivel > 1) ? "rojo" : "neutro"} />
        <Indicador icon={ListChecks} valor={condicion} etiqueta="Cumplen la condición de declaratoria" titulo="Más del 75 % de las 48 horas siguientes en el mismo nivel o en uno mayor" tono={condicion ? "rojo" : "neutro"} />
        <Indicador icon={CalendarDays} valor={cifra(lista.reduce((s, e) => s + e.horas, 0))} etiqueta="Horas en prevención o más" tono="neutro" />
      </div>

      <form key={direccionRed({ contaminante: elegido?.codigo, estacion: seleccion, desde: periodo.desde, hasta: periodo.hasta })} action="/red-monitoreo/niveles" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-medium text-stone-600">
          Contaminante
          <select name="contaminante" defaultValue={elegido?.codigo ?? ""} className={CAMPO}>
            <option value="">Todos</option>
            {contaminantes.map((c) => (
              <option key={c.codigo} value={c.codigo}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <SelectorEstaciones opciones={estaciones.map(({ id, nombre, municipio }) => ({ id, nombre, municipio }))} elegidas={seleccion} />
        <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={disponible} />
        <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Consultar</button>
      </form>

      <TarjetaTablero icon={CalendarDays} titulo="Días en cada nivel" descripcion={`${elegido?.nombre ?? "Todos los contaminantes"}, ${intervalo(periodo.desde, periodo.hasta)}`}>
        <ColumnasApiladas
          ancho={1100}
          alto={220}
          datos={diasPorAnio(lista, periodo).map((a) => ({ etiqueta: a.anio, valores: a.dias }))}
          series={NIVELES.map((n) => ({ nombre: n.nombre, color: n.fondo }))}
          vacio="Ningún día llegó al nivel de prevención en el periodo."
        />
        <p className="mt-2 text-xs text-stone-600">Cada día se cuenta por estación y contaminante, en el nivel más alto que alcanzó.</p>
      </TarjetaTablero>

      <TarjetaTablero
        icon={TriangleAlert}
        tono="ambar"
        titulo={
          <>
            Episodios
            <AyudaCampo texto="La condición de declaratoria se cumple si, después de una hora en el nivel, más del 75 % de las 48 horas siguientes sigue en él o en uno mayor (artículo 11 de la Resolución 2254 de 2017). Declarar el nivel corresponde a la autoridad ambiental." />
          </>
        }
        descripcion={`Datos hasta el ${fechaTexto(disponible.hasta)}`}
        sinRelleno
      >
        {lista.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-600">Ninguno en el periodo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
                <tr>
                  {["Fechas", "Estación", "Contaminante", "Nivel más alto"].map((t) => (
                    <th key={t} scope="col" className="px-3 py-2 font-medium first:pl-5">
                      {t}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Mayor concentración (µg/m³)
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Horas
                  </th>
                  <th scope="col" className="px-5 py-2 font-medium">
                    Condición de declaratoria
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {lista.map((e) => {
                  const c = CONTAMINANTES_NIVEL.find((x) => x.codigo === e.contaminante)!;
                  const consulta = direccionRed({ red: "AIRE", parametro: c.ica, estacion: e.estacionId, desde: sumarDias(e.desde, -7), hasta: sumarDias(e.hasta, 7) });
                  return (
                    <tr key={`${e.estacionId}|${e.contaminante}|${e.desde}`}>
                      <td className="py-2 pl-5 pr-3 text-stone-800">
                        <Link prefetch={false} href={`/red-monitoreo?${consulta}`} className="hover:underline">
                          {e.desde === e.hasta ? fechaTexto(e.desde) : intervalo(e.desde, e.hasta)}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-stone-800">{nombres.get(e.estacionId) ?? e.estacionId}</td>
                      <td className="px-3 py-2 text-stone-700">
                        {c.nombre}, {c.tiempo}
                      </td>
                      <td className="px-3 py-2">
                        <Nivel n={e.nivel} />
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-800">{cifra(e.pico, 1)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-800">{cifra(e.horas)}</td>
                      <td className="px-5 py-2 text-stone-700">{e.declaratoria ? <Nivel n={e.declaratoria} /> : "No se cumple"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaTablero>
      <Rangos />
    </div>
  );
}

function Rangos() {
  return (
    <TarjetaTablero icon={ListChecks} titulo="Rangos de la norma" descripcion="Tabla 4 de la Resolución 2254 de 2017, en µg/m³" sinRelleno>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-500">
            <tr>
              <th scope="col" className="px-5 py-2 font-medium">
                Contaminante
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Tiempo de exposición
              </th>
              {NIVELES.map((n, i) => (
                <th key={n.nombre} scope="col" className="px-3 py-2">
                  <Nivel n={i + 1} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {CONTAMINANTES_NIVEL.map((c) => {
              const [p, a, e] = umbralesNivel(c.ica);
              return (
                <tr key={c.codigo}>
                  <td className="px-5 py-2 text-stone-800">{c.nombre}</td>
                  <td className="px-3 py-2 text-stone-700">{c.tiempo}</td>
                  <td className="px-3 py-2 tabular-nums text-stone-800">
                    {cifra(p)} a {cifra(a - 1)}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-stone-800">
                    {cifra(a)} a {cifra(e - 1)}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-stone-800">{cifra(e)} o más</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </TarjetaTablero>
  );
}
