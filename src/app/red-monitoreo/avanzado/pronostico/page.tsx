import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ClipboardCheck, Search, ShieldCheck } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { calcularIca, categoriaIca, sumarDias } from "@/lib/red-monitoreo";
import { MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { decimales, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { ARCHIVO, DIAS_INCENDIOS } from "@/lib/red-monitoreo-incendios";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { esConfiable, MEJORA_MINIMA, MESES_COMPROBADOS } from "@/lib/red-monitoreo-pronostico";
import { conclusionConfiabilidad, conclusionDiaria, conclusionError, conclusionEstacion, conclusionRed, datosEstimacion, probabilidad, razones, type Conclusion } from "@/lib/red-monitoreo-pronostico-conclusiones";
import { DIAS_PRONOSTICO, pronosticoAire, PRONOSTICABLES } from "@/lib/red-monitoreo-pronostico-datos";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { FichaPlegada, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { GraficaEstimada } from "@/components/red-monitoreo/GraficaEstimada";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import { Eslabones } from "@/components/red-monitoreo/Eslabones";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Texto } from "@/components/red-monitoreo/Destacado";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

export const metadata: Metadata = { title: "Pronóstico del aire — Red de monitoreo — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const DIAS_GRAFICA = 365;
/** Con menos días, el promedio de un mes no lo representa. */
const DIAS_MES = 10;
const diaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const diaCorto = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });
const diaMes = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", timeZone: "UTC" });
const ANTICIPACION = ["Hoy", "Mañana", "En 2 días", "En 3 días", "En 4 días"];

/** Resultado, significado y seguimiento; una alerta se marca con la franja roja. */
const Cierre = ({ conclusion: c, className = "" }: { conclusion: Conclusion | null; className?: string }) =>
  c && <Interpretacion lectura={{ resultado: [c.sintesis, c.apoyo].filter(Boolean).join(" "), significado: c.significado, seguimiento: c.seguimiento }} className={`rounded-r-md border-l-4 ${c.tono === "alerta" ? "border-red-600" : "border-cdmb-600"} ${className}`} />;

const Bloque = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h3 className="text-sm font-semibold text-stone-900">{titulo}</h3>
    {children}
  </section>
);

export default async function PronosticoPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const m = metodo("pronostico");
  const p = PRONOSTICABLES.find((x) => x.codigo === uno("parametro")) ?? PRONOSTICABLES[0];
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const { consultado, recientes, incendiosDelMes, ultimaMedicion, estaciones } = await pronosticoAire(p, hoy);
  const unidad = p.unidad!;
  const conDatos = estaciones.filter((e) => e.comprobaciones[0]);
  const confiables = estaciones.filter((e) => e.estimados.length > 0);
  const elegida = conDatos.find((e) => e.estacion.id === uno("estacion")) ?? confiables[0] ?? conDatos[0];
  const comprobada = elegida?.comprobaciones[0];
  const fechas = Array.from({ length: DIAS_PRONOSTICO }, (_, i) => sumarDias(hoy, i)).filter((f) => confiables.some((e) => e.estimados.some((d) => d.fecha === f)));
  const mes = MESES[Number(hoy.slice(5, 7)) - 1];
  const general = confiables.length > 0 ? conclusionRed(confiables, p) : null;
  const diarios = comprobada?.porDia.slice(-DIAS_GRAFICA) ?? [];
  const mensuales = comprobada?.porMes.filter((x) => x.dias >= DIAS_MES) ?? [];

  return (
    <>
      <PresentacionMetodo metodo={m} />
      <form key={`${p.codigo}|${elegida?.estacion.id}`} className="grid gap-3 rounded-md border border-stone-200 bg-white p-3 sm:grid-cols-3 print:hidden">
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Contaminante</Rotulo>
          <select name="parametro" defaultValue={p.codigo} className={CAMPO}>
            {PRONOSTICABLES.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Estación de la gráfica</Rotulo>
          <select name="estacion" defaultValue={elegida?.estacion.id} className={CAMPO}>
            {conDatos.map((e) => (
              <option key={e.estacion.id} value={e.estacion.id}>
                {e.estacion.nombre}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><Search className="h-4 w-4" aria-hidden />Consultar</button>
      </form>

      {confiables.length === 0 && (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">
          {recientes ? `Ninguna estación supera la comprobación con ${p.nombre.replace(/^Material/, "material")}. El pronóstico no se publica.` : "El SIC no pudo consultar los puntos de calor de los últimos días en el servidor de la NASA. El pronóstico se publica cuando los reciba."}
        </p>
      )}
      {confiables.length > 0 && (
        <dl aria-label="Datos de la estimación" className="flex flex-wrap gap-x-8 gap-y-1 rounded-md border border-stone-200 bg-white px-4 py-2 text-sm">
          {datosEstimacion(confiables, p, ultimaMedicion).map(([rotulo, valor]) => (
            <div key={rotulo} className="flex gap-1.5">
              <dt className="text-stone-600">{rotulo}:</dt>
              <dd className="font-semibold text-stone-900">{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      <UnoALaVez
        rotulo="Resultados del pronóstico"
        resultados={[
          ...(confiables.length > 0 ? [{ nombre: "Estimación por estación", icono: "Pronóstico del aire", contenido: (
        <TarjetaTablero icon={CalendarClock} titulo={fechas.length === DIAS_PRONOSTICO ? `ICA del aire estimado, del ${diaMes(fechas[0])} al ${diaMes(fechas[fechas.length - 1])}` : "ICA del aire estimado para los próximos días"} descripcion={`${p.nombre}. Valores estimados, no medidos.`} detalle={
          <Presentacion
            item={{
              algoritmo: "Regresión por mínimos cuadrados con los puntos de calor de los últimos cinco días y el ciclo anual",
              mide: `ICA del aire estimado en cada estación a partir de los puntos de calor que detectó el satélite.${fechas.length < DIAS_PRONOSTICO ? " Se publican solo los días en que el método supera la comprobación con los datos medidos." : ""}`,
              objetivo: "Estimar si el aire podría superar el nivel máximo permisible y con qué probabilidad.",
            }}
          />
        }>
          <Cierre conclusion={general} className="mb-4" />
          <Eslabones
            pasos={razones(confiables, p, hoy, recientes, incendiosDelMes).map((x, i) => ({
              ...x,
              accion:
                i === 0 && recientes ? (
                  <Link prefetch={false} href={`/red-monitoreo/avanzado/incendios?desde=${sumarDias(hoy, -DIAS_INCENDIOS)}&hasta=${sumarDias(hoy, -1)}`} className="font-medium text-cdmb-700 hover:underline print:hidden">
                    Ver los de los 13 municipios
                  </Link>
                ) : undefined,
            }))}
          />
          <h3 className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-stone-900">
            <ClipboardCheck className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
            Resultado estimado por estación
          </h3>
          <ul className="mt-1 divide-y divide-stone-200">
            {confiables.map((e) => {
              const c = conclusionEstacion(e, p, hoy);
              return (
                <li key={e.estacion.id} className="grid items-center gap-x-6 gap-y-2.5 break-inside-avoid py-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] print:grid-cols-[2fr_3fr]">
                  <div>
                    <h4 className="text-sm font-semibold text-cdmb-700">{nombreCorto(e.estacion)}</h4>
                    <p className={`font-medium italic leading-snug ${c.tono === "alerta" ? "text-red-800" : "text-stone-900"}`}>
                      <Texto>{c.sintesis}</Texto>
                    </p>
                    {c.apoyo && (
                      <p className="mt-0.5 text-sm text-stone-700">
                        <Texto>{c.apoyo}</Texto>
                      </p>
                    )}
                  </div>
                  <ol className="grid grid-cols-5 gap-1">
                    {fechas.map((f) => {
                      const d = e.estimados.find((x) => x.fecha === f);
                      const ica = d ? calcularIca(p.codigo, d.valor) : null;
                      const k = ica === null ? null : categoriaIca(ica);
                      return (
                        <li key={f} className="rounded bg-stone-100 px-1 py-1.5 text-center text-xs leading-tight tabular-nums text-stone-600 [print-color-adjust:exact]" style={k ? { backgroundColor: k.fondo, color: k.texto } : undefined}>
                          <span className="block">{f === hoy ? `Hoy, ${diaCorto(f)}` : diaTexto(f)}</span>
                          {d ? (
                            <>
                              <span className="mt-1 block text-lg font-semibold leading-none">{ica}</span>
                              <span className="mt-1 block font-medium [overflow-wrap:anywhere]">{k!.nombre}</span>
                              <span className="mt-0.5 block">
                                {numero(d.valor)} <span className="hidden sm:inline print:inline">{unidad}</span>
                              </span>
                            </>
                          ) : (
                            <span className="mt-1 block">No se publica</span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-stone-200 pt-3 text-xs leading-relaxed text-stone-600">
            En cada día: ICA del aire, categoría y concentración estimada. Lo usual es el valor central de los días medidos en {mes} desde {ARCHIVO.desde.slice(0, 4)}. Los puntos de calor se cuentan hasta ayer, {diaMes(sumarDias(hoy, -1))}, porque el día de hoy no ha terminado.
            {confiables.some((e) => e.estimados.length < fechas.length) && ` «No se publica»: en esa estación y para ese día, la estimación no redujo el error ${porcentaje(MEJORA_MINIMA)} o más en ${MESES_COMPROBADOS} meses comprobados, que es la exigencia para mostrarla. Por esta razón, unas estaciones tienen más días que otras.`}
          </p>
        </TarjetaTablero>
          ) }] : []),
          ...(elegida && comprobada ? [{ nombre: "Error de la estimación", icono: "Margen de error", contenido: (
        <TarjetaTablero
          icon={ShieldCheck}
          titulo="Error de la estimación"
          descripcion={`${nombreCorto(elegida.estacion)}, promedio mensual de ${p.nombre.replace(/^Material/, "material")} (${unidad})`}
          detalle={
            <Presentacion
              item={{
                algoritmo: "Validación mes a mes: cada mes se estima solo con los meses anteriores y se compara con lo medido",
                mide: "Diferencia entre lo estimado y lo medido en los meses ya cerrados.",
                objetivo: "Cuantificar el error de la estimación antes de usarla.",
              }}
            />
          }
        >
          <Cierre conclusion={conclusionConfiabilidad(estaciones, mensuales, p)} />
          <p className="mb-2 mt-4 text-sm text-stone-700">A menor distancia entre las dos líneas, menor error.</p>
          <GraficaEstimada porMes puntos={mensuales.map((x) => ({ fecha: `${x.mes}-01`, medido: x.medido, estimado: x.estimado }))} unidad={unidad} titulo="Promedio mensual, medido y estimado" />
          <Plegado opcional titulo="Sustento técnico: comparación día por día, error por estación e intervalos" className="mt-4">
            <div className="space-y-6 py-1">
              <Bloque titulo={`Concentración diaria medida y estimada en ${nombreCorto(elegida.estacion)}, último año comprobado`}>
                <GraficaEstimada puntos={diarios} unidad={unidad} titulo={`${p.nombre} medido y estimado en ${elegida.estacion.nombre}`} limite={p.limite?.valor} />
                <Cierre conclusion={conclusionDiaria(diarios, p)} />
              </Bloque>
              <Bloque titulo={`Error medio por estación (${unidad}) y, entre paréntesis, la reducción que se obtiene al incluir los puntos de calor frente a usar solo la temporada del año`}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[48rem] text-sm">
                    <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                      <tr>
                        {["Estación", ...ANTICIPACION, "Solo la temporada", "Sesgo", "Días dentro del intervalo", "Días comprobados"].map((t, i) => (
                          <th key={t} scope="col" className={`px-2 py-1.5 font-medium ${i ? "text-right" : "pl-0"}`}>
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
                      {estaciones.map(({ estacion, comprobaciones }) => {
                        const [c] = comprobaciones;
                        return (
                          <tr key={estacion.id}>
                            <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                              {nombreCorto(estacion)}
                            </th>
                            {c ? (
                              <>
                                {comprobaciones.map((x, k) => (
                                  <td key={ANTICIPACION[k]} className={`px-2 text-right ${esConfiable(x) ? "" : "text-stone-500"}`}>
                                    {x && (
                                      <>
                                        ±{decimales(x.error, 1)} <span className="block text-xs">({x.mejora > 0 ? porcentaje(x.mejora) : "no reduce"})</span>
                                      </>
                                    )}
                                  </td>
                                ))}
                                <td className="px-2 text-right">±{decimales(c.errorCiclo, 1)}</td>
                                <td className="px-2 text-right">{signo(c.sesgo, decimales(Math.abs(c.sesgo), 1))}</td>
                                <td className="px-2 text-right">{c.cobertura === null ? "" : porcentaje(c.cobertura)}</td>
                                <td className="px-2 text-right">{c.dias.toLocaleString("es-CO")}</td>
                              </>
                            ) : (
                              <td colSpan={9} className="px-2 text-right text-stone-600">
                                Menos de un año de datos en común con el archivo de puntos de calor
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
<Cierre conclusion={conclusionError(estaciones, p)} />
              </Bloque>
              {confiables.length > 0 && (
                <Bloque titulo={`Intervalo de cada estimación (${unidad}) y probabilidad de superar ${numero(p.limite!.valor)} ${unidad}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[40rem] text-sm">
                      <thead className="border-b border-stone-200 text-xs text-stone-600">
                        <tr>
                          {["Estación", ...fechas.map((f) => (f === hoy ? "Hoy" : diaTexto(f))), "Probabilidad", "Efecto de los puntos de calor"].map((t, i) => (
                            <th key={t} scope="col" className={`py-1.5 font-medium ${i ? "px-2 text-right" : "pr-2 text-left"}`}>
                              {t}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
                        {confiables.map((e) => (
                          <tr key={e.estacion.id}>
                            <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                              {nombreCorto(e.estacion)}
                            </th>
                            {fechas.map((f) => {
                              const d = e.estimados.find((x) => x.fecha === f);
                              return (
                                <td key={f} className="px-2 text-right">
                                  {d && `${numero(d.bajo)} a ${numero(d.alto)}`}
                                </td>
                              );
                            })}
                            <td className="px-2 text-right">{probabilidad(Math.max(...e.estimados.map((d) => d.riesgo ?? 0)))}</td>
                            <td className="px-2 text-right">{e.habitual && signo(e.habitual.incendios, porcentaje(e.habitual.incendios))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-stone-600">
                    Efecto de los puntos de calor: cambio de la estimación de hoy por las detecciones recientes, frente a las de un {mes} medio.
                    {consultado && ` Puntos de calor consultados el ${new Date(consultado).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short", hour12: false })}.`}
                  </p>
                </Bloque>
              )}
            </div>
          </Plegado>
        </TarjetaTablero>
          ) }] : []),
        ]}
      />
      <FichaPlegada metodo={m} />
    </>
  );
}
