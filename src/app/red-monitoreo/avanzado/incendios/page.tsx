import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn, CloudOff, Flame, ListChecks, MapPinned, Search } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { leerPeriodo, sumarDias } from "@/lib/red-monitoreo";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, fechaTexto, intervalo, lista, plural, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { lapso } from "@/lib/red-monitoreo-comentarios";
import { diasDeRed, episodiosDeRed, evidencia, FACTOR_ALTO, FACTOR_ESTACION, type EpisodioHumo, type Lectura } from "@/lib/red-monitoreo-humo";
import { ARCHIVO, conteo, contornos, detecciones, DIAS_INCENDIOS, incendiosHasta, porMunicipio, RADIO, RADIO_CERCA, sinArchivo, type Incendios } from "@/lib/red-monitoreo-incendios";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { PRONOSTICABLES, serieAire } from "@/lib/red-monitoreo-pronostico-datos";
import { TarjetaTablero } from "@/components/tablero";
import { BarrasDivergentes } from "@/components/red-monitoreo/BarrasDivergentes";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { FichaMetodo, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { MapaMunicipios } from "@/components/red-monitoreo/MapaMunicipios";
import { MapaIncendios } from "@/components/red-monitoreo/MapaIncendios";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import { Destacado } from "@/components/red-monitoreo/Destacado";
import { Extenso } from "@/components/red-monitoreo/Extenso";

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
  // El archivo de incendios empieza antes que la serie del aire, y la lectura reciente llega más acá.
  const fechas = [ARCHIVO.desde, incendios.reciente?.hasta ?? ARCHIVO.hasta, ...(dias.length ? [dias[0].fecha, dias[dias.length - 1].fecha] : [])].sort();
  const disponible = { desde: fechas[0], hasta: fechas[fechas.length - 1] };
  const periodo = leerPeriodo({ periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") }, disponible, "todo");
  const delPeriodo = dias.filter((d) => d.fecha >= periodo.desde && d.fecha <= periodo.hasta);
  const comparados = delPeriodo.filter((d) => d.incendios !== null);
  const prueba = evidencia(delPeriodo);
  const altos = episodiosDeRed(delPeriodo);
  const conArchivo = altos.filter((e) => e.lectura !== "sin-archivo");
  const compatibles = conArchivo.filter((e) => e.lectura === "compatible").length;

  const elegido = altos.find((e) => e.desde === uno("dia") && e.pico.incendios !== null);
  const reciente = !elegido && uno("mapa") === "reciente";
  const fin = elegido?.pico.fecha ?? incendios.reciente?.hasta ?? ARCHIVO.hasta;
  const mapa = elegido || reciente ? { desde: sumarDias(fin, 1 - DIAS_INCENDIOS), hasta: fin } : { desde: periodo.desde, hasta: periodo.hasta };
  const enMapa = detecciones(incendios, mapa.desde, mapa.hasta);
  const hueco = sinArchivo(incendios, mapa.desde, mapa.hasta);
  const municipiosMapa = porMunicipio(incendios, mapa.desde, mapa.hasta).filter((x) => x.n > 0);
  const enJurisdiccion = municipiosMapa.reduce((s, x) => s + x.n, 0);
  const consultado = periodo.clave ? { periodo: periodo.clave } : { desde: periodo.desde, hasta: periodo.hasta };
  const vista = (q: Record<string, string>) => `/red-monitoreo/avanzado/incendios?${direccionRed({ parametro: p.codigo, ...consultado, ...q })}#mapa`;
  const VISTAS_MAPA = [
    { nombre: "Resumen del periodo", href: vista({}), activa: !elegido && !reciente },
    { nombre: "Últimos cinco días", href: vista({ mapa: "reciente" }), activa: reciente },
  ];
  const consulta = (dia: string) => vista({ dia });

  return (
    <>
      <PresentacionMetodo metodo={m} />

      <form key={`${p.codigo}|${periodo.desde}|${periodo.hasta}`} className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Contaminante</Rotulo>
          <select name="parametro" defaultValue={p.codigo} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
            {PARTICULAS.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nombre}
              </option>
            ))}
          </select>
        </label>
        <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={disponible} />
        <button className="self-end inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700"><Search className="h-4 w-4" aria-hidden />Consultar</button>
      </form>

      <TarjetaTablero
        id="mapa"
        icon={Flame}
        titulo={elegido ? `Incendios antes del ${fechaTexto(fin)}` : reciente ? "Incendios de los últimos cinco días" : "Incendios del periodo"}
        descripcion={intervalo(mapa.desde, mapa.hasta)}
        detalle={`Detecciones del satélite NOAA-20, por celdas de unos 55 km. Un punto de calor es un sitio con vegetación en llamas al paso del satélite. El área de cada círculo es proporcional a su número. El área verde son los 13 municipios de la jurisdicción de la CDMB y los puntos verdes, las estaciones del aire. Las líneas punteadas están a ${RADIO_CERCA} y a ${RADIO} km del límite de la jurisdicción.`}
      >
        <nav className="mb-4 inline-flex overflow-hidden rounded-md border border-stone-300 text-sm print:hidden" aria-label="Fechas del mapa">
          {VISTAS_MAPA.map((v) => (
            <Link key={v.nombre} prefetch={false} scroll={false} href={v.href} aria-current={v.activa ? "true" : undefined} className={`px-3 py-2 ${v.activa ? "bg-cdmb-600 font-medium text-white" : "text-stone-700 hover:bg-stone-50"}`}>
              {v.nombre}
            </Link>
          ))}
        </nav>
        {(hueco || (reciente && !incendios.reciente)) && (
          <p className="mb-4 flex gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <CloudOff className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
            {hueco
              ? `Sin detecciones disponibles del ${lapso(hueco)}. La NASA publica el archivo de cada año al terminar.`
              : "El SIC no pudo consultar los incendios de los últimos días en el servidor de la NASA. El mapa muestra los últimos cinco días de la copia guardada."}
          </p>
        )}
        <Destacado className="mb-4">
          {`Del ${lapso(mapa)}, el satélite ${enJurisdiccion ? `detectó ${plural(enJurisdiccion, "punto de calor", "puntos de calor")} dentro de los 13 municipios${elegido || reciente ? `: ${lista(municipiosMapa.map((x) => `${x.municipio} (${x.n})`))}` : ""}` : "no detectó puntos de calor dentro de los 13 municipios"}. Fuera de ellos detectó ${(enMapa.cerca - enJurisdiccion).toLocaleString("es-CO")} a menos de ${RADIO_CERCA} km y ${enMapa.lejos.toLocaleString("es-CO")} entre ${RADIO_CERCA} y ${RADIO} km.`}
          {elegido && ` El ${p.nombre.replace(/^Material particulado /, "")} llegó a ${numero(elegido.pico.valor)} ${p.unidad}, ${decimales(elegido.pico.veces, 1)} veces lo habitual del mes, y hubo más incendios que en el ${porcentaje(elegido.pico.percentil!)} de los días del mismo mes.`}
        </Destacado>
        <MapaIncendios celdas={enMapa.celdas} contornos={contornos()} municipios={Object.fromEntries(municipiosMapa.map((x) => [x.municipio, x.n]))} estaciones={series.flatMap(({ estacion: e }) => (e.latitud !== null && e.longitud !== null ? [{ id: e.id, nombre: e.nombre, parametro: p.codigo, href: `/red-monitoreo?${direccionRed({ red: e.red, parametro: p.codigo, estacion: e.id })}`, lat: e.latitud, lon: e.longitud }] : []))} />
      </TarjetaTablero>

      <TarjetaMunicipios incendios={incendios} desde={periodo.desde > ARCHIVO.desde ? periodo.desde : ARCHIVO.desde} hasta={periodo.hasta < ARCHIVO.hasta ? periodo.hasta : ARCHIVO.hasta} />

      {delPeriodo.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Sin días de {p.nombre.replace(/^Material/, "material")} con dos estaciones o más en el periodo.</p>
      ) : (
        <>
          {prueba && (
            <TarjetaTablero
              icon={ChartColumn}
              titulo={`${p.nombre} según los incendios de la jurisdicción y su entorno`}
              descripcion={`${intervalo(comparados[0].fecha, comparados[comparados.length - 1].fecha)}, ${plural(prueba.dias, "día", "días")}`}
              detalle="Los días de cada mes calendario se ordenan de menos a más incendios y se dividen en cinco grupos iguales. Cada barra es la diferencia entre lo medido y lo habitual del mes."
            >
              <Destacado className="mb-4">
                Descontada la temporada, la relación es {FUERZA(prueba.rho.seca)} de enero a abril (ρ = {decimales(prueba.rho.seca)}) y {FUERZA(prueba.rho.resto)} de mayo a diciembre (ρ = {decimales(prueba.rho.resto)}). El {porcentaje(prueba.altos.conIncendios)} de los días altos tuvo muchos incendios en la jurisdicción o su entorno; en los demás días, el {porcentaje(prueba.demas.conIncendios)}.
              </Destacado>
              <BarrasDivergentes etiquetas="w-32 sm:w-44" datos={prueba.quintos.map((q, i) => ({ clave: QUINTOS[i], etiqueta: QUINTOS[i], valor: q.cambio, texto: signo(q.cambio, porcentaje(q.cambio)), nota: plural(q.dias, "día", "días") }))} />
            </TarjetaTablero>
          )}

          <TarjetaTablero
            icon={ListChecks}
            titulo="Periodos de material particulado alto e incendios de los cinco días previos"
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
                    {compatibles} de {plural(conArchivo.length, "caso", "casos")} con archivo de incendios {compatibles === 1 ? "es compatible" : "son compatibles"} con incendios en la jurisdicción o su entorno.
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

const ESCALA_MUNICIPIOS = [
  { desde: 1, color: "#fee3c8" },
  { desde: 20, color: "#fdba74" },
  { desde: 60, color: "#f97316" },
  { desde: 120, color: "#c2410c" },
];
const DETECCION: [string, string] = ["detección", "detecciones"];

/** Detecciones de cada año en los 13 municipios, dentro del archivo anual de la NASA. */
function TarjetaMunicipios({ incendios, desde, hasta }: { incendios: Incendios; desde: string; hasta: string }) {
  if (desde > hasta) return null;
  const primero = Number(desde.slice(0, 4));
  const entre = (a: string, b: string) => porMunicipio(incendios, a > desde ? a : desde, b < hasta ? b : hasta);
  const total = (xs: { n: number }[]) => xs.reduce((s, x) => s + x.n, 0);
  const anios = Array.from({ length: Number(hasta.slice(0, 4)) - primero + 1 }, (_, i) => {
    const n = primero + i;
    return { n, por: new Map(entre(`${n}-01-01`, `${n}-12-31`).map((x) => [x.municipio, x.n])) };
  });
  const filas = entre(desde, hasta);
  const suma = total(filas);
  // El reparto dentro del año solo se lee con años completos.
  const completos = desde.endsWith("-01-01") && hasta.endsWith("-12-31");
  const primerTrimestre = anios.reduce((s, { n }) => s + total(entre(`${n}-01-01`, `${n}-03-31`)), 0);
  const mayores = filas.slice(0, 3).filter((x) => x.n > 0);
  return (
    <TarjetaTablero
      icon={MapPinned}
      titulo="Incendios en los 13 municipios de la jurisdicción"
      descripcion={`Detecciones por año, ${intervalo(desde, hasta)}`}
      detalle="Un incendio que dura varios días o cubre un área grande suma varias detecciones, por lo que el número no equivale a incendios atendidos."
    >
      <Destacado className="mb-4">
        {suma === 0
          ? "El satélite no registró detecciones en la jurisdicción."
          : `${mayores.length === 1 ? `${mayores[0].municipio} reúne` : `${lista(mayores.map((x) => x.municipio))} reúnen`} el ${porcentaje(total(mayores) / suma)} de las detecciones de la jurisdicción${completos ? `, y el ${porcentaje(primerTrimestre / suma)} ocurrió de enero a marzo` : ""}.`}
      </Destacado>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <MapaMunicipios valores={Object.fromEntries(filas.map((f) => [f.municipio, f.n]))} unidad={DETECCION} escala={ESCALA_MUNICIPIOS} />
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600" aria-label="Detecciones">
            {[{ desde: 0, color: "#ffffff" }, ...ESCALA_MUNICIPIOS].map((e, i) => (
              <li key={e.desde} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm border border-stone-400 [print-color-adjust:exact]" style={{ backgroundColor: e.color }} aria-hidden />
                {i === 0 ? "Ninguna" : ESCALA_MUNICIPIOS[i] ? `${e.desde} a ${ESCALA_MUNICIPIOS[i].desde - 1}` : `${e.desde} o más`}
              </li>
            ))}
          </ul>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-xs text-stone-600">
              <tr>
                <th scope="col" className="py-1.5 pr-2 text-left font-medium">
                  Municipio
                </th>
                {anios.map(({ n }) => (
                  <th key={n} scope="col" className="px-1.5 py-1.5 text-right font-medium sm:px-2">
                    {n}
                  </th>
                ))}
                <th scope="col" colSpan={2} className="py-1.5 pl-2 text-left font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
              {filas.map((f) => (
                <tr key={f.municipio}>
                  <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                    {f.municipio}
                  </th>
                  {anios.map(({ n, por }) => (
                    <td key={n} className="px-1.5 text-right sm:px-2">
                      {por.get(f.municipio)}
                    </td>
                  ))}
                  <td className="w-10 pl-2 text-right font-medium">{f.n}</td>
                  <td className="hidden w-1/4 pl-2 sm:table-cell">
                    <span className="block h-3 rounded-r bg-orange-600 [print-color-adjust:exact]" style={{ width: `${(f.n / Math.max(filas[0].n, 1)) * 100}%` }} aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </TarjetaTablero>
  );
}

function TablaDias({ casos, elegido, consulta, unidad }: { casos: EpisodioHumo[]; elegido?: EpisodioHumo; consulta?: (dia: string) => string; unidad: string }) {
  return (
    <Extenso total={plural(casos.length, "caso", "casos")}>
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
    </Extenso>
  );
}
