import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Factory, FunctionSquare, Gauge, Repeat, Waves } from "lucide-react";
import { db } from "@/lib/db";
import { parametroDe } from "@/lib/red-monitoreo";
import { cargaAdmisible, corrientesConCarga, DIAS_CAMPANA, mayorExceso, MIN_CAMPANAS, PARAMETROS_CARGA, recorridoCargas, repeticiones, muestrasCarga } from "@/lib/red-monitoreo-cargas";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { permisosAmbientales } from "@/lib/red-monitoreo-cruce-datos";
import { interpretarCarga, interpretarCorriente } from "@/lib/red-monitoreo-interpretacion";
import { leerPeriodoPanorama, periodosPanorama } from "@/lib/red-monitoreo-panorama";
import { MUNICIPIOS_JURISDICCION_CDMB } from "@/lib/municipios";
import { accesoRedMonitoreo, catalogoRed, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { codigoPunto } from "@/lib/red-monitoreo-rios";
import { puntoDeEjemplo, sustentoCargas } from "@/lib/red-monitoreo-sustento";
import { TarjetaTablero } from "@/components/tablero";
import { CrucePermisos } from "@/components/red-monitoreo/CrucePermisos";
import { EncabezadoCumplimiento } from "@/components/red-monitoreo/Cumplimiento";
import { CABE, CargaAdmisible, PASA } from "@/components/red-monitoreo/CargaAdmisible";
import { FiltroMunicipio } from "@/components/red-monitoreo/FiltroMunicipio";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { HOJA } from "@/components/red-monitoreo/Marco";
import { PeriodoPanorama } from "@/components/red-monitoreo/PeriodoPanorama";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { RioCarga } from "@/components/red-monitoreo/RioCarga";
import { Sustento } from "@/components/red-monitoreo/Sustento";

export const metadata: Metadata = { title: "Carga contaminante — Red de monitoreo — CDMB" };

const kg = (n: number) => `${kilos(n)} kg/día`;
const CORTO: Record<string, string> = { DBO5: "DBO5", SOLIDOSSUSPENDIDOS: "Sólidos suspendidos", NITROGENOTOTAL: "Nitrógeno total", FOSFOROTOTAL: "Fósforo total" };
const Opcion = ({ href, activa, children }: { href: string; activa: boolean; children: string }) => (
  <Link prefetch={false} href={href} aria-current={activa ? "true" : undefined} className={`rounded px-3 py-1.5 text-sm font-medium ${activa ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
    {children}
  </Link>
);

export default async function CargasPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const { puede, descarga, conSesion } = await accesoRedMonitoreo();
  if (!puede) return null;
  const sp = await searchParams;
  const parametro = PARAMETROS_CARGA.find((p) => p === sp.parametro) ?? "DBO5";
  const p = parametroDe("MDC", parametro)!;
  const { estaciones } = await catalogoRed();
  const agua = new Map(estaciones.filter((e) => e.red === "MDC").map((e) => [e.id, { ...e, codigo: codigoPunto(e.codigo) }]));
  const periodos = await periodosPanorama();
  const periodo = leerPeriodoPanorama(sp, periodos?.limites);
  const datos = await db.monitoreoDato.findMany({
    where: { estacionId: { in: [...agua.keys()] }, parametro: { in: ["CAUDAL", parametro] }, ...(periodo && { fecha: { gte: new Date(periodo.desde), lte: new Date(periodo.hasta) } }) },
    select: { estacionId: true, parametro: true, fecha: true, valor: true, menorQue: true },
  });
  const muestras = muestrasCarga(datos.map((d) => ({ ...d, codigo: agua.get(d.estacionId)!.codigo, fecha: d.fecha.toISOString().slice(0, 10) })), parametro);
  const municipio = MUNICIPIOS_JURISDICCION_CDMB.find((n) => n === sp.municipio) ?? null;
  const enMunicipio = new Set([...agua.values()].filter((e) => municipioEstacion(e) === municipio).map((e) => e.codigo));
  const todas = corrientesConCarga(new Set(muestras.map((m) => m.codigo))).map((c) => ({ ...c, orden: c.puntos, ...recorridoCargas(c.puntos, muestras) }));
  const corrientes = municipio ? todas.filter((c) => c.orden.some((x) => enMunicipio.has(x))) : todas;
  const elegida = corrientes.find((c) => c.clave === sp.rio) ?? corrientes[0];
  const enlace = (q: Record<string, string | null>) => `/red-monitoreo/cargas?${direccionRed({ municipio, rio: elegida?.clave, parametro, ...periodo, ...q })}`;
  const filtro = <FiltroMunicipio municipios={[...MUNICIPIOS_JURISDICCION_CDMB]} elegido={municipio} enlace={(m) => `/red-monitoreo/cargas?${direccionRed({ municipio: m, parametro, ...periodo })}`} />;
  const fechasElegidas = periodos && <PeriodoPanorama ruta="/red-monitoreo/cargas" filtros={{ municipio, rio: elegida?.clave ?? null, parametro }} periodo={periodo} {...periodos} />;
  if (!elegida)
    return (
      <div className={HOJA}>
        <EncabezadoCumplimiento vista="cargas" episodios={descarga} />
        {fechasElegidas}
        {todas.length > 0 && filtro}
        <p className="rounded-md border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">
          {todas.length ? `Ninguna corriente con caudal en dos puntos o más pasa por los puntos de monitoreo de ${municipio}${periodo ? " en estas fechas" : ""}.` : periodo ? `Ninguna corriente tiene caudal en dos puntos o más, ${intervalo(periodo.desde, periodo.hasta)}. Elija otro periodo.` : "Ninguna muestra cargada trae caudal. Sin caudal no se puede calcular la carga."}
        </p>
      </div>
    );

  const { puntos, tramos, mayor } = elegida;
  const nombre = (codigo: string) => {
    const n = [...agua.values()].find((e) => e.codigo === codigo)?.nombre ?? "";
    const propio = n.replace(codigo, "").trim();
    return propio && !elegida.nombre.toLowerCase().includes(propio.toLowerCase()) ? ` (${propio})` : "";
  };
  const municipioDePunto = (codigo: string) => {
    const e = [...agua.values()].find((x) => x.codigo === codigo);
    const m = e && municipioEstacion(e);
    return m ? `, ${m}` : "";
  };
  const fechas = puntos.map((x) => x.fecha).sort();
  const entregas = corrientes.map((c) => ({ clave: c.clave, nombre: c.nombre, ...c.puntos.at(-1)! })).sort((a, b) => b.carga - a.carga);
  const evaluados = repeticiones(elegida.orden, muestras);
  const repetidos = evaluados.filter((r) => r.veces > 0);
  const admisibles = cargaAdmisible(puntos, parametro);
  const peor = mayorExceso(admisibles);
  const conObjetivo = corrientes.map((c) => cargaAdmisible(c.puntos, parametro)).filter((xs) => xs.length);
  const pasadas = conObjetivo.filter((xs) => mayorExceso(xs)).length;
  const comparables = tramos.filter((t) => t.cambio !== null).length;
  const permisos = parametro === "DBO5" || parametro === "SOLIDOSSUSPENDIDOS" ? await permisosAmbientales() : null;
  const lectura = interpretarCorriente({ nombre: elegida.nombre, parametro: CORTO[parametro], puntos, mayor, comparables, admisibles, peor, repetido: repetidos[0] ?? null });

  return (
    <div className={HOJA}>
      <EncabezadoCumplimiento vista="cargas" episodios={descarga} />
      {fechasElegidas}
      {filtro}
      <nav aria-label="Contaminante" className="flex w-fit flex-wrap gap-1 rounded-md border border-stone-200 bg-white p-1 print:hidden">
        {PARAMETROS_CARGA.map((x) => (
          <Opcion key={x} href={enlace({ parametro: x })} activa={x === parametro}>
            {CORTO[x]}
          </Opcion>
        ))}
      </nav>

      <Interpretacion
        className="rounded-md"
        sobre={`${municipio ?? "la jurisdicción"}, ${periodo ? intervalo(periodo.desde, periodo.hasta) : "últimos datos cargados"}`}
        frases={[
          `${municipio ? `Por ${municipio}` : "En la jurisdicción"} ${entregas.length === 1 ? "pasa una corriente" : municipio ? `pasan ${entregas.length} corrientes` : `hay ${entregas.length} corrientes`} con caudal en dos puntos o más. La mayor carga de ${CORTO[parametro]} es la de ${entregas[0].nombre}: ${entregas[0].menorQue ? "menos de " : ""}${kg(entregas[0].carga)} en ${entregas[0].codigo}${municipioDePunto(entregas[0].codigo)}, el ${fechaTexto(entregas[0].fecha)}.`,
          ...(conObjetivo.length ? [pasadas ? `${pasadas} de ${conObjetivo.length} ${pasadas === 1 ? "lleva" : "llevan"} en algún punto más carga de la que admite su objetivo de calidad. En la lista, elija la corriente para ver en cuál y cuánto sobra.` : "Ninguna lleva más carga de la que admite su objetivo de calidad."] : []),
        ]}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <TarjetaTablero icon={Factory} titulo={municipio ? `Corrientes de ${municipio}` : "Corrientes de la jurisdicción"} descripcion="Carga en su punto más bajo con caudal">
          <ol className="space-y-0.5">
            {entregas.map((e) => (
              <li key={e.clave}>
                <Link prefetch={false} href={enlace({ rio: e.clave })} aria-current={e.clave === elegida.clave ? "true" : undefined} title={`${e.codigo}, ${fechaTexto(e.fecha)}`} className={`block rounded px-2 py-1.5 ${e.clave === elegida.clave ? "bg-cdmb-100" : "hover:bg-stone-50"}`}>
                  <span className="flex justify-between gap-2 text-xs">
                    <span className="font-medium text-stone-900">{e.nombre}</span>
                    <span className="flex-none tabular-nums text-stone-700">{e.menorQue && "< "}{kg(e.carga)}</span>
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-stone-100">
                    <span className="block h-full rounded-full bg-[#f3b27a] [print-color-adjust:exact]" style={{ width: `${Math.max((e.carga / entregas[0].carga) * 100, 1)}%` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </TarjetaTablero>

        <div className="min-w-0 space-y-5">
        <TarjetaTablero icon={Waves} titulo={`${elegida.nombre}: ${CORTO[parametro]}, kg por día`} descripcion={`Última muestra de cada punto, ${fechas[0] === fechas.at(-1) ? fechaTexto(fechas[0]) : intervalo(fechas[0], fechas.at(-1)!)}`}>
          <Presentacion
            item={{
              algoritmo: "Balance de carga entre puntos consecutivos: caudal × concentración × 0,0864 (Decreto 1553 de 2024)",
              mide: `Kilogramos de ${p.nombre.toLowerCase().replace("(dbo5)", "(DBO5)")} que pasan por cada punto en un día. El ancho de la franja es proporcional a esa carga.`,
              objetivo: "Señalar entre qué puntos la corriente recibe más contaminación, para dirigir allí las visitas de control.",
            }}
          />
          <div className="mt-3 overflow-x-auto">
            <div className="min-w-[44rem]">
              <div className="flex justify-between text-xs font-medium text-stone-600"><span>Aguas arriba</span><span>Aguas abajo</span></div>
              <RioCarga puntos={puntos} tramos={tramos} mayor={mayor} />
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
            {[["#f3b27a", "Aumenta la carga"], ["#8fd0b4", "Disminuye la carga"], ...(comparables < tramos.length ? [["#d9d5c9", `No se comparan: más de ${DIAS_CAMPANA} días entre muestras o ambas por debajo de lo que mide el laboratorio`]] : [])].map(([color, texto]) => (
              <li key={texto} className="flex items-center gap-1.5">
                <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: color }} aria-hidden />
                {texto}
              </li>
            ))}
          </ul>
          <Interpretacion frases={lectura.recorrido} className="mt-4 rounded-md" />
        </TarjetaTablero>
        <TarjetaTablero icon={Gauge} titulo={`${elegida.nombre}: carga que lleva y carga que admite`} descripcion={`${CORTO[parametro]}, última muestra de cada punto`}>
          <Presentacion
            item={{
              algoritmo: "Carga admisible: caudal × objetivo de calidad del tramo × 0,0864",
              mide: "Kilogramos por día que sobran, o que todavía caben, para que el punto cumpla el objetivo de calidad con el caudal de la muestra.",
              objetivo: "Convertir el objetivo de calidad en una meta en kilogramos por día para cada punto.",
            }}
          />
          {admisibles.length ? (
            <>
              <div className="mt-4"><CargaAdmisible puntos={admisibles} detalle={(codigo) => `Tramo ${admisibles.find((x) => x.codigo === codigo)!.tramo}${municipioDePunto(codigo)}`} /></div>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
                {[[PASA, "Lleva más de lo que admite"], [CABE, "Lleva menos de lo que admite"]].map(([color, texto]) => (
                  <li key={texto} className="flex items-center gap-1.5"><span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: color }} aria-hidden />{texto}</li>
                ))}
                <li className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 flex-none bg-stone-900 [print-color-adjust:exact]" aria-hidden />Carga que admite</li>
              </ul>
              <Interpretacion frases={lectura.admite} className="mt-4 rounded-md" />
              <p className="mt-3 text-xs text-stone-600">La carga que admite cambia con el caudal: con el río bajo es menor. Los excesos de varios puntos no se suman, porque la carga de arriba pasa también por los de abajo.</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-stone-600">Estos puntos no tienen un objetivo de calidad de {CORTO[parametro]} con el que calcular la carga que admiten. Los objetivos cargados son los de DBO5 y sólidos suspendidos.</p>
          )}
        </TarjetaTablero>
        {permisos && (
          <CrucePermisos
            lugar={elegida.nombre}
            datos={permisos}
            puntos={puntos.flatMap((x) => {
              const e = [...agua.values()].find((y) => y.codigo === x.codigo);
              return e?.latitud && e.longitud ? [{ codigo: x.codigo, lugar: `${elegida.nombre}${municipioDePunto(x.codigo)}`, lat: e.latitud, lon: e.longitud, kg: x.carga, admite: admisibles.find((a) => a.codigo === x.codigo)?.admite ?? null }] : [];
            })}
          />
        )}
        <TarjetaTablero icon={Repeat} titulo="Tramo de mayor aumento en cada campaña" descripcion={`${elegida.nombre}, ${CORTO[parametro]}, ${periodo ? "campañas del periodo" : "todas las campañas"} con caudal`}>
          <Presentacion
            item={{
              algoritmo: "Frecuencia del tramo de mayor aumento entre campañas de muestreo",
              mide: `Campañas en las que cada tramo tuvo el mayor aumento de carga, sobre las que muestrearon sus dos puntos con ${DIAS_CAMPANA} días o menos de diferencia.`,
              objetivo: "Distinguir un aumento que se repite de uno que ocurrió una sola vez.",
            }}
          />
          {evaluados.length ? (
            <>
            <ol className="mt-3 space-y-2">
              {repetidos.map((r) => (
                <li key={`${r.de}${r.a}`} className="grid grid-cols-[11rem_minmax(0,1fr)_7rem] items-center gap-3 text-sm">
                  <span className="font-medium text-stone-900">{r.de} a {r.a}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-stone-100">
                    <span className="block h-full rounded-full bg-[#f3b27a] [print-color-adjust:exact]" style={{ width: `${(r.veces / r.campanas) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-stone-700">{r.veces} de {r.campanas}</span>
                </li>
              ))}
              {evaluados.length > repetidos.length && <li className="text-xs text-stone-600">No tuvieron el mayor aumento en ninguna campaña: {plural(evaluados.length - repetidos.length, "tramo evaluado", "tramos evaluados")}.</li>}
            </ol>
            {lectura.repeticion.length > 0 && <Interpretacion frases={lectura.repeticion} className="mt-4 rounded-md" />}
            </>
          ) : (
            <p className="mt-3 text-sm text-stone-600">Se necesitan {MIN_CAMPANAS} campañas o más con los mismos puntos y su caudal. Esta corriente aún no las tiene.</p>
          )}
        </TarjetaTablero>
      <TarjetaTablero icon={Waves} titulo="Cálculo de cada punto" descripcion={`${elegida.nombre}, de aguas arriba a aguas abajo`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Punto</th>
                <th scope="col" className="px-3 font-medium">Muestra</th>
                <th scope="col" className="px-3 text-right font-medium">Caudal, L/s</th>
                <th scope="col" className="px-3 text-right font-medium">{CORTO[parametro]}, {p.unidad}</th>
                <th scope="col" className="px-3 text-right font-medium">Carga, kg/día</th>
                <th scope="col" className="px-3 text-right font-medium">Cambio</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {puntos.map((x, i) => {
                const cambio = tramos[i - 1]?.cambio;
                return (
                  <Fragment key={x.codigo}>
                  <tr className={i ? "border-t border-stone-100" : ""}>
                    <th scope="row" className="py-2 pr-3 text-left font-normal"><span className="font-medium text-stone-900">{x.codigo}</span><span className="text-stone-600">{nombre(x.codigo)}{municipioDePunto(x.codigo)}</span></th>
                    <td className="whitespace-nowrap px-3 py-2 text-stone-700">{fechaTexto(x.fecha)}</td>
                    <td className="px-3 py-2 text-right">{numero(x.caudal)}</td>
                    <td className="px-3 py-2 text-right">{x.menorQue && "< "}{numero(x.concentracion)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-stone-900">{x.menorQue && "< "}{kg(x.carga).replace(" kg/día", "")}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">{i === 0 ? "Primer punto" : cambio === null || cambio === undefined ? "No se compara" : `${cambio > 0 ? "+" : "−"}${kg(Math.abs(cambio)).replace(" kg/día", "")}`}</td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="pb-2.5 text-xs leading-relaxed text-stone-600">{interpretarCarga({ ...x, kg: x.carga, admite: admisibles.find((a) => a.codigo === x.codigo)?.admite ?? null }, CORTO[parametro])}</td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-stone-600">
          {puntos.some((x) => x.menorQue) && "«Menor que»: el laboratorio no alcanzó a medir la concentración y la carga mostrada es la máxima posible. "}
          Cada carga corresponde al momento de la muestra; no es el promedio del año ni la carga de un vertimiento.
        </p>
        <Link prefetch={false} href={`/red-monitoreo/rios?rio=${elegida.clave}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-cdmb-700 hover:underline print:hidden">
          Ver el cumplimiento de objetivos de calidad
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </TarjetaTablero>
        </div>
      </div>
      <TarjetaTablero id="sustento" icon={FunctionSquare} titulo="Sustento técnico: fórmulas y origen de cada dato" descripcion={`${elegida.nombre}, ${CORTO[parametro]}`} className="print:break-inside-auto!">
        <Sustento interno={conSesion} calculos={sustentoCargas({ parametro, nombre: p.nombre.toLowerCase().replace("(dbo5)", "(DBO5)"), punto: puntoDeEjemplo(puntos, mayor), tramo: mayor, admisible: peor ?? admisibles.at(-1) ?? null, repetido: repetidos[0] ?? null })} />
      </TarjetaTablero>
    </div>
  );
}
