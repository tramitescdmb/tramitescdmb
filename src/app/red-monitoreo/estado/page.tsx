import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, Copy, Gauge, TriangleAlert } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, filtrosDe, type Busqueda } from "@/lib/red-monitoreo-datos";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { ExplicacionParametro } from "@/components/red-monitoreo/ExplicacionParametro";
import { EncabezadoInforme } from "@/components/red-monitoreo/EncabezadoInforme";
import { FRACCION_MES, parametroDe } from "@/lib/red-monitoreo";
import { DIAS_REPETIDOS } from "@/lib/red-monitoreo-repetidas";
import { DIAS_SIN_REPORTE } from "@/lib/red-monitoreo-estado";
import { repetidasDe } from "@/lib/red-monitoreo-calidad";
import { parametrosRepetidos } from "@/lib/red-monitoreo-repetidas";
import { comentarioEstado } from "@/lib/red-monitoreo-comentarios";
import { consultarEstado } from "@/lib/red-monitoreo-vistas";
import { representa } from "@/lib/red-monitoreo-informe";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import { Indicador, TarjetaTablero } from "@/components/tablero";
import { Comentario } from "@/components/red-monitoreo/Comentario";
import { BotonConsultar, CoberturaPeriodo, SelectorConDatos } from "@/components/red-monitoreo/Cobertura";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { SelectorEstaciones } from "@/components/red-monitoreo/SelectorEstaciones";
import { FICHA_ESTADO, FICHAS_ESTADO } from "@/lib/red-monitoreo-fichas";
import { HOJA, TituloVista } from "@/components/red-monitoreo/Marco";
import { OrigenDatos } from "@/components/red-monitoreo/OrigenDatos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";

export const metadata: Metadata = { title: "Estado de la red de monitoreo — CDMB" };

const color = (x: number) => (x >= FRACCION_MES ? "#b7e4cf" : x > 0 ? "#fde3a7" : "#f5bcbc");
const LEYENDA = [
  ["#b7e4cf", "75 % o más"],
  ["#fde3a7", "Menos del 75 %"],
  ["#f5bcbc", "Sin datos válidos"],
];

export default async function EstadoRedPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { descarga, esAdmin } = await accesoRedMonitoreo();
  if (!descarga) redirect("/red-monitoreo");
  const { c, nombre, corto, tramos, filas, activas, reportan, detenidas } = await consultarEstado(await searchParams, esAdmin);
  if (!c.disponible) return <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin datos registrados.</p>;
  const periodo = c.clave === "todo" ? c.limites : { desde: c.desde, hasta: c.hasta };
  const [cubiertas, repetidas] = await Promise.all([coberturaRed(c.red, periodo), repetidasDe(c, null, filtrosDe(c).estacion ? c.elegidas.map((e) => e.id) : null)]);

  return (
    <div className={HOJA}>
      <TituloVista titulo="Estado de la red" muestra={FICHA_ESTADO} acciones={<BotonesDescarga csv={`/api/red-monitoreo/estado?${direccionRed(filtrosDe(c))}`} />} />
      <div className="grid grid-cols-2 gap-2">
        <Indicador icon={Activity} valor={activas} etiqueta={`Mediciones que reportan, en ${plural(reportan, "estación", "estaciones")}`} titulo="Una medición es un parámetro en una estación" tono="verde" />
        <Indicador icon={TriangleAlert} valor={detenidas.length} etiqueta="Mediciones que dejaron de reportar" titulo="Una medición es un parámetro en una estación" tono={detenidas.length ? "rojo" : "neutro"} />
      </div>

      <CoberturaPeriodo key={direccionRed(filtrosDe(c))} red={c.red} inicial={cubiertas} periodo={periodo} parametros={[c.parametro.codigo]}>
        <form action="/red-monitoreo/estado" className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1.3fr)_minmax(0,0.8fr)] print:hidden">
          <CampoPeriodo desde={c.desde} hasta={c.hasta} clave={c.clave} disponible={c.disponible} limites={c.limites} meses={c.meses} />
          <SelectorConDatos name="parametro" rotulo="Parámetro" defecto={c.parametro.codigo} opciones={c.parametros.map((p) => ({ valor: p.codigo, nombre: p.nombre, parametros: [p.codigo] }))} />
          <SelectorEstaciones opciones={c.estacionesRed.map(({ id, nombre, municipio }) => ({ id, nombre, municipio }))} elegidas={filtrosDe(c).estacion} />
          <BotonConsultar />
          <ExplicacionParametro red={c.red} parametro={c.parametro.codigo} />
        </form>
      </CoberturaPeriodo>

      <EncabezadoInforme consulta={c} />
      <h2 className="sr-only">{c.parametro.nombre}</h2>

      <Comentario apartados={comentarioEstado({ p: c.parametro, rango: c, tramos, filas, nombre: corto })} />

      <TarjetaTablero
        icon={Gauge}
        titulo="Días con dato válido"
        descripcion={`${c.parametro.nombre}, ${intervalo(c.desde, c.hasta)}`}
        detalle={FICHAS_ESTADO.captura}
      >
        {filas.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-600">Sin datos en el periodo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-xs print:border-spacing-px print:text-[9px]">
              <thead className="text-stone-500">
                <tr>
                  <th scope="col" className="pr-3 text-left font-medium">
                    Estación
                  </th>
                  <th scope="col" className="px-2 font-medium">
                    Periodo
                  </th>
                  <th scope="col" className="px-1.5 font-medium">
                    Mayor interrupción
                  </th>
                  <th scope="col" className="px-1.5 font-medium" title="Días con menos de 18 horas de medición">
                    Días &lt; 18 h
                  </th>
                  {tramos.map((t) => (
                    <th key={t.desde} scope="col" className="min-w-6 font-medium leading-tight print:min-w-0">
                      {t.etiqueta}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.estacionId}>
                    <th scope="row" title={nombre(f.estacionId)} className="whitespace-nowrap pr-2 text-left text-sm font-normal text-stone-800 print:whitespace-normal print:text-[10px]">
                      <Link prefetch={false} href={`/red-monitoreo?${direccionRed({ ...filtrosDe(c), estacion: f.estacionId })}`} className="hover:underline">
                        {corto(f.estacionId)}
                      </Link>
                    </th>
                    <td className="px-2 py-1.5 text-center font-semibold tabular-nums text-stone-900">{representa(f.total)}</td>
                    <td className="px-2 py-1.5 text-center tabular-nums text-stone-700" title={f.interrupcion ? intervalo(f.interrupcion.desde, f.interrupcion.hasta) : undefined}>
                      {f.interrupcion ? `${f.interrupcion.dias.toLocaleString("es-CO")} ${f.interrupcion.dias === 1 ? "día" : "días"}` : "Ninguna"}
                    </td>
                    <td className="px-2 py-1.5 text-center tabular-nums text-stone-700">{f.parciales.toLocaleString("es-CO")}</td>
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
        titulo="Estaciones con reporte interrumpido"
        descripcion="Todos los parámetros"
        detalle={FICHAS_ESTADO.detenidas(DIAS_SIN_REPORTE)}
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
                  <td className="px-5 py-2 text-stone-800">{nombre(d.estacionId)}</td>
                  <td className="px-3 py-2 text-stone-700">{parametroDe("AIRE", d.parametro)?.nombre ?? d.parametro}</td>
                  <td className="px-3 py-2 text-stone-700">{fechaTexto(d.ultimo)}</td>
                  <td className="px-5 py-2 text-right tabular-nums text-stone-800">{d.atraso}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TarjetaTablero>

      <TarjetaTablero
        id="series-repetidas"
        icon={Copy}
        tono="ambar"
        titulo="Series repetidas entre estaciones"
        descripcion={`Todos los parámetros, ${intervalo(c.desde, c.hasta)}`}
        detalle={FICHAS_ESTADO.repetidas(DIAS_REPETIDOS)}
        sinRelleno
      >
        {repetidas.length === 0 ? (
          <p className="px-5 py-6 text-sm text-stone-600">Ninguna.</p>
        ) : (
          <div className="max-h-[32rem] overflow-auto print:max-h-none">
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-stone-200 bg-white text-left text-xs text-stone-500">
                <tr>
                  <th scope="col" className="px-5 py-2 font-medium">Estaciones con los mismos valores</th>
                  <th scope="col" className="px-3 py-2 font-medium">Fechas</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Días iguales</th>
                  <th scope="col" className="px-5 py-2 font-medium">Parámetros</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {repetidas.map((r) => (
                  <tr key={`${r.a}|${r.b}|${r.desde}`}>
                    <td className="px-5 py-2 text-stone-800">{corto(r.a)} y {corto(r.b)}</td>
                    <td className="px-3 py-2 text-stone-700">{intervalo(r.desde, r.hasta)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-stone-800">{r.dias.toLocaleString("es-CO")}</td>
                    <td className="px-5 py-2 text-stone-700">{parametrosRepetidos(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </TarjetaTablero>
      <OrigenDatos partes={[["Días con dato por estación", ORIGEN.estado(c.parametro)], ["Estaciones con reporte interrumpido", ORIGEN.detenidas(DIAS_SIN_REPORTE)], ["Series repetidas entre estaciones", ORIGEN.repetidas(DIAS_REPETIDOS)]]} />
    </div>
  );
}
