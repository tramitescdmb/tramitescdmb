import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn, Flame, ListChecks } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { leerPeriodo, sumarDias } from "@/lib/red-monitoreo";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, fechaTexto, intervalo, plural, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { diasDeRed, episodiosDeRed, evidencia, FACTOR_ALTO, FACTOR_ESTACION, type EpisodioHumo, type Lectura } from "@/lib/red-monitoreo-humo";
import { ARCHIVO, CENTRO, celdas, conteo, DIAS_INCENDIOS, incendiosHasta, RADIO } from "@/lib/red-monitoreo-incendios";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { PRONOSTICABLES, serieAire } from "@/lib/red-monitoreo-pronostico-datos";
import { TarjetaTablero } from "@/components/tablero";
import { BarrasDivergentes } from "@/components/red-monitoreo/BarrasDivergentes";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { FichaMetodo, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { MapaIncendios } from "@/components/red-monitoreo/MapaIncendios";

export const metadata: Metadata = { title: "Incendios por satélite — Red de monitoreo — CDMB" };

const PARTICULAS = PRONOSTICABLES.filter((p) => p.codigo.startsWith("PM"));
const LECTURAS: Record<Lectura, [string, string]> = {
  compatible: ["Compatible con incendios", "bg-orange-100 text-orange-900"],
  dudosa: ["No concluyente", "bg-stone-100 text-stone-700"],
  "sin-senal": ["Sin señal de incendios", "bg-sky-100 text-sky-900"],
  "sin-archivo": ["Sin archivo de incendios", "bg-white text-stone-500 ring-1 ring-stone-200"],
};
const QUINTOS = ["Muy pocos incendios", "Pocos", "Lo habitual", "Muchos", "Los más altos del mes"];
const FUERZA = (rho: number) => (rho >= 0.7 ? "fuerte" : rho >= 0.4 ? "moderada" : rho >= 0.2 ? "débil" : "sin relación");

export default async function IncendiosPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0]?.trim() || undefined;
  const m = metodo("incendios");
  const p = PARTICULAS.find((x) => x.codigo === uno("parametro")) ?? PARTICULAS[0];
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const [incendios, series] = await Promise.all([incendiosHasta(hoy), serieAire(p.codigo, hoy)]);
  const total = (dia: string) => {
    const c = conteo(incendios, dia);
    return c && c[0] + c[1];
  };
  const dias = diasDeRed(series.map((s) => s.dias), total);
  const prueba = evidencia(dias);
  const disponible = dias.length ? { desde: dias[0].fecha, hasta: dias[dias.length - 1].fecha } : null;
  const periodo = disponible && leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "todo");
  const altos = periodo ? episodiosDeRed(dias.filter((d) => d.fecha >= periodo.desde && d.fecha <= periodo.hasta)) : [];
  const conArchivo = altos.filter((e) => e.lectura !== "sin-archivo");
  const compatibles = conArchivo.filter((e) => e.lectura === "compatible").length;

  const elegido = altos.find((e) => e.desde === uno("dia") && e.pico.incendios !== null);
  const ultimo = incendios.reciente?.hasta ?? ARCHIVO.hasta;
  const fin = elegido?.pico.fecha ?? ultimo;
  const enMapa = conteo(incendios, fin);
  const consulta = (dia: string) => `/red-monitoreo/avanzado/incendios?${direccionRed({ parametro: p.codigo, desde: periodo!.desde, hasta: periodo!.hasta, dia })}#mapa`;

  return (
    <>
      <PresentacionMetodo metodo={m} />

      <TarjetaTablero
        id="mapa"
        icon={Flame}
        titulo={elegido ? `Incendios antes del ${fechaTexto(fin)}` : "Incendios de los últimos días"}
        descripcion={intervalo(sumarDias(fin, 1 - DIAS_INCENDIOS), fin)}
        detalle={`Detecciones del satélite NOAA-20 en ${DIAS_INCENDIOS} días, por celdas de unos 55 km. El área de cada círculo es proporcional al número de detecciones. Los anillos marcan 100 y ${RADIO} km, el contorno verde es la jurisdicción de la CDMB y los puntos verdes, las estaciones del aire.`}
      >
        <p className="mb-3 text-sm text-stone-700">
          {enMapa ? (
            <>
              {plural(enMapa[0], "detección", "detecciones")} a menos de 100 km y {enMapa[1].toLocaleString("es-CO")} entre 100 y {RADIO} km.
              {elegido && ` El ${p.nombre.replace(/^Material particulado /, "")} llegó a ${numero(elegido.pico.valor)} ${p.unidad}, ${decimales(elegido.pico.veces, 1)} veces lo habitual del mes, y hubo más incendios que en el ${porcentaje(elegido.pico.percentil!)} de los días del mismo mes.`}
              {!incendios.reciente && !elegido && " La NASA no ha entregado los últimos días: el mapa muestra el final del archivo."}{" "}
            </>
          ) : (
            "Sin datos de incendios para esos días. "
          )}
          {elegido && (
            <Link prefetch={false} href="/red-monitoreo/avanzado/incendios" className="font-medium text-cdmb-700 hover:underline print:hidden">
              Ver los últimos días
            </Link>
          )}
        </p>
        <MapaIncendios celdas={celdas(incendios, fin)} centro={CENTRO} estaciones={series.flatMap(({ estacion: e }) => (e.latitud !== null && e.longitud !== null ? [{ nombre: e.nombre, lat: e.latitud, lon: e.longitud }] : []))} />
      </TarjetaTablero>

      {!periodo ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin días con dos estaciones o más.</p>
      ) : (
        <>
          {prueba && (
            <TarjetaTablero
              icon={ChartColumn}
              titulo={`${p.nombre} según los incendios de la región`}
              descripcion={`${intervalo(disponible!.desde, disponible!.hasta < ARCHIVO.hasta ? disponible!.hasta : ARCHIVO.hasta)}, ${plural(prueba.dias, "día", "días")}`}
              detalle="Los días de cada mes calendario se ordenan de menos a más incendios y se dividen en cinco grupos iguales. Cada barra es la diferencia entre lo medido y lo habitual del mes."
            >
              <p className="mb-3 text-sm text-stone-700">
                Descontada la temporada, la relación es {FUERZA(prueba.rho.seca)} de enero a abril (ρ = {decimales(prueba.rho.seca)}) y {FUERZA(prueba.rho.resto)} de mayo a diciembre (ρ = {decimales(prueba.rho.resto)}). El {porcentaje(prueba.altos.conIncendios)} de los días altos tuvo muchos incendios en la región; en los demás días, el {porcentaje(prueba.demas.conIncendios)}.
              </p>
              <BarrasDivergentes etiquetas="w-32 sm:w-44" datos={prueba.quintos.map((q, i) => ({ clave: QUINTOS[i], etiqueta: QUINTOS[i], valor: q.cambio, texto: signo(q.cambio, porcentaje(q.cambio)), nota: plural(q.dias, "día", "días") }))} />
            </TarjetaTablero>
          )}

          <form key={`${p.codigo}|${periodo.desde}|${periodo.hasta}`} className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
            <label className="text-xs font-medium text-stone-600">
              Contaminante
              <select name="parametro" defaultValue={p.codigo} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
                {PARTICULAS.map((x) => (
                  <option key={x.codigo} value={x.codigo}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </label>
            <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={disponible!} />
            <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Consultar</button>
          </form>

          <TarjetaTablero
            icon={ListChecks}
            titulo="Días altos y su relación con los incendios"
            descripcion={`${p.nombre}, ${intervalo(periodo.desde, periodo.hasta)}`}
            detalle={`Días seguidos en los que la red superó en ${Math.round((FACTOR_ALTO - 1) * 100)} % o más lo habitual del mes. No implica superar la norma. Al elegir la fecha, el mapa muestra los incendios de los ${DIAS_INCENDIOS} días hasta el valor más alto.`}
            sinRelleno
            className="print:break-inside-auto!"
          >
            {altos.length === 0 ? (
              <p className="px-5 py-6 text-sm text-stone-600">Ninguno en el periodo.</p>
            ) : (
              <>
                {conArchivo.length > 0 && (
                  <p className="px-5 pt-4 text-sm text-stone-700">
                    {compatibles} de {plural(conArchivo.length, "caso", "casos")} con archivo de incendios {compatibles === 1 ? "es compatible" : "son compatibles"} con incendios en la región.
                  </p>
                )}
                {conArchivo.length > 0 && <TablaDias casos={conArchivo} elegido={elegido} consulta={consulta} unidad={p.unidad!} />}
                {altos.length > conArchivo.length && (
                  <details className="border-t border-stone-100" open={conArchivo.length === 0}>
                    <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-cdmb-700">{plural(altos.length - conArchivo.length, "caso", "casos")} sin archivo de incendios</summary>
                    <TablaDias casos={altos.filter((e) => e.lectura === "sin-archivo")} unidad={p.unidad!} />
                  </details>
                )}
                <p className="border-t border-stone-100 px-5 py-3 text-xs text-stone-600">
                  Una estación cuenta como afectada si supera lo habitual de su mes en {Math.round((FACTOR_ESTACION - 1) * 100)} % o más. La NASA publica el archivo de cada año al terminar: hoy llega hasta el {fechaTexto(ARCHIVO.hasta)}
                  {incendios.reciente && `, más los días del ${intervalo(incendios.reciente.desde, incendios.reciente.hasta)}`}.
                </p>
              </>
            )}
          </TarjetaTablero>
        </>
      )}
      <FichaMetodo metodo={m} />
    </>
  );
}

function TablaDias({ casos, elegido, consulta, unidad }: { casos: EpisodioHumo[]; elegido?: EpisodioHumo; consulta?: (dia: string) => string; unidad: string }) {
  return (
    <div className="max-h-[34rem] overflow-auto print:max-h-none">
      <table className="w-full min-w-[46rem] text-sm">
        <thead className="sticky top-0 border-b border-stone-200 bg-white text-left text-xs text-stone-600">
          <tr>
            <th scope="col" className="px-5 py-2 font-medium">
              Fechas
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Día más alto ({unidad})
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Veces lo habitual
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Estaciones afectadas
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Incendios en {DIAS_INCENDIOS} días
            </th>
            <th scope="col" className="px-5 py-2 font-medium">
              Lectura
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
          {casos.map((e) => (
            <tr key={e.desde} className={e === elegido ? "bg-stone-50" : undefined}>
              <th scope="row" className="px-5 py-2 text-left font-normal">
                {!consulta ? (
                  e.dias === 1 ? fechaTexto(e.desde) : intervalo(e.desde, e.hasta)
                ) : (
                  <Link prefetch={false} href={consulta(e.desde)} className="text-cdmb-700 hover:underline">
                    {e.dias === 1 ? fechaTexto(e.desde) : intervalo(e.desde, e.hasta)}
                  </Link>
                )}
              </th>
              <td className="px-3 py-2 text-right">{numero(e.pico.valor)}</td>
              <td className="px-3 py-2 text-right">{decimales(e.pico.veces, 1)}</td>
              <td className="px-3 py-2 text-right">
                {e.pico.afectadas} de {e.pico.miden}
              </td>
              <td className="px-3 py-2 text-right">{e.pico.incendios === null ? "" : e.pico.incendios.toLocaleString("es-CO")}</td>
              <td className="px-5 py-2">
                <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium [print-color-adjust:exact] ${LECTURAS[e.lectura][1]}`}>{LECTURAS[e.lectura][0]}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
