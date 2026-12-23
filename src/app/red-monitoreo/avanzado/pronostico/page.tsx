import type { Metadata } from "next";
import { CalendarClock, ChartLine, ShieldCheck } from "lucide-react";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { calcularIca, categoriaIca, sumarDias } from "@/lib/red-monitoreo";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { fechaTexto, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { DIAS_PRONOSTICO } from "@/lib/red-monitoreo-cams";
import { esConfiable, MEJORA_MINIMA, MESES_COMPROBADOS } from "@/lib/red-monitoreo-pronostico";
import { pronosticoAire, PRONOSTICABLES } from "@/lib/red-monitoreo-pronostico-datos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { FichaMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { GraficaEstimada, type PuntoEstimado } from "@/components/red-monitoreo/GraficaEstimada";
import { TituloVista } from "@/components/red-monitoreo/Marco";

export const metadata: Metadata = { title: "Pronóstico del aire — Red de monitoreo — CDMB" };

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const DIAS_MEDIDOS = 45;
const diaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function PronosticoPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const m = metodo("pronostico");
  const p = PRONOSTICABLES.find((x) => x.codigo === uno("parametro")) ?? PRONOSTICABLES[0];
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const datos = await pronosticoAire(p, hoy);
  const unidad = p.unidad!;
  const confiables = datos?.estaciones.filter((e) => e.estimados.length > 0) ?? [];
  const elegida = confiables.find((e) => e.estacion.id === uno("estacion")) ?? confiables[0];
  // El último día de la corrida puede venir incompleto: solo salen los días con estimación.
  const fechas = Array.from({ length: DIAS_PRONOSTICO + 1 }, (_, i) => sumarDias(hoy, i)).filter((f) => elegida?.estimados.some((d) => d.fecha === f));

  const puntos: PuntoEstimado[] = [];
  if (elegida) {
    const medidos = new Map(elegida.medidos.map((d) => [d.fecha, d.valor]));
    const estimados = new Map(elegida.estimados.map((d) => [d.fecha, d]));
    const inicio = sumarDias(elegida.ultimo < hoy ? elegida.ultimo : hoy, -DIAS_MEDIDOS);
    for (let f = inicio; f <= fechas[fechas.length - 1]; f = sumarDias(f, 1)) {
      const e = estimados.get(f);
      if (medidos.has(f) || e) puntos.push({ fecha: f, medido: medidos.get(f) ?? null, estimado: e?.valor ?? null, ...(e && { bajo: e.bajo, alto: e.alto }) });
    }
  }
  const mayor = confiables
    .flatMap((e) => e.estimados.filter((d) => d.fecha >= hoy).map((d) => ({ e, d })))
    .reduce<{ e: (typeof confiables)[number]; d: (typeof confiables)[number]["estimados"][number] } | null>((x, y) => (!x || y.d.valor > x.d.valor ? y : x), null);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <TituloVista titulo={m.nombre} muestra={m.objeto} />
        <div className="print:hidden">
          <BotonImprimir />
        </div>
      </div>
      <form key={`${p.codigo}|${elegida?.estacion.id}`} className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-3 print:hidden">
        <label className="text-xs font-medium text-stone-600">
          Contaminante
          <select name="parametro" defaultValue={p.codigo} className={CAMPO}>
            {PRONOSTICABLES.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-stone-600">
          Estación de la gráfica
          <select name="estacion" defaultValue={elegida?.estacion.id} className={CAMPO}>
            {confiables.map((e) => (
              <option key={e.estacion.id} value={e.estacion.id}>
                {e.estacion.nombre}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Consultar</button>
      </form>

      {!datos ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">El modelo de Copernicus no está disponible en este momento.</p>
      ) : (
        <>
          {!elegida || fechas.length === 0 ? (
            <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">
              Ninguna estación pasa la comprobación con {nombreParametro(p.nombre)}. El pronóstico no se publica.
            </p>
          ) : (
            <>
              <TarjetaTablero
                icon={CalendarClock}
                titulo="ICA del aire estimado por estación"
                descripcion={`${p.nombre}, ${fechaTexto(fechas[0])} a ${fechaTexto(fechas[fechas.length - 1])}`}
                detalle="Valor estimado de cada día y, debajo, la concentración. No es una medición y no reemplaza el ICA oficial del SVCA."
              >
                {mayor && (
                  <p className="mb-3 text-sm text-stone-700">
                    El valor más alto se estima en {mayor.e.estacion.nombre}, el {fechaTexto(mayor.d.fecha)}: {numero(mayor.d.valor)} {unidad}, entre {numero(mayor.d.bajo)} y {numero(mayor.d.alto)}.
                    {mayor.d.riesgo !== null && ` La probabilidad de superar ${numero(p.limite!.valor)} ${unidad} es de ${mayor.d.riesgo < 0.01 ? "menos del 1 %" : porcentaje(mayor.d.riesgo)}.`}
                  </p>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[40rem] border-separate border-spacing-1 text-sm">
                    <thead className="text-xs text-stone-600">
                      <tr>
                        <th scope="col" className="text-left font-medium">
                          Estación
                        </th>
                        {fechas.map((f) => (
                          <th key={f} scope="col" className="font-medium">
                            {f === hoy ? "hoy" : diaTexto(f)}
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
                              <td
                                key={f}
                                title={d && k ? `${k.nombre}. Entre ${numero(d.bajo)} y ${numero(d.alto)} ${unidad}` : undefined}
                                className="rounded bg-stone-50 px-2 py-1.5 text-center tabular-nums [print-color-adjust:exact]"
                                style={k ? { backgroundColor: k.fondo, color: k.texto } : undefined}
                              >
                                {d && (
                                  <>
                                    <span className="block font-semibold">{ica}</span>
                                    <span className="block text-xs">
                                      {numero(d.valor)} {unidad}
                                    </span>
                                  </>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TarjetaTablero>

              <TarjetaTablero icon={ChartLine} titulo={`Medido y estimado en ${elegida.estacion.nombre}`} descripcion={`${p.nombre} (${unidad}). Último dato medido: ${fechaTexto(elegida.ultimo)}`} detalle="Los últimos días medidos y la estimación hasta el último día del modelo. La franja contiene 8 de cada 10 días comprobados.">
                <GraficaEstimada puntos={puntos} unidad={unidad} titulo={`${p.nombre} medido y estimado en ${elegida.estacion.nombre}`} limite={p.limite?.valor} marca={{ fecha: hoy, texto: "Hoy" }} />
              </TarjetaTablero>

              <TarjetaTablero
                icon={ChartLine}
                titulo="Comprobación mes a mes"
                descripcion={`${elegida.estacion.nombre}, ${p.nombre} (${unidad})`}
                detalle="Promedio medido de cada mes y el que se habría estimado con el ajuste hecho solo con los meses anteriores."
              >
                <GraficaEstimada porMes puntos={elegida.comprobacion!.porMes.map((x) => ({ fecha: `${x.mes}-01`, medido: x.medido, estimado: x.estimado }))} unidad={unidad} titulo="Promedio mensual medido y estimado" />
              </TarjetaTablero>
            </>
          )}

          <TarjetaTablero
            icon={ShieldCheck}
            titulo="Margen de error medido"
            descripcion={`${p.nombre} (${unidad})`}
            detalle={`Error del pronóstico en días que ya se midieron, frente al de usar solo la temporada del año en la estación. Se publica la estación con ${MESES_COMPROBADOS} meses comprobados o más y una reducción del error de ${MEJORA_MINIMA * 100} % o más.`}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-sm">
                <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                  <tr>
                    {["Estación", "Error medio", "Error con solo la temporada", "Reducción del error", "Sesgo", "Días dentro del intervalo", "Días comprobados", "Se publica"].map((t, i) => (
                      <th key={t} scope="col" className={`px-2 py-1.5 font-medium ${i ? "text-right" : "pl-0"}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
                  {datos.estaciones.map(({ estacion, comprobacion: c }) => (
                    <tr key={estacion.id}>
                      <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                        {estacion.nombre}
                      </th>
                      {c ? (
                        <>
                          <td className="px-2 text-right">±{numero(c.error)}</td>
                          <td className="px-2 text-right">±{numero(c.errorCiclo)}</td>
                          <td className="px-2 text-right">{signo(c.mejora, porcentaje(c.mejora)).replace("+", "")}</td>
                          <td className="px-2 text-right">{signo(c.sesgo, numero(Math.abs(c.sesgo)))}</td>
                          <td className="px-2 text-right">{c.cobertura === null ? "" : porcentaje(c.cobertura)}</td>
                          <td className="px-2 text-right">{c.dias.toLocaleString("es-CO")}</td>
                        </>
                      ) : (
                        <td colSpan={6} className="px-2 text-right text-stone-600">
                          Menos de un año de datos en común con el modelo
                        </td>
                      )}
                      <td className="px-2 text-right">{esConfiable(c) ? "Sí" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-stone-600">
              Modelo consultado el {new Date(datos.consultado).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short", hour12: false })}. Contiene información modificada del Servicio de Vigilancia Atmosférica de Copernicus (CAMS), obtenida de{" "}
              <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">
                Open-Meteo.com
              </a>{" "}
              y ajustada por el SIC.
            </p>
          </TarjetaTablero>
        </>
      )}
      <FichaMetodo metodo={m} />
    </>
  );
}

const nombreParametro = (n: string) => n.replace("Material particulado ", "").replace(/^Ozono/, "ozono");
