import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChartLine, ClipboardCheck, Search, ShieldCheck } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { calcularIca, categoriaIca, sumarDias } from "@/lib/red-monitoreo";
import { MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { decimales, fechaTexto, plural, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { ARCHIVO, DIAS_INCENDIOS } from "@/lib/red-monitoreo-incendios";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { esConfiable } from "@/lib/red-monitoreo-pronostico";
import { conclusionDiaria, conclusionError, conclusionEstacion, conclusionMensual, conclusionRed, type Conclusion } from "@/lib/red-monitoreo-pronostico-conclusiones";
import { DIAS_PRONOSTICO, pronosticoAire, PRONOSTICABLES } from "@/lib/red-monitoreo-pronostico-datos";
import { TarjetaTablero } from "@/components/tablero";
import { FichaMetodo, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { GraficaEstimada } from "@/components/red-monitoreo/GraficaEstimada";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import { Cifras } from "@/components/red-monitoreo/Inferencias";
import { Destacado, Texto } from "@/components/red-monitoreo/Destacado";

export const metadata: Metadata = { title: "Pronóstico del aire — Red de monitoreo — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const DIAS_GRAFICA = 365;
/** Con menos días, el promedio de un mes no lo representa. */
const DIAS_MES = 10;
const diaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const ANTICIPACION = ["Hoy", "Mañana", "En 2 días", "En 3 días", "En 4 días"];

/** La conclusión de una gráfica o tabla, debajo de ella. */
const Cierre = ({ conclusion: c }: { conclusion: Conclusion | null }) =>
  c && (
    <Destacado tono={c.tono} rotulo="Conclusión" className="mt-4" apoyo={<Texto>{c.apoyo}</Texto>}>
      <Texto>{c.sintesis}</Texto>
    </Destacado>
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
  const general = confiables.length > 0 ? conclusionRed(confiables, p) : null;
  const diarios = comprobada?.porDia.slice(-DIAS_GRAFICA) ?? [];
  const mensuales = comprobada?.porMes.filter((x) => x.dias >= DIAS_MES) ?? [];

  return (
    <>
      <PresentacionMetodo metodo={m} />
      <form key={`${p.codigo}|${elegida?.estacion.id}`} className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-3 print:hidden">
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
          <Rotulo>Estación de las gráficas</Rotulo>
          <select name="estacion" defaultValue={elegida?.estacion.id} className={CAMPO}>
            {conDatos.map((e) => (
              <option key={e.estacion.id} value={e.estacion.id}>
                {e.estacion.nombre}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700"><Search className="h-4 w-4" aria-hidden />Consultar</button>
      </form>

      {confiables.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">
          {recientes ? `Ninguna estación pasa la comprobación con ${p.nombre.replace(/^Material/, "material")}. El pronóstico no se publica.` : "El SIC no pudo consultar los incendios de los últimos días en el servidor de la NASA. El pronóstico se publica cuando los reciba."}
        </p>
      ) : (
        <TarjetaTablero
          icon={CalendarClock}
          titulo="ICA del aire estimado por estación"
          descripcion={`${p.nombre}, ${fechaTexto(fechas[0])} a ${fechaTexto(fechas[fechas.length - 1])}`}
          detalle="Los valores son estimados, no medidos: ICA del aire de cada día y, debajo, la concentración y su intervalo. No reemplazan el ICA oficial del SVCA."
        >
          {general && (
            <Destacado
              tono={general.tono}
              className="mb-4"
              apoyo={
                <>
                  <Texto>{general.apoyo}</Texto>
                  {recientes && (
                    <>
                      {" "}
                      El satélite registró {plural(recientes[0], "detección de incendio", "detecciones de incendio")} en la jurisdicción de la CDMB y a menos de 100 km de su límite, y {recientes[1].toLocaleString("es-CO")} entre 100 y 300 km, en los últimos {DIAS_INCENDIOS} días completos
                      {incendiosDelMes !== null && ` (mediana de ${MESES[Number(hoy.slice(5, 7)) - 1]} en las dos zonas: ${numero(Math.round(incendiosDelMes))})`}.{" "}
                      <Link prefetch={false} href="/red-monitoreo/avanzado/incendios?mapa=reciente#mapa" className="font-medium text-cdmb-700 hover:underline print:hidden">
                        Ver el mapa
                      </Link>
                    </>
                  )}
                </>
              }
            >
              <Texto>{general.sintesis}</Texto>
            </Destacado>
          )}
          <div className="mb-4">
            <Cifras
              cifras={[
                { nombre: "Incendios del satélite, casi en tiempo real", valor: `hasta el ${fechaTexto(sumarDias(hoy, -1))}` },
                { nombre: "Mediciones del SVCA con que se ajusta el cálculo", valor: `${ARCHIVO.desde.slice(0, 4)} a ${ARCHIVO.hasta.slice(0, 4)}` },
                ...(ultimaMedicion ? [{ nombre: "Última medición del SVCA cargada", valor: fechaTexto(ultimaMedicion) }] : []),
              ]}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-separate border-spacing-1 text-sm">
              <thead className="text-xs text-stone-600">
                <tr>
                  <th scope="col" className="text-left font-medium">
                    Estación
                  </th>
                  {fechas.map((f) => (
                    <th key={f} scope="col" className="font-medium">
                      {f === hoy ? `hoy, ${diaTexto(f).replace(/^\S+ /, "")}` : diaTexto(f)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {confiables.map((e) => (
                  <tr key={e.estacion.id}>
                    <th scope="row" className="pr-2 text-left font-normal text-stone-800">
                      {nombreCorto(e.estacion)}
                    </th>
                    {fechas.map((f) => {
                      const d = e.estimados.find((x) => x.fecha === f);
                      const ica = d ? calcularIca(p.codigo, d.valor) : null;
                      const k = ica === null ? null : categoriaIca(ica);
                      return (
                        <td key={f} title={k?.nombre} className="rounded bg-stone-50 px-2 py-1.5 text-center text-xs tabular-nums text-stone-600 [print-color-adjust:exact]" style={k ? { backgroundColor: k.fondo, color: k.texto } : undefined}>
                          {d ? (
                            <>
                              <span className="block text-sm font-semibold">{ica}</span>
                              <span className="block">
                                {numero(d.valor)} {unidad}
                              </span>
                              <span className="block">
                                {numero(d.bajo)} a {numero(d.alto)}
                              </span>
                            </>
                          ) : (
                            "No se publica"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="mt-5 flex items-center gap-1.5 border-t border-stone-200 pt-4 text-sm font-semibold text-stone-900">
            <ClipboardCheck className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
            Conclusión por estación
          </h3>
          <ul className="divide-y divide-stone-200">
            {confiables.map((e) => {
              const c = conclusionEstacion(e, p, hoy);
              return (
                <li key={e.estacion.id} className="grid items-center gap-x-8 gap-y-2.5 break-inside-avoid py-3 lg:grid-cols-2 print:grid-cols-2">
                  <div>
                    <h4 className="text-xs font-medium text-cdmb-700">{nombreCorto(e.estacion)}</h4>
                    <p className={`font-medium italic leading-snug ${c.tono === "alerta" ? "text-red-800" : "text-stone-900"}`}>
                      <Texto>{`${c.sintesis} ${c.apoyo}`}</Texto>
                    </p>
                  </div>
                  <Cifras cifras={c.cifras} />
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-stone-600">
            La mediana corresponde a los días medidos en {MESES[Number(hoy.slice(5, 7)) - 1]} de {ARCHIVO.desde.slice(0, 4)} a {ARCHIVO.hasta.slice(0, 4)}. Efecto de los incendios: cambio de la estimación de hoy por las detecciones recientes, frente a las de un {MESES[Number(hoy.slice(5, 7)) - 1]} medio. Un cambio de la concentración es definido si supera el error del modelo.
          </p>
        </TarjetaTablero>
      )}

      {elegida && comprobada && (
        <>
          <TarjetaTablero
            icon={ChartLine}
            titulo="Contraste diario entre concentración estimada y medida"
            descripcion={`${elegida.estacion.nombre}, ${p.nombre} (${unidad})`}
            detalle={`Último año comprobado, día por día. El archivo de incendios de la NASA llega hasta el ${fechaTexto(ARCHIVO.hasta)}.`}
          >
            <GraficaEstimada puntos={diarios} unidad={unidad} titulo={`${p.nombre} medido y estimado en ${elegida.estacion.nombre}`} limite={p.limite?.valor} />
            <Cierre conclusion={conclusionDiaria(diarios, p)} />
          </TarjetaTablero>
          <TarjetaTablero icon={ChartLine} titulo="Validación mensual del modelo" descripcion={`${elegida.estacion.nombre}, ${p.nombre} (${unidad})`} detalle="Promedio de los días comprobados de cada mes, medido y estimado.">
            <GraficaEstimada porMes puntos={mensuales.map((x) => ({ fecha: `${x.mes}-01`, medido: x.medido, estimado: x.estimado }))} unidad={unidad} titulo="Promedio mensual, medido y estimado" />
            <Cierre conclusion={conclusionMensual(mensuales, p)} />
          </TarjetaTablero>
        </>
      )}

      <TarjetaTablero
        icon={ShieldCheck}
        titulo="Error de estimación según la anticipación"
        descripcion={`${p.nombre} (${unidad})`}
        detalle={`Error medio en días que ya se midieron. Entre paréntesis, cuánto reduce el error frente a usar solo la temporada del año.`}
      >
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
                        Menos de un año de datos en común con el archivo de incendios
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Cierre conclusion={conclusionError(estaciones, p)} />
        <p className="mt-3 text-xs text-stone-600">
          {consultado ? `Incendios consultados el ${new Date(consultado).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short", hour12: false })}. ` : ""}
        </p>
      </TarjetaTablero>
      <FichaMetodo metodo={m} />
    </>
  );
}
