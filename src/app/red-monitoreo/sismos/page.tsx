import type { Metadata } from "next";
import Link from "next/link";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { ORIGEN } from "@/lib/red-monitoreo-origen";
import {
  aceleracion, enlaceUsgs, estacionesDe, fechaHora, inicioDe, NIVELES, nivelDe, distinguible, PERIODOS, periodoDe, porciento, sismosDe,
  type EnvioSismos, type EstacionVista, type Periodo, type SismoVista,
} from "@/lib/red-monitoreo-sismos";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { Destacado, Texto } from "@/components/red-monitoreo/Destacado";
import { FiltroMunicipio } from "@/components/red-monitoreo/FiltroMunicipio";
import { MapaSismos, type PuntoSismico } from "@/components/red-monitoreo/MapaSismos";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { CuerpoOrigen, TablasBase } from "@/components/red-monitoreo/OrigenDatos";
import { Plegado } from "@/components/red-monitoreo/Plegado";

export const metadata: Metadata = { title: "Sismos — Red de monitoreo — CDMB" };

const RUTA = "/red-monitoreo/sismos";
const EN_LISTA = 8;
const decimal = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const entero = (n: number) => Math.round(n).toLocaleString("es-CO");

const TABLAS_OBSERVATORIO = [
  { tabla: "Station", campo: "code, latitude, longitude, description, end", que: "Código, ubicación y vigencia de cada estación" },
  { tabla: "Network", campo: "code", que: "Red a la que pertenece: OS, del observatorio, o CM, la nacional" },
  { tabla: "SensorLocation y Stream", campo: "code, gain, gainUnit, start, end", que: "Sensibilidad de cada canal en cada época, para pasar la señal a aceleración" },
  { tabla: "Archivo de señales (miniSEED)", campo: "canales HNE y HNN", que: "Registro continuo del movimiento del suelo en cada estación" },
];

const Nivel = ({ pga, ruido }: { pga: number; ruido: number }) => {
  if (!distinguible({ estacion: "", pga, ruido })) return <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs text-stone-600 ring-1 ring-stone-300">No se distingue del ruido</span>;
  const n = nivelDe(pga);
  return <span className="whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold" style={{ background: n.color, color: n.tinta }}>{n.nombre}</span>;
};

const Cifra = ({ rotulo, valor, detalle }: { rotulo: string; valor: string; detalle: string }) => (
  <div className="rounded-md border border-stone-200 border-t-[3px] border-t-cdmb-400 bg-white px-4 py-3">
    <p className="text-xs font-medium text-stone-600">{rotulo}</p>
    <p className="text-2xl font-semibold leading-tight text-stone-900">{valor}</p>
    <p className="text-xs leading-relaxed text-stone-600">{detalle}</p>
  </div>
);

async function Sustento() {
  const { verTablas } = await accesoRedMonitoreo();
  return (
    <Plegado opcional id="sustento" titulo={`Sustento técnico: ${verTablas ? "tablas, campos y fórmulas" : "datos y fórmulas"}`}>
      <div className="space-y-6">
        {verTablas && <TablasBase titulo="Tablas y campos de la base del observatorio" tablas={TABLAS_OBSERVATORIO} />}
        <CuerpoOrigen
          partes={[["Sismos", ORIGEN.sismos()], ["Movimiento del suelo", ORIGEN.sismosMovimiento()], ["Estado de las estaciones", ORIGEN.sismosEstaciones()]]}
          nota="El nivel de movimiento se estima con la aceleración medida donde está cada estación; el suelo y la construcción de cada lugar cambian lo que se siente. Los sismos que el catálogo del USGS no publica, casi siempre los pequeños, no aparecen."
        />
        <section>
          <h3 className="text-sm font-semibold text-stone-900">Escala de movimiento del suelo</h3>
          <ul className="mt-2 grid gap-1 text-xs text-stone-700 sm:grid-cols-2">
            {NIVELES.map((n, i) => (
              <li key={n.nombre}><strong className="font-semibold">{n.nombre}:</strong> {n.hasta === Infinity ? `desde ${NIVELES[i - 1]!.hasta.toLocaleString("es-CO")} %` : `hasta ${n.hasta.toLocaleString("es-CO")} %`} de la gravedad.</li>
            ))}
          </ul>
        </section>
      </div>
    </Plegado>
  );
}

export default async function SismosPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const acceso = await accesoRedMonitoreo();
  if (!acceso.puede) return null;
  const [envio, q] = await Promise.all([leerSismos(), searchParams]);
  const titulo = { titulo: "Sismos", muestra: "Los sismos que registraron las estaciones de la jurisdicción y cuánto se movió el suelo en cada una." };
  if (!envio)
    return (
      <div className="space-y-4">
        <TituloVista {...titulo} />
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Todavía no se han recibido los registros del observatorio.</p>
        <Sustento />
      </div>
    );
  return <Contenido envio={envio} q={q} titulo={titulo} descarga={acceso.descarga} />;
}

function Contenido({ envio, q, titulo, descarga }: { envio: EnvioSismos; q: Busqueda; titulo: { titulo: string; muestra: string }; descarga: boolean }) {
  const periodo = periodoDe(q.periodo);
  const todasEstaciones = estacionesDe(envio);
  const municipios = [...new Set(todasEstaciones.map((e) => e.municipio))].sort((a, b) => a.localeCompare(b, "es"));
  const municipio = municipios.find((m) => m === q.municipio) ?? null;
  const estaciones = todasEstaciones.filter((e) => !municipio || e.municipio === municipio);
  const sismos = sismosDe(envio, todasEstaciones, { municipio, desde: inicioDe(periodo, envio) });
  const elegido = sismos.find((s) => s.id === q.sismo) ?? sismos[0] ?? null;
  const mayor = sismos.reduce<SismoVista | null>((m, s) => (s.maxima && (!m?.maxima || s.maxima.pga > m.maxima.pga) ? s : m), null);
  const conSenal = estaciones.filter((e) => e.transmite).length;
  const enlace = (cambios: { periodo?: Periodo; municipio?: string | null; sismo?: string; ver?: string }) => {
    const v = { periodo, municipio, ...cambios };
    const p = new URLSearchParams(Object.entries({ periodo: v.periodo === "365" ? "" : v.periodo, municipio: v.municipio ?? "", sismo: v.sismo ?? "", ver: v.ver ?? "" }).filter(([, x]) => x));
    return p.size ? `${RUTA}?${p}` : RUTA;
  };
  const lugar = municipio ?? "la jurisdicción";
  const lista = q.ver === "todos" ? sismos : sismos.slice(0, EN_LISTA);
  const csv = descarga && sismos.length ? `/api/red-monitoreo/sismos?${new URLSearchParams({ periodo, ...(municipio && { municipio }) })}` : undefined;

  return (
    <div className="space-y-4">
      <TituloVista {...titulo} acciones={<BotonesDescarga csv={csv} />} />
      <div className="flex flex-wrap items-center gap-2">
        <FiltroMunicipio municipios={municipios} elegido={municipio} enlace={(m) => enlace({ municipio: m })} />
        <nav aria-label="Periodo de los sismos" className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 bg-white p-1 print:hidden">
          {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
            <Link key={p} prefetch={false} href={enlace({ periodo: p })} aria-current={p === periodo ? "true" : undefined} className={`rounded px-2 py-1.5 text-[13px] font-medium ${p === periodo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
              {PERIODOS[p]}
            </Link>
          ))}
        </nav>
      </div>
      <p className="text-xs text-stone-600">{PERIODOS[periodo]}, con datos hasta el {fechaHora(envio.generado)}, hora de Colombia. Municipios con estación: {municipios.join(", ")}.</p>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra rotulo="Sismos de la jurisdicción" valor={entero(sismos.length)} detalle={`Registrados en ${lugar}`} />
        <Cifra rotulo="El que más movió el suelo" valor={mayor?.maxima ? nivelDe(mayor.maxima.pga).nombre : "Ninguno"} detalle={mayor?.maxima ? `Magnitud ${decimal(mayor.magnitud)}, ${fechaHora(mayor.fecha)}` : "Ningún sismo se distinguió del ruido"} />
        <Cifra rotulo="Último sismo" valor={sismos[0] ? `Magnitud ${decimal(sismos[0].magnitud)}` : "Ninguno"} detalle={sismos[0] ? `${fechaHora(sismos[0].fecha)}, ${sismos[0].donde}` : "En el periodo elegido"} />
        <Cifra rotulo="Estaciones con señal" valor={`${conSenal} de ${estaciones.length}`} detalle={`En el último envío, ${fechaHora(envio.generado)}`} />
      </div>

      {mayor?.maxima && (
        <Destacado grande rotulo="Conclusión">
          <Texto>{`El sismo que más movió el suelo en ${lugar} fue el del **${fechaHora(mayor.fecha)}**, de magnitud **${decimal(mayor.magnitud)}**, ${mayor.donde}. En la estación ${mayor.maxima.donde.nombre} (${mayor.maxima.donde.municipio}) el movimiento fue **${nivelDe(mayor.maxima.pga).nombre.toLowerCase()}**: ${nivelDe(mayor.maxima.pga).efecto.toLowerCase()}`}</Texto>
        </Destacado>
      )}

      {elegido ? <Detalle sismo={elegido} estaciones={estaciones} /> : <p className="rounded-md border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-600">Sin sismos registrados en {lugar} en el periodo elegido.</p>}

      {sismos.length > 0 && (
        <TarjetaTablero titulo="Sismos registrados" contador={sismos.length} sinRelleno detalle="Fecha, magnitud, lugar y profundidad: USGS. Movimiento del suelo: registros de las estaciones de la jurisdicción. Al tocar la fecha se ve lo que midió cada una.">
          <div data-guia="sismos" className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr>{["Fecha y hora", "Magnitud", "Dónde fue", "Profundidad", "Movimiento máximo", "Fuente"].map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {lista.map((s) => (
                  <tr key={s.id} className={s.id === elegido?.id ? "bg-cdmb-50" : undefined}>
                    <th scope="row" className="px-3 py-1.5 text-left font-medium">
                      <Link prefetch={false} scroll={false} href={enlace({ sismo: s.id, ver: q.ver === "todos" ? "todos" : "" })} className="text-cdmb-700 hover:underline" aria-current={s.id === elegido?.id ? "true" : undefined}>{fechaHora(s.fecha)}</Link>
                    </th>
                    <td className="px-3 py-1.5 tabular-nums">{decimal(s.magnitud)}</td>
                    <td className="px-3 py-1.5">{s.donde}{s.epicentro && <span className="text-xs text-stone-600"> (epicentro en {s.epicentro})</span>}</td>
                    <td className="px-3 py-1.5 tabular-nums">{entero(s.profundidad)} km</td>
                    <td className="px-3 py-1.5">{s.maxima ? <><Nivel pga={s.maxima.pga} ruido={s.maxima.ruido} /> <span className="text-xs text-stone-600">{s.maxima.donde.nombre}</span></> : <span className="text-xs text-stone-600">Sin registro en dos estaciones</span>}</td>
                    <td className="px-3 py-1.5"><a href={enlaceUsgs(s.id)} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">USGS</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sismos.length > EN_LISTA && (
            <p className="border-t border-stone-100 px-3 py-2 text-xs print:hidden">
              <Link prefetch={false} scroll={false} href={enlace({ sismo: elegido?.id, ver: q.ver === "todos" ? "" : "todos" })} className="font-medium text-cdmb-700 hover:underline">{q.ver === "todos" ? `Ver solo los ${EN_LISTA} más recientes` : `Ver los ${entero(sismos.length)} sismos`}</Link>
            </p>
          )}
        </TarjetaTablero>
      )}

      <TarjetaTablero titulo="Estaciones sísmicas de la jurisdicción" sinRelleno detalle="Fuente: inventario y registros del observatorio. Con señal: envió datos durante la última hora antes del envío.">
        <div data-guia="estaciones" className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
              <tr>{["Estación", "Municipio", "Red", "Estado"].map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {estaciones.map((e) => (
                <tr key={e.codigo}>
                  <th scope="row" className="px-3 py-1.5 text-left font-medium text-stone-900">{e.nombre} <span className="text-xs font-normal text-stone-500">{e.codigo}</span></th>
                  <td className="px-3 py-1.5">{e.municipio}</td>
                  <td className="px-3 py-1.5">{e.propietario}</td>
                  <td className="px-3 py-1.5">{e.transmite ? <span className="font-medium text-cdmb-800">Con señal</span> : <span className="font-medium text-red-800">{e.ultimo ? `Sin señal desde el ${fechaHora(e.ultimo)}` : "Sin registros"}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TarjetaTablero>

      <TarjetaTablero titulo="Cómo se lee el movimiento del suelo" detalle="De menor a mayor. La magnitud dice el tamaño del sismo; el movimiento dice cuánto se sacudió el suelo en un sitio.">
        <ul data-guia="escala" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {NIVELES.map((n) => (
            <li key={n.nombre} className="overflow-hidden rounded-md border border-stone-200">
              <p className="px-3 py-1 text-sm font-semibold" style={{ background: n.color, color: n.tinta }}>{n.nombre}</p>
              <p className="px-3 py-1.5 text-xs leading-relaxed text-stone-700">{n.efecto}</p>
            </li>
          ))}
        </ul>
      </TarjetaTablero>

      <Sustento />
    </div>
  );
}

function Detalle({ sismo, estaciones }: { sismo: SismoVista; estaciones: EstacionVista[] }) {
  const medida = new Map(sismo.medidas.map((m) => [m.estacion, m]));
  const puntos: PuntoSismico[] = [
    ...estaciones.map((e) => {
      const m = medida.get(e.codigo);
      const se = m && distinguible(m);
      return { lat: e.latitud, lon: e.longitud, color: se ? nivelDe(m.pga).color : "#e7e5e4", rotulo: `${e.nombre}: ${m ? (se ? nivelDe(m.pga).nombre : "no se distingue del ruido") : "sin registro"}` };
    }),
    { lat: sismo.latitud, lon: sismo.longitud, color: "#a4262c", epicentro: true, rotulo: `Epicentro: magnitud ${decimal(sismo.magnitud)}, ${sismo.donde}` },
  ];
  const mayor = sismo.maxima?.pga ?? 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <TarjetaTablero titulo="Dónde fue" detalle={`Magnitud ${decimal(sismo.magnitud)}, ${sismo.donde}, a ${entero(sismo.profundidad)} km de profundidad. ${fechaHora(sismo.fecha)}. Fuente: USGS.`}>
        <MapaSismos key={sismo.id} puntos={puntos} />
        <p className="mt-2 text-xs text-stone-600">El círculo rojo doble es el epicentro (USGS). Los demás son las estaciones, con el color de lo que midieron.</p>
      </TarjetaTablero>
      <TarjetaTablero titulo="Cuánto se movió el suelo" detalle="Lo que midió cada estación de la jurisdicción con este sismo. Fuente: señal de sus acelerógrafos.">
        {sismo.medidas.length ? (
          <ul data-guia="medidas" className="space-y-2">
            {sismo.medidas.map((m) => (
              <li key={m.estacion}>
                <p className="flex flex-wrap items-center justify-between gap-x-2">
                  <span className="text-sm text-stone-900">{m.donde.nombre} <span className="text-xs text-stone-500">{m.donde.municipio}</span></span>
                  <Nivel pga={m.pga} ruido={m.ruido} />
                </p>
                {distinguible(m) && (
                  <div className="flex items-center gap-2">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100"><span className="block h-full rounded-full bg-stone-600" style={{ width: `${Math.max(2, (m.pga / mayor) * 100)}%` }} /></span>
                    <span className="w-44 text-right text-xs tabular-nums text-stone-600">{aceleracion(m.pga)} · {porciento(m.pga)} % de g</span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-600">Las estaciones no tienen registro de este sismo.</p>
        )}
      </TarjetaTablero>
    </div>
  );
}
