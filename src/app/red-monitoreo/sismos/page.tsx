import type { Metadata } from "next";
import Link from "next/link";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { ORIGEN, TABLAS_OBSERVATORIO } from "@/lib/red-monitoreo-origen";
import {
  enlaceUsgs, epicentroDe, estacionesDe, fechaHora, NIVELES, nivelDe, distinguible, PERIODOS, rangoSismos, sismosDe, sismosPorMes,
  type EnvioSismos, type EstacionVista, type Periodo, type SismoVista,
} from "@/lib/red-monitoreo-sismos";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { FiltroMunicipio } from "@/components/red-monitoreo/FiltroMunicipio";
import { MapaSismos, type PuntoSismico } from "@/components/red-monitoreo/MapaSismos";
import { FechasSismos } from "@/components/red-monitoreo/FechasSismos";
import { NivelSismo, TablaSismos } from "@/components/red-monitoreo/TablaSismos";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { CuerpoOrigen, TablasBase } from "@/components/red-monitoreo/OrigenDatos";
import { Plegado } from "@/components/red-monitoreo/Plegado";

export const metadata: Metadata = { title: "Sismos — Red de monitoreo — CDMB" };

const RUTA = "/red-monitoreo/sismos";
const decimal = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const entero = (n: number) => Math.round(n).toLocaleString("es-CO");

const Nivel = ({ pga, ruido }: { pga: number; ruido: number }) => <NivelSismo nivel={distinguible({ estacion: "", pga, ruido }) ? nivelDe(pga) : null} />;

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
          nota="El nivel de movimiento se estima con la aceleración medida donde está cada estación; el tipo de suelo y de construcción de cada lugar modifican el efecto percibido. Los sismos que el catálogo del USGS no publica, por lo general los de menor magnitud, no se incluyen. El epicentro se ubica con un margen de algunos kilómetros: en los sismos junto al límite, quedar dentro o fuera de la jurisdicción puede cambiar. El nombre del lugar es la población más cercana que indica el USGS, aunque el epicentro esté en otro municipio."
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
  const titulo = { titulo: "Sismos", muestra: "Sismos registrados por las estaciones de la jurisdicción y movimiento del suelo medido en cada una." };
  if (!envio)
    return (
      <div className="space-y-4">
        <TituloVista {...titulo} />
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">Aún no se han recibido los registros del observatorio.</p>
        <Sustento />
      </div>
    );
  return <Contenido envio={envio} q={q} titulo={titulo} descarga={acceso.descarga} />;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
const dia = (d: string) => `${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;
const finDeMes = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).toISOString().slice(0, 10);

function Contenido({ envio, q, titulo, descarga }: { envio: EnvioSismos; q: Busqueda; titulo: { titulo: string; muestra: string }; descarga: boolean }) {
  const rango = rangoSismos(q, envio);
  const soloDentro = q.zona === "dentro";
  const todasEstaciones = estacionesDe(envio);
  const municipios = [...new Set(todasEstaciones.map((e) => e.municipio))].sort((a, b) => a.localeCompare(b, "es"));
  const municipio = municipios.find((m) => m === q.municipio) ?? null;
  const estaciones = todasEstaciones.filter((e) => !municipio || e.municipio === municipio);
  const sismos = sismosDe(envio, todasEstaciones, { municipio, soloDentro, inicio: rango.inicio, fin: rango.fin });
  const elegido = sismos.find((s) => s.id === q.sismo) ?? sismos[0] ?? null;
  const mayor = sismos.reduce<SismoVista | null>((m, s) => (s.maxima && (!m?.maxima || s.maxima.pga > m.maxima.pga) ? s : m), null);
  const conSenal = estaciones.filter((e) => e.transmite).length;
  const dentro = sismos.filter((s) => s.epicentro).length;
  const ultimo = sismos[0];
  const aqui = ultimo?.maxima ? `Movimiento del suelo en la jurisdicción: ${nivelDe(ultimo.maxima.pga).nombre.toLowerCase()}.` : "Sin registro en dos estaciones.";
  // Los filtros que se conservan al cambiar otro.
  const fechas = rango.clave ? { periodo: rango.clave === "365" ? null : rango.clave } : { desde: rango.desde, hasta: rango.hasta };
  const filtros = { municipio, zona: soloDentro ? "dentro" : null };
  const ir = (cambios: Record<string, string | null | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...fechas, ...filtros, ...cambios }).flatMap(([k, v]) => (v ? [[k, v]] : [])));
    return p.size ? `${RUTA}?${p}` : RUTA;
  };
  const lugar = municipio ?? "la jurisdicción";
  const cuando = rango.clave ? PERIODOS[rango.clave] : `Del ${dia(rango.desde)} al ${dia(rango.hasta)}`;
  const meses = sismosPorMes(sismos, rango);
  const masEnUnMes = Math.max(1, ...meses.map((m) => m.total));
  const csv = descarga && sismos.length ? `/api/red-monitoreo/sismos?${new URLSearchParams(Object.entries({ ...fechas, ...filtros }).flatMap(([k, v]) => (v ? [[k, v]] : [])))}` : undefined;

  return (
    <div className="space-y-4">
      <TituloVista {...titulo} acciones={<BotonesDescarga csv={csv} />} />
      <div className="flex flex-wrap items-center gap-2">
        <FiltroMunicipio municipios={municipios} elegido={municipio} enlace={(m) => ir({ municipio: m })} />
        <nav aria-label="Lugar del epicentro" className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 bg-white p-1 print:hidden">
          {[
            { zona: null, nombre: "Todos los registrados" },
            { zona: "dentro", nombre: `Con epicentro en ${lugar}` },
          ].map((o) => (
            <Link key={o.nombre} prefetch={false} href={ir({ zona: o.zona })} aria-current={(o.zona === "dentro") === soloDentro ? "true" : undefined} className={`rounded px-2 py-1.5 text-[13px] font-medium ${(o.zona === "dentro") === soloDentro ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
              {o.nombre}
            </Link>
          ))}
        </nav>
      </div>
      <FechasSismos ruta={RUTA} filtros={filtros} desde={rango.desde} hasta={rango.hasta} clave={rango.clave} limites={rango.limites} rapidos={Object.entries(PERIODOS) as [Periodo, string][]} />
      <p className="text-xs text-stone-600">{cuando}, con datos hasta el {fechaHora(envio.generado)}, hora de Colombia. Municipios con estación: {municipios.join(", ")}.</p>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra rotulo={soloDentro ? `Sismos con epicentro en ${lugar}` : "Sismos registrados"} valor={entero(sismos.length)} detalle={soloDentro ? "En el periodo elegido" : `Registrados por las estaciones de ${lugar} o con epicentro allí. Con epicentro ${municipio ? `en ${municipio}` : "dentro de la jurisdicción"}: ${entero(dentro)}.`} />
        <Cifra rotulo="Mayor movimiento del suelo" valor={mayor?.maxima ? nivelDe(mayor.maxima.pga).nombre : "Ninguno"} detalle={mayor?.maxima ? `Magnitud ${decimal(mayor.magnitud)}, ${fechaHora(mayor.fecha)}` : "Ningún sismo se distinguió del ruido"} />
        <Cifra rotulo="Último sismo" valor={ultimo ? `Magnitud ${decimal(ultimo.magnitud)}` : "Ninguno"} detalle={ultimo ? `${fechaHora(ultimo.fecha)}, ${epicentroDe(ultimo)}. ${aqui}` : "En el periodo elegido"} />
        <Cifra rotulo="Estaciones con señal" valor={`${conSenal} de ${estaciones.length}`} detalle={`En el último envío, ${fechaHora(envio.generado)}`} />
      </div>

      {mayor?.maxima && (
        <Interpretacion
          lectura={{
            resultado: `Mayor movimiento del suelo en ${lugar}: sismo del **${fechaHora(mayor.fecha)}**, de magnitud **${decimal(mayor.magnitud)}**, con ${epicentroDe(mayor)}. La estación ${mayor.maxima.donde.nombre} (${mayor.maxima.donde.municipio}) registró un movimiento **${nivelDe(mayor.maxima.pga).nombre.toLowerCase()}**, que corresponde al siguiente efecto: ${nivelDe(mayor.maxima.pga).efecto.toLowerCase()}`,
            significado: "Por lo anterior, esa es la mayor intensidad de movimiento registrada por las estaciones en el periodo; la medición no constituye un reporte de daños.",
            seguimiento:
              NIVELES.indexOf(nivelDe(mayor.maxima.pga)) >= 3
                ? "En consecuencia, se recomienda verificar en campo y consultar los reportes del Servicio Geológico Colombiano."
                : "En consecuencia, no se requiere una medida; se recomienda mantener la operación de las estaciones.",
          }}
        />
      )}

      {sismos.length > 0 && (
        <TarjetaTablero titulo="Últimos sismos" contador={sismos.length} sinRelleno detalle="Fecha, magnitud, lugar y profundidad: USGS. Movimiento del suelo: registros de las estaciones de la jurisdicción. El título de cada columna ordena la lista; al tocar la fecha se muestra la medición de cada estación.">
          <div data-guia="sismos">
            <TablaSismos
              elegido={elegido?.id ?? null}
              filas={sismos.map((s) => ({
                id: s.id,
                fecha: s.fecha,
                fechaTexto: fechaHora(s.fecha),
                magnitud: s.magnitud,
                lugar: s.donde,
                municipio: s.epicentro,
                profundidad: s.profundidad,
                pga: s.maxima?.pga ?? null,
                nivel: s.maxima ? nivelDe(s.maxima.pga) : null,
                estacion: s.maxima?.donde.nombre ?? null,
                enlace: ir({ sismo: s.id }),
                usgs: enlaceUsgs(s.id),
              }))}
            />
          </div>
        </TarjetaTablero>
      )}

      {sismos.length > 0 && (
        <p className="text-sm print:hidden"><Link prefetch={false} href={`/red-monitoreo/analisis-sismos${ir({}).slice(RUTA.length)}`} className="font-medium text-cdmb-700 hover:underline">Ver el análisis de profundidad, magnitud y movimiento del suelo por estación</Link></p>
      )}

      {elegido ? <Detalle sismo={elegido} estaciones={estaciones} /> : <p className="rounded-md border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-600">Sin sismos {soloDentro ? "con epicentro" : "registrados"} en {lugar} en el periodo elegido.</p>}

      {meses.length > 2 && sismos.length > 0 && (
        <TarjetaTablero titulo="Sismos por mes" detalle="Número de sismos en cada mes del periodo. Al tocar un mes, la lista muestra solo los de ese mes.">
          <ol data-guia="meses" className="flex items-end gap-px sm:gap-1">
            {meses.map((m, i) => (
              <li key={m.mes} className="min-w-0 flex-1">
                <Link prefetch={false} scroll={false} href={ir({ periodo: null, desde: `${m.mes}-01`, hasta: finDeMes(m.mes) })} title={`${nombreMes(m.mes)}: ${m.total}`} aria-label={`${nombreMes(m.mes)}: ${m.total} sismos`} className="group flex flex-col items-center justify-end gap-1">
                  <span className={`text-[11px] tabular-nums text-stone-700 ${meses.length > 13 ? "hidden md:inline" : ""}`}>{m.total}</span>
                  <span className="flex h-20 w-full items-end"><span className="block w-full rounded-t-sm bg-cdmb-300 group-hover:bg-cdmb-500" style={{ height: m.total ? `${Math.max(4, (m.total / masEnUnMes) * 100)}%` : 0 }} /></span>
                  <span className="h-7 whitespace-nowrap text-center text-[10px] leading-tight text-stone-600">
                    {meses.length <= 13 ? <><span className="sm:hidden">{MESES[Number(m.mes.slice(5)) - 1]![0]}</span><span className="hidden sm:inline">{MESES[Number(m.mes.slice(5)) - 1]}</span></> : null}
                    {(i === 0 && m.mes.slice(5) < "10") || m.mes.endsWith("-01") ? <span className="block">{m.mes.slice(0, 4)}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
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

      <TarjetaTablero titulo="Escala de movimiento del suelo" detalle="De menor a mayor. La magnitud expresa el tamaño del sismo y es única; el movimiento del suelo se mide en cada sitio y cambia con la distancia al epicentro y el tipo de suelo.">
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
  // Si el sismo no quedó registrado en dos estaciones, las barras se comparan con la mayor que lo distinguió.
  const mayorMedido = Math.max(0, ...sismo.medidas.filter(distinguible).map((m) => m.pga));
  const mayor = mayorMedido || 1;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <TarjetaTablero titulo="Localización del sismo" detalle={`Magnitud ${decimal(sismo.magnitud)}, ${sismo.donde}, a ${entero(sismo.profundidad)} km de profundidad. ${fechaHora(sismo.fecha)}. Fuente: USGS.`}>
        <MapaSismos key={sismo.id} puntos={puntos} />
        <p className="mt-2 text-xs text-stone-600">El círculo rojo doble es el epicentro (USGS). Los demás son las estaciones, con el color del movimiento medido.</p>
      </TarjetaTablero>
      <TarjetaTablero titulo="Movimiento del suelo por estación" detalle="Aceleración máxima que registró cada estación de la jurisdicción con este sismo. Fuente: señal de sus acelerógrafos.">
        <dl className="mb-3 grid grid-cols-2 gap-2">
          {[
            ["Magnitud", decimal(sismo.magnitud), "Tamaño del sismo. Es la misma en todos los lugares."],
            ["Profundidad", `${entero(sismo.profundidad)} km`, "Distancia entre la superficie y el punto donde se originó el sismo."],
          ].map(([rotulo, valor, que]) => (
            <div key={rotulo} className="rounded-md border border-stone-200 px-3 py-2">
              <dt className="text-xs font-medium text-stone-600">{rotulo}</dt>
              <dd className="text-xl font-semibold leading-tight tabular-nums text-stone-900">{valor}</dd>
              <dd className="text-xs leading-snug text-stone-600">{que}</dd>
            </div>
          ))}
        </dl>
        {sismo.medidas.length ? (
          <>
            <ul data-guia="medidas" className="space-y-2">
              {sismo.medidas.map((m) => (
                <li key={m.estacion}>
                  <p className="flex flex-wrap items-center justify-between gap-x-2">
                    <span className="text-sm text-stone-900">{m.donde.nombre} <span className="text-xs text-stone-500">{m.donde.municipio}</span></span>
                    <Nivel pga={m.pga} ruido={m.ruido} />
                  </p>
                  {distinguible(m) && (
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden><span className="block h-full rounded-full bg-stone-600" style={{ width: `${Math.max(2, (m.pga / mayor) * 100)}%` }} /></span>
                  )}
                </li>
              ))}
            </ul>
            {sismo.medidas.some(distinguible) && <p className="mt-3 text-xs leading-relaxed text-stone-600">La longitud de la barra es proporcional a la aceleración medida en cada estación. Efecto en la de mayor movimiento: {nivelDe(mayorMedido).efecto.toLowerCase()}</p>}
          </>
        ) : (
          <p className="text-sm text-stone-600">Las estaciones no tienen registro de este sismo.</p>
        )}
      </TarjetaTablero>
    </div>
  );
}
