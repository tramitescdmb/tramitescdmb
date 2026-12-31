import type { Metadata } from "next";
import Link from "next/link";
import { CloudRain, Search, Sparkles, Waves, Wind } from "lucide-react";
import { accesoRedMonitoreo, direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";
import { parametroDe, REDES, type Red } from "@/lib/red-monitoreo";
import { MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { lista, plural, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { nombreCorto } from "@/lib/red-monitoreo-comentarios";
import { cambioMinimo, diasDelMes, textoCambioMes, TIPOS, type Hallazgo } from "@/lib/red-monitoreo-hallazgos";
import { hallazgosDelMes } from "@/lib/red-monitoreo-hallazgos-datos";
import { sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";
import { municipioEstacion } from "@/lib/red-monitoreo-visor-datos";
import { metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { BarrasDivergentes } from "@/components/red-monitoreo/BarrasDivergentes";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { encadenadas, type Partes } from "@/lib/red-monitoreo-partes";
import { FichaPlegada, PresentacionMetodo } from "@/components/red-monitoreo/FichaMetodo";
import { Icono, Rotulo } from "@/components/red-monitoreo/iconos";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { TECNICAS } from "@/lib/red-monitoreo-tecnicas";

export const metadata: Metadata = { title: "Hallazgos del mes — Red de monitoreo — CDMB" };

const ICONOS: Record<Red, typeof Wind> = { AIRE: Wind, MDC: Waves, RHC: CloudRain };
const SENTIDO = { desmejora: ["Desmejora", "Menos favorable que lo usual", "bg-red-50 text-red-800"], mejora: ["Mejora", "Más favorable que lo usual", "bg-green-50 text-green-800"] } as const;
const MAX_BARRAS = 16;
/** Cuántos meses hacia atrás se ofrecen para revisar. */
const MESES_A_ELEGIR = 60;
const mesTexto = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;
const deRed: Record<Red, string> = { AIRE: "la calidad del aire", MDC: "las corrientes hídricas", RHC: "la hidrometeorología" };

function conteo(hallazgos: Hallazgo[]): string {
  const partes = (Object.keys(TIPOS) as (keyof typeof TIPOS)[]).flatMap((t) => {
    const n = hallazgos.filter((h) => h.tipo === t).length;
    return n ? [`${TIPOS[t]}: ${n}`] : [];
  });
  return partes.join(" · ");
}

/** Balance del mes en una red: cuáles estaciones se apartan de lo usual, en qué sentido y cuáles no tienen datos completos. */
function conclusionMes(hallazgos: Hallazgo[], red: Red, nombre: (id: string) => string): Partes {
  const estaciones = (tipos: Hallazgo["tipo"][], sentido?: Hallazgo["sentido"]) => [...new Set(hallazgos.filter((h) => tipos.includes(h.tipo) && (sentido === undefined || h.sentido === sentido)).map((h) => h.estacionId))];
  const lugares = (n: number) => plural(n, red === "MDC" ? "punto" : "estación", red === "MDC" ? "puntos" : "estaciones");
  // Con pocas estaciones se nombran; con muchas, la lista de abajo las muestra una por una.
  const cuales = (ids: string[]) => (ids.length > 4 ? "" : ` (${lista(ids.map(nombre))})`);
  const sobre = estaciones(["excedencia"]);
  const cambios: Hallazgo["tipo"][] = ["record", "anomalia", "categoria"];
  const [peor, mejor] = [estaciones(cambios, "desmejora"), estaciones(cambios, "mejora")];
  const otros = estaciones(cambios, null);
  const faltan = estaciones(["datos"]);
  const resultado = [
    red !== "AIRE" ? "" : sobre.length ? `${lugares(sobre.length)}${cuales(sobre)} ${sobre.length === 1 ? "superó" : "superaron"} el nivel máximo permisible.` : "Ninguna estación con datos superó el nivel máximo permisible.",
    peor.length + mejor.length ? `El resultado del mes fue ${[peor.length ? `menos favorable que lo usual en ${lugares(peor.length)}${cuales(peor)}` : "", mejor.length ? `más favorable en ${lugares(mejor.length)}${cuales(mejor)}` : ""].filter(Boolean).join(" y ")}.` : "",
    otros.length ? `Además, ${lugares(otros.length)}${cuales(otros)} ${otros.length === 1 ? "presenta" : "presentan"} valores fuera de lo usual.` : "",
    faltan.length ? `${lugares(faltan.length)} no ${faltan.length === 1 ? "reúne" : "reúnen"} datos completos en el mes.` : "",
  ].filter(Boolean).join(" ") || "Ningún resultado del mes se apartó de lo usual.";
  const significado = sobre.length
    ? `en ${lugares(sobre.length)} no se cumplió la norma de calidad del aire en el mes.`
    : peor.length
      ? `en ${lugares(peor.length)} el mes fue menos favorable que lo usual; al tratarse de un solo mes, no constituye una tendencia.`
      : otros.length
        ? "los valores fuera de lo usual requieren verificación."
        : "no se presentan condiciones que requieran una revisión.";
  const seguimiento =
    sobre.length + peor.length + otros.length
      ? "se recomienda revisar primero esos sitios y verificar sus datos."
      : faltan.length
        ? "se recomienda completar los datos faltantes."
        : "no se requiere una medida; se recomienda mantener el seguimiento.";
  return encadenadas(resultado, significado, seguimiento);
}

export default async function HallazgosPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  if (!(await accesoRedMonitoreo()).mineria) return null;
  const pedido = [(await searchParams).mes].flat()[0];
  const mes = pedido && /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : null;
  const { estaciones, resumenes, comparaciones, ultimoDisponible } = await hallazgosDelMes(mes);
  const m = metodo("hallazgos");
  const nombre = (id: string) => estaciones.get(id)?.nombre ?? id;
  const municipios = new Map([...estaciones.values()].map((e) => [e.id, municipioEstacion(e)]));
  const enlace = (h: Pick<Hallazgo, "red" | "parametro" | "estacionId">, del: string) =>
    `/red-monitoreo?${direccionRed({ red: h.red, parametro: h.parametro, estacion: h.estacionId, ...(h.red === "MDC" ? { periodo: "5" } : { desde: `${del}-01`, hasta: `${del}-${diasDelMes(del)}` }) })}`;
  const meses = ultimoDisponible ? Array.from({ length: MESES_A_ELEGIR }, (_, i) => sumarMeses(ultimoDisponible, -i)) : [];
  if (mes && !meses.includes(mes)) meses.push(mes);

  return (
    <>
      <PresentacionMetodo metodo={m} />
      <form key={mes} className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-3 print:hidden">
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Mes</Rotulo>
          <select name="mes" defaultValue={mes ?? ""} className="mt-1 block rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
            <option value="">Último mes con datos de cada red</option>
            {meses.map((x) => (
              <option key={x} value={x}>
                {mesTexto(x)}
              </option>
            ))}
          </select>
        </label>
        <button className="inline-flex items-center justify-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><Search className="h-4 w-4" aria-hidden />Consultar</button>
        {mes && (
          <Link prefetch={false} href="/red-monitoreo/avanzado/hallazgos" className="py-2 text-sm font-medium text-cdmb-700 hover:underline">
            Último mes con datos
          </Link>
        )}
      </form>

      <UnoALaVez
        rotulo="Hallazgos por tema"
        resultados={[
          ...resumenes.map(({ red, mes: del, hallazgos, estaciones: n }) => ({ nombre: REDES[red].nombre, contenido: (
        <TarjetaTablero
          icon={ICONOS[red]}
          titulo={`${REDES[red].nombre}, ${mesTexto(del)}`}
          descripcion={[plural(n, red === "MDC" ? "punto con muestra" : "estación con datos", red === "MDC" ? "puntos con muestra" : "estaciones con datos"), conteo(hallazgos)].filter(Boolean).join(" · ")}
          detalle={
            <Presentacion
              item={{
                algoritmo: red === "MDC" ? "Reglas de comparación: récord del mes, cambio de categoría del ICA7 y cobertura" : "Reglas de comparación: norma, récord del mes, anomalía porcentual y cobertura",
                mide: `Resultados del mes por fuera de la norma o de lo usual en ${red === "MDC" ? "cada punto de monitoreo" : "cada estación"}.`,
                objetivo: `Identificar ${red === "MDC" ? "los puntos" : "las estaciones"} que requieren revisión prioritaria y los datos faltantes.`,
              }}
            />
          }
          sinRelleno
          className="print:break-inside-auto!"
        >
          {hallazgos.length > 0 && (
            <Interpretacion
              lectura={conclusionMes(hallazgos, red, (id) => (estaciones.has(id) ? nombreCorto(estaciones.get(id)!) : id))}
              className={`mx-5 mt-4 border-l-4 ${hallazgos.some((h) => h.tipo === "excedencia") ? "border-red-600" : "border-cdmb-600"}`}
            />
          )}
          {hallazgos.length === 0 ? (
            <Interpretacion
              className="mx-5 my-4"
              lectura={
                n
                  ? encadenadas(`Sin hallazgos en ${deRed[red]} con las reglas publicadas.`, "los datos del mes no presentan condiciones que requieran una revisión.", "no se requiere una medida; se recomienda mantener el seguimiento.")
                  : encadenadas("Sin datos en el mes.", "no es posible establecer el estado del mes en esta red.", "se recomienda completar los datos del mes.")
              }
            />
          ) : (
            <Extenso total={plural(hallazgos.length, "hallazgo", "hallazgos")}>
            <ul className="divide-y divide-stone-100">
              {hallazgos.map((h) => (
                <li key={`${h.tipo}|${h.estacionId}|${h.parametro}|${h.texto}`} className="px-5 py-3">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium [print-color-adjust:exact] ${h.tipo === "excedencia" ? "bg-red-600 text-white" : "bg-stone-100 text-stone-700"}`}><Icono de={TIPOS[h.tipo]} className="h-3.5 w-3.5" />{TIPOS[h.tipo]}</span>
                    <Link prefetch={false} href={enlace(h, del)} className="font-medium text-stone-900 hover:underline">
                      {nombre(h.estacionId)}
                    </Link>
                    {municipios.get(h.estacionId) && <span className="text-stone-500">{municipios.get(h.estacionId)}</span>}
                    {h.tipo !== "datos" || !h.texto.startsWith("Menos") ? <span className="text-stone-600">{parametroDe(red, h.parametro)!.nombre}</span> : null}
                    {h.sentido && <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium [print-color-adjust:exact] ${SENTIDO[h.sentido][2]}`}><Icono de={SENTIDO[h.sentido][0]} className="h-3.5 w-3.5" />{SENTIDO[h.sentido][1]}</span>}
                  </p>
                  <p className="mt-1 text-sm italic text-stone-800">{h.texto}</p>
                </li>
              ))}
            </ul>
            </Extenso>
          )}
        </TarjetaTablero>
      ) })),
          ...comparaciones.map(({ p, mes: del, filas }) => {
        const visibles = [...filas].sort((a, b) => Math.abs(b.cambio) - Math.abs(a.cambio)).slice(0, MAX_BARRAS).sort((a, b) => b.cambio - a.cambio);
        const umbral = cambioMinimo(p);
        const apartadas = filas.filter((f) => Math.abs(f.cambio) >= umbral).length;
        const rango = [Math.min(...filas.map((f) => f.cambio)), Math.max(...filas.map((f) => f.cambio))].map((x) => signo(x, porcentaje(x)));
        return { nombre: `${p.nombre} frente a lo usual`, icono: p.codigo, contenido: (
          <TarjetaTablero
            icon={Sparkles}
            titulo={`${p.nombre} frente al promedio de los años anteriores`}
            descripcion={`${mesTexto(del)}${filas.length > MAX_BARRAS ? `, ${MAX_BARRAS} de ${filas.length} estaciones con mayor diferencia` : ""}`}
            detalle={
              <Presentacion
                item={{
                  algoritmo: TECNICAS.anomalia.algoritmo,
                  mide: `${p.acumulado ? "Total" : "Promedio"} del mes en cada estación frente al promedio del mismo mes en los años anteriores. En gris, las diferencias menores de ${umbral * 100} %.`,
                  objetivo: "Identificar qué estaciones estuvieron por encima o por debajo de lo usual ese mes.",
                }}
              />
            }
          >
            <Interpretacion
              className="mb-4"
              lectura={
                apartadas
                  ? encadenadas(`${apartadas} de ${plural(filas.length, "estación", "estaciones")} se ${apartadas === 1 ? "apartó" : "apartaron"} ${umbral * 100} % o más de lo usual de ${mesTexto(del).split(" ")[0]}.`, `${apartadas === 1 ? "esa estación presentó" : "esas estaciones presentaron"} un comportamiento distinto del habitual para el mes.`, "se recomienda verificar la medición y las condiciones del sitio.")
                  : encadenadas(`Ninguna estación se apartó ${umbral * 100} % o más de lo usual: las diferencias varían entre ${rango[0]} y ${rango[1]}.`, "el mes se comportó como lo usual.", "no se requiere una medida; se recomienda mantener el seguimiento.")
              }
            />
            <BarrasDivergentes
              etiquetas="w-36 sm:w-56"
              lluvia={p.acumulado}
              datos={visibles.map((f) => ({
                clave: f.estacionId,
                etiqueta: estaciones.has(f.estacionId) ? nombreCorto(estaciones.get(f.estacionId)!) : f.estacionId,
                valor: f.cambio,
                texto: f.cambio >= 1 ? textoCambioMes(f.cambio) : signo(f.cambio, porcentaje(f.cambio)),
                nota: plural(f.anios, "año", "años"),
                titulo: `${nombre(f.estacionId)}: ${numero(f.valor)} ${p.unidad} en el mes; promedio de los años anteriores ${numero(f.historico)} ${p.unidad}`,
                apagada: Math.abs(f.cambio) < umbral,
              }))}
            />
          </TarjetaTablero>
        ) };
      }),
        ]}
      />
      <FichaPlegada metodo={m} />
    </>
  );
}
