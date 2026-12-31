import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { db } from "@/lib/db";
import { verificarSesion } from "@/lib/permisos";
import { FRACCION_MES, nombreConUnidad, REDES } from "@/lib/red-monitoreo";
import { AGRUPACIONES, claveTexto, enConjunto, GRAFICAS, nombreCalculo, porEstacion, type Valor } from "@/lib/red-monitoreo-constructor";
import { consultarDefinicion, leerDefinicion, type Dato, type Definicion, type Resultado } from "@/lib/red-monitoreo-constructor-datos";
import { accesoRedMonitoreo, type Busqueda } from "@/lib/red-monitoreo-datos";
import { esPanel } from "@/lib/red-monitoreo-panel";
import { MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { deNombre, decimales, fechaTexto, intervalo, lista, mayuscula, plural, pulirIndices } from "@/lib/red-monitoreo-formato";
import { marcasDe } from "@/lib/red-monitoreo-inferencias-graficas";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { Torta } from "@/components/charts/Torta";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { encadenadas, type Partes } from "@/lib/red-monitoreo-partes";
import { BotonesDescarga } from "@/components/red-monitoreo/Descargas";
import { EncabezadoImpreso } from "@/components/red-monitoreo/EncabezadoInforme";
import { FormularioConstructor } from "@/components/red-monitoreo/FormularioConstructor";
import { GraficaInferencia } from "@/components/red-monitoreo/GraficaInferencia";
import { GuardarInforme } from "@/components/red-monitoreo/GuardarInforme";
import { LineasConstructor } from "@/components/red-monitoreo/LineasConstructor";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Plegado } from "@/components/red-monitoreo/Plegado";

export const metadata: Metadata = { title: "Detalle de la gráfica — Red de monitoreo — CDMB" };

const COLORES = ["#40ab85", "#e06c0c", "#2a78d6", "#7c3aed", "#be185d", "#78716c"];
const MAX_FILAS = 300;
const MAX_PUNTOS = 1000;
const MAX_BARRAS = 40;
const TARJETA = "rounded-md border border-stone-200 bg-white";

const nombresDe = (d: Dato) => (d.elegidas.length === 1 ? d.elegidas[0].nombre : plural(d.elegidas.length, "estación", "estaciones"));
const paraFormulario = (d: Dato) => ({ red: d.red, parametro: d.p.codigo, redes: d.redes, disponible: d.disponible, parametros: d.parametros, estaciones: d.estaciones, marcadas: d.marcadas });
const PLURAL = { dia: "días", mes: "meses", anio: "años" } as const;
const CADA = { dia: "Cada punto es un día", mes: "Cada punto es un mes", anio: "Cada punto es un año" } as const;

function AvisoCruce({ d, r }: { d: Definicion; r: Resultado }) {
  if (!d.b || !d.cruce) return null;
  const no = r.tipo === "sin-cruce" ? r.motivo : null;
  const estilo = no ? { icono: CircleX, caja: "border-red-600 bg-red-50 text-red-800" } : d.cruce.nivel === "ajuste" ? { icono: TriangleAlert, caja: "border-amber-500 bg-amber-50 text-amber-900" } : { icono: CircleCheck, caja: "border-cdmb-600 bg-cdmb-50 text-cdmb-800" };
  const sitios = d.cruce.nivel === "no" ? [] : d.cruce.sitios.map((s) => s.nombre);
  return (
    <div role="status" className={`flex gap-3 border-l-4 px-4 py-3 text-sm [print-color-adjust:exact] ${estilo.caja}`}>
      <estilo.icono className="mt-0.5 h-5 w-5 flex-none" aria-hidden />
      <div>
        <p className="font-semibold">{no ? "No se pueden cruzar" : d.cruce.nivel === "ajuste" ? "Se pueden cruzar, con un ajuste" : "Se pueden cruzar"}</p>
        <p className="text-stone-800">
          {no ??
            (d.cruce.nivel === "ajuste"
              ? `No se midieron en las mismas estaciones, pero sí en ${sitios.length === 1 ? "el mismo municipio" : "los mismos municipios"}: ${lista(sitios)}. Se comparan los valores de cada ${AGRUPACIONES[d.agrupar].toLowerCase()} en cada municipio.`
              : `Los dos se midieron en ${sitios.length <= 6 ? lista(sitios) : `${sitios.length} estaciones`} y en las mismas fechas.`)}
        </p>
      </div>
    </div>
  );
}

/** Las cifras de la gráfica en resultado, significado y seguimiento. */
function lectura(d: Definicion, r: Resultado): Partes | null {
  const unidad = d.a.p.unidad ?? "";
  const pulir = (t: string) => pulirIndices(t);
  if (r.tipo === "torta") {
    const total = r.porciones.reduce((s, p) => s + p.valor, 0);
    if (!total) return null;
    const mayor = r.porciones.reduce((m, p) => (p.valor > m.valor ? p : m));
    return encadenadas(`La categoría más frecuente ${pulir(`de ${deNombre(d.a.p)}`)} fue «${mayor.etiqueta}», con ${mayor.valor.toLocaleString("es-CO")} de ${total.toLocaleString("es-CO")} datos (${numero(Math.round((100 * mayor.valor) / total))} %) de ${nombresDe(d.a)}, ${intervalo(d.rango.desde, d.rango.hasta)}.`, "esa categoría describe la condición predominante en el periodo.", "se recomienda revisar las categorías menos favorables antes de concluir.");
  }
  if (r.tipo === "cruce") {
    const [a, b] = [deNombre(d.a.p), deNombre(d.b!.p)];
    const s = r.relacion;
    const apoyo = s
      ? `Coeficiente de Spearman ${decimales(s.rho).replace("-", "−")}, en una escala de −1 a 1, con ${plural(r.pares.length, "medición que coincide", "mediciones que coinciden")}. ${s.sinTemporada ? "Ya se descontó la época del año. " : "No se descuenta la época del año, que puede explicar parte de la coincidencia. "}El cambio simultáneo no demuestra una relación de causa.`
      : `Son ${plural(r.pares.length, "medición que coincide", "mediciones que coinciden")}, y se necesitan 8 o más en un mismo sitio para calcular la relación.`;
    if (!s) return encadenadas(`No hay mediciones suficientes para establecer si ${pulir(a)} y ${pulir(b)} se relacionan. ${apoyo}`, "no es posible establecer una relación.", "se recomienda ampliar el periodo o elegir estaciones con más mediciones coincidentes.");
    return s.clara
      ? encadenadas(`${s.sinTemporada ? "Dentro de una misma época del año, los" : "Los"} valores altos ${pulir(`de ${a}`)} tienden a coincidir con valores ${s.rho > 0 ? "altos" : "bajos"} ${pulir(`de ${b}`)}. ${apoyo}`, "los dos parámetros varían de forma relacionada, sin que esto demuestre una causa.", "se recomienda verificar en campo las condiciones comunes.")
      : encadenadas(`No se observa una relación clara entre ${a} y ${b} en este periodo. ${apoyo}`, "en este periodo los dos parámetros varían de forma independiente.", "se recomienda analizar cada uno por separado.");
  }
  if (r.tipo === "uno" && r.valores.length) {
    if (d.grafica === "estaciones") {
      const xs = porEstacion(r.valores, d.calculo);
      if (xs.length < 2) return null;
      const nombre = new Map(d.a.elegidas.map((e) => [e.id, e.nombre]));
      const [alta, baja] = [xs[0], xs[xs.length - 1]];
      return encadenadas(pulir(`Entre ${xs.length} estaciones con datos suficientes, el valor más alto de ${deNombre(d.a.p)} corresponde a ${nombre.get(alta.estacionId)} (${numero(alta.valor)} ${unidad}) y el más bajo, a ${nombre.get(baja.estacionId)} (${numero(baja.valor)} ${unidad}), ${intervalo(d.rango.desde, d.rango.hasta)}.`), "esta comparación ordena las estaciones entre sí y no establece si cumplen la norma.", "se recomienda verificar el cumplimiento de la estación con la condición menos favorable.");
    }
    const conSitio = new Map(d.a.elegidas.map((e) => [e.id, e.nombre]));
    const xs = d.separar && d.grafica !== "columnas" && d.grafica !== "calor" ? r.valores.map((v) => ({ clave: v.clave, valor: v.valor, sitio: ` (${conSitio.get(v.estacionId)})` })) : enConjunto(r.valores, d.calculo).map((p) => ({ ...p, sitio: "" }));
    const [alto, bajo] = [xs.reduce((m, x) => (x.valor > m.valor ? x : m)), xs.reduce((m, x) => (x.valor < m.valor ? x : m))];
    const nombre = d.a.p.nombre;
    if (xs.length === 1) return encadenadas(pulir(`${mayuscula(nombre)}: ${numero(alto.valor)} ${unidad} en ${claveTexto(alto.clave)}, único valor del periodo.`), "no es posible comparar con otros valores.", "se recomienda ampliar el periodo consultado.");
    return encadenadas(pulir(`El valor más alto de ${deNombre(d.a.p)} fue ${numero(alto.valor)} ${unidad}, en ${claveTexto(alto.clave)}${alto.sitio}, y el más bajo, ${numero(bajo.valor)} ${unidad}, en ${claveTexto(bajo.clave)}${bajo.sitio}. Datos de ${nombresDe(d.a)}.`), "el periodo presenta diferencias entre esas fechas.", "se recomienda revisar las condiciones de las fechas extremas.");
  }
  return null;
}

function MesesPorAnio({ valores, unidad, d }: { valores: Valor[]; unidad: string; d: Definicion }) {
  const puntos = new Map(enConjunto(valores, d.calculo).map((p) => [p.clave, p.valor]));
  const [min, max] = [Math.min(...puntos.values()), Math.max(...puntos.values())];
  const anios = [...new Set([...puntos.keys()].map((k) => k.slice(0, 4)))];
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-center text-xs">
        <thead className="text-stone-500">
          <tr>
            <th scope="col" className="text-left font-medium">
              Año
            </th>
            {MESES.map((m) => (
              <th key={m} scope="col" className="font-medium">
                {m.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {anios.map((a) => (
            <tr key={a}>
              <th scope="row" className="pr-2 text-left font-medium text-stone-700">
                {a}
              </th>
              {MESES.map((m, i) => {
                const v = puntos.get(`${a}-${String(i + 1).padStart(2, "0")}`);
                const f = v === undefined ? 0 : max === min ? 0.5 : (v - min) / (max - min);
                return (
                  <td key={m} title={`${m} de ${a}: ${v === undefined ? "sin datos suficientes" : `${numero(v)} ${unidad}`}`} className={`h-7 min-w-9 rounded-sm tabular-nums [print-color-adjust:exact] ${v === undefined ? "bg-stone-50 text-stone-400" : ""}`} style={v === undefined ? undefined : { backgroundColor: `rgb(3 143 103 / ${0.08 + 0.92 * f})`, color: f > 0.6 ? "#ffffff" : "#1c1917" }}>
                    {v === undefined ? "–" : numero(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tabla({ columnas, filas }: { columnas: string[]; filas: string[][] }) {
  return (
    <>
      <div className="max-h-[32rem] overflow-auto print:max-h-none">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-stone-50 text-left text-xs text-stone-600">
            <tr>
              {columnas.map((c, i) => (
                <th key={i} scope="col" className="px-3 py-2 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filas.slice(0, MAX_FILAS).map((f, i) => (
              <tr key={i}>
                {f.map((c, k) => (
                  <td key={k} className="px-3 py-1.5 tabular-nums text-stone-800">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filas.length > MAX_FILAS && (
        <p className="mt-2 text-xs text-stone-600">
          Se muestran {MAX_FILAS} de {filas.length.toLocaleString("es-CO")} filas. El CSV contiene todas las filas.
        </p>
      )}
    </>
  );
}

function Dibujo({ d, r }: { d: Definicion; r: Resultado }) {
  const unidad = d.a.p.unidad ?? "";
  if (r.tipo === "sin-cruce") return null;
  if (r.tipo === "torta") return <Torta porciones={r.porciones} vacio="Sin datos en el periodo." unidad="datos" />;

  if (r.tipo === "cruce") {
    const [a, b] = [d.a.p, d.b!.p];
    if (d.grafica === "tabla") {
      return <Tabla columnas={[d.cruce?.nivel === "si" ? "Estación" : "Municipio", AGRUPACIONES[d.agrupar], nombreConUnidad(a), nombreConUnidad(b)]} filas={r.pares.map((p) => [p.sitio, claveTexto(p.clave), numero(p.x), numero(p.y)])} />;
    }
    if (d.grafica === "lineas") {
      // Dos gráficas con el mismo tiempo: en una sola con dos escalas, el cruce de las líneas no significa nada.
      const linea = (p: typeof a, color: string, k: "x" | "y") => (
        <div key={k}>
          <h3 className="mb-1 text-sm font-semibold text-stone-900">{nombreConUnidad(p)}</h3>
          <LineasConstructor alto={210} continua={d.continua} unidad={p.unidad ?? ""} lineas={[{ nombre: p.nombre, color, puntos: enConjunto(r.pares.map((q) => ({ estacionId: q.sitio, clave: q.clave, valor: q[k] })), d.calculo) }]} />
        </div>
      );
      return <div className="space-y-5">{[linea(a, COLORES[0], "x"), linea(b, COLORES[1], "y")]}</div>;
    }
    const salto = Math.ceil(r.pares.length / MAX_PUNTOS);
    const xs = r.pares.map((p) => p.x);
    return (
      <>
        <GraficaInferencia
          grafica={{
            tipo: "puntos",
            titulo: nombreConUnidad(b),
            unidad: CADA[d.agrupar].toLowerCase(),
            ejeX: { nombre: nombreConUnidad(a), marcas: marcasDe(xs.reduce((m, x) => Math.min(m, x)), xs.reduce((m, x) => Math.max(m, x))) },
            series: { dato: { nombre: "Medición", color: COLORES[0] } },
            puntos: r.pares.filter((_, i) => i % salto === 0).map((p) => ({ x: p.x, y: p.y, serie: "dato", titulo: `${p.sitio}, ${claveTexto(p.clave)}: ${numero(p.x)} ${a.unidad} y ${numero(p.y)} ${b.unidad}` })),
          }}
        />
        {salto > 1 && <p className="mt-2 text-xs text-stone-600">Para que se lea, se dibuja 1 de cada {salto} puntos. El cálculo y el CSV usan los {r.pares.length.toLocaleString("es-CO")}.</p>}
      </>
    );
  }

  if (d.a.elegidas.length === 0) return <p className="py-10 text-center text-sm text-stone-600">{d.a.p.nombre} no tiene datos en el periodo elegido.{d.a.disponible && ` Sus datos van del ${fechaTexto(d.a.disponible.desde)} al ${fechaTexto(d.a.disponible.hasta)}.`}</p>;
  if (r.valores.length === 0) return <p className="py-10 text-center text-sm text-stone-600">No hay {d.grafica === "calor" ? "meses" : PLURAL[d.agrupar]} con datos suficientes. Amplíe el periodo o agrupe de otra forma.</p>;
  if (d.grafica === "calor") return <MesesPorAnio valores={r.valores} unidad={unidad} d={d} />;
  const nombres = new Map(d.a.elegidas.map((e) => [e.id, e.nombre]));
  if (d.grafica === "estaciones") {
    const xs = porEstacion(r.valores, d.calculo);
    const repetidos = new Set(xs.map((x) => nombres.get(x.estacionId)!).filter((n, i, t) => t.indexOf(n) !== i));
    const rotulo = (id: string, grupos: number) => `${nombres.get(id)}${repetidos.has(nombres.get(id)!) ? ` (${id.split(":")[1]})` : ""} · ${grupos.toLocaleString("es-CO")} ${grupos === 1 ? AGRUPACIONES[d.agrupar].toLowerCase() : PLURAL[d.agrupar]}`;
    return (
      <>
        <BarChartHorizontal data={xs.slice(0, MAX_BARRAS).map((x) => ({ label: rotulo(x.estacionId, x.grupos), value: x.valor }))} emptyMessage="Sin datos en el periodo." formatValue={(n) => pulirIndices(`${numero(n)} ${unidad}`)} />
        {xs.length > MAX_BARRAS && <p className="mt-2 text-xs text-stone-600">Se muestran las {MAX_BARRAS} más altas de {xs.length}. El CSV contiene todas las filas.</p>}
      </>
    );
  }
  const conjunto = enConjunto(r.valores, d.calculo);
  if (d.grafica === "columnas") {
    return <GraficaInferencia grafica={{ tipo: "barras", titulo: d.a.p.nombre, unidad, series: { valor: { nombre: "Valor", color: "#82c9ab" } }, barras: conjunto.map((p) => ({ etiqueta: claveTexto(p.clave), titulo: `${claveTexto(p.clave)}: ${numero(p.valor)} ${unidad}`, partes: [{ serie: "valor", valor: p.valor }] })) }} />;
  }
  const porSerie = Map.groupBy(r.valores, (v) => v.estacionId);
  if (d.grafica === "tabla") {
    const columna = `${nombreCalculo(d.calculo, d.a.p)}, ${nombreConUnidad(d.a.p)}`;
    return d.separar ? <Tabla columnas={["Estación", AGRUPACIONES[d.agrupar], columna]} filas={r.valores.map((v) => [nombres.get(v.estacionId)!, claveTexto(v.clave), numero(v.valor)])} /> : <Tabla columnas={[AGRUPACIONES[d.agrupar], columna]} filas={conjunto.map((p) => [claveTexto(p.clave), numero(p.valor)])} />;
  }
  const lineas = d.separar
    ? d.a.elegidas.flatMap((e, i) => (porSerie.has(e.id) ? [{ nombre: e.nombre, color: COLORES[i], puntos: porSerie.get(e.id)! }] : []))
    : [{ nombre: d.a.elegidas.length === 1 ? d.a.elegidas[0].nombre : `${plural(porSerie.size, "estación", "estaciones")} en conjunto`, color: COLORES[0], puntos: conjunto }];
  return <LineasConstructor lineas={lineas} unidad={unidad} continua={d.continua} />;
}

/** Cómo salió cada cifra, para quien tenga que explicarla. */
function metodo(d: Definicion, r: Resultado): string[] {
  const grupo = AGRUPACIONES[d.grafica === "calor" ? "mes" : d.agrupar].toLowerCase();
  const datos = [d.a, ...(d.b ? [d.b] : [])];
  if (r.tipo === "torta") return ["Cada día válido o cada muestra se ubica en su categoría oficial y se cuentan los de todas las estaciones elegidas."];
  return [
    ...datos.map((x) => `${x.p.nombre}: ${d.calculo === "usual" ? (x.p.acumulado ? "total" : "promedio") : nombreCalculo(d.calculo, x.p).toLowerCase()} de cada ${grupo} en cada estación.`),
    ...(d.a.elegidas.length > 1 && !d.separar && d.grafica !== "estaciones" ? [`Con varias estaciones se usa ${d.calculo === "maximo" ? "el valor más alto entre ellas" : d.calculo === "minimo" ? "el valor más bajo entre ellas" : "el promedio de ellas"}. Si alguna deja de medir, el valor del conjunto puede cambiar sin que cambie la condición ambiental.`] : []),
    ...(d.grafica === "estaciones" ? ["Cada estación se resume con los datos que tiene en el periodo, y el número junto a su nombre indica la cantidad. No todas midieron las mismas fechas."] : []),
    ...(datos.some((x) => x.red !== "MDC" && x.p.codigo !== "CAUDAL") ? [`En lo que se mide a diario, un mes o un año entra con dato en el ${FRACCION_MES * 100} % de sus días o más.`] : []),
    ...(datos.some((x) => x.red === "MDC") ? ["En las corrientes, un resultado «menor que» del laboratorio entra con el valor de ese límite."] : []),
    ...(r.tipo === "cruce" ? ["La relación es la correlación de Spearman dentro de cada sitio, reunida con la transformación de Fisher. Se considera clara si supera 0,2 y si, en caso de no haber relación, una de igual o mayor intensidad se obtendría en menos de 5 de cada 100 casos, una vez descontada la similitud entre valores consecutivos."] : []),
  ];
}

export default async function ConstructorPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const [sesion, { construye }] = await Promise.all([verificarSesion(), accesoRedMonitoreo()]);
  if (!sesion || !construye) redirect("/red-monitoreo/tablero");
  const { informe: pedido, ...sp } = await searchParams;
  const informe = typeof pedido === "string" ? await db.monitoreoInforme.findFirst({ where: { id: pedido, usuarioId: sesion.userId }, select: { id: true, nombre: true, consulta: true } }) : null;
  if (pedido && !informe) redirect("/red-monitoreo/mis-informes");
  // Sin una gráfica que mostrar, se va al constructor.
  if (!pedido && Object.keys(sp).length === 0) redirect("/red-monitoreo/mis-informes/tablero");
  if (informe && esPanel(informe.consulta)) redirect(`/red-monitoreo/mis-informes/tablero?informe=${informe.id}`);
  // Al abrir uno guardado, la dirección trae solo su número; al cambiarlo, también lo que está en pantalla.
  if (informe && Object.keys(sp).length === 0) redirect(`/red-monitoreo/mis-informes/constructor?informe=${informe.id}&${informe.consulta}`);

  const d = await leerDefinicion(sp);
  const encabezado = (
    <div className="space-y-3">
      <Link prefetch={false} href="/red-monitoreo/mis-informes" className="inline-flex items-center gap-1.5 text-sm font-medium text-cdmb-700 hover:underline print:hidden">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Mis informes
      </Link>
      <div className="print:hidden">
        <TituloVista titulo="Detalle de la gráfica" muestra="Una sola gráfica con todos sus filtros y sus datos. El informe se arma en el Constructor de informes." />
      </div>
    </div>
  );
  if (!d) {
    return (
      <div className="space-y-5">
        {encabezado}
        <p className={`px-4 py-10 text-center text-sm text-stone-600 ${TARJETA}`}>Sin datos registrados.</p>
      </div>
    );
  }
  const r = await consultarDefinicion(d);
  const frase = lectura(d, r);
  const titulo = d.b ? `${d.a.p.nombre} y ${d.b.p.nombre}` : d.a.p.nombre;
  const hay = r.tipo === "cruce" || (r.tipo === "uno" && r.valores.length > 0) || (r.tipo === "torta" && r.porciones.some((p) => p.valor > 0));
  return (
    <div className="space-y-5">
      {encabezado}
      <FormularioConstructor informe={informe?.id ?? null} limites={d.limites} meses={d.meses} rango={d.rango} clave={d.clave} a={paraFormulario(d.a)} b={d.b && paraFormulario(d.b)} continua={d.continua} agrupar={d.agrupar} calculo={d.calculo} usual={d.b && d.b.p.acumulado !== d.a.p.acumulado ? "Promedio (la lluvia, total)" : nombreCalculo("usual", d.a.p)} separar={d.separar} grafica={d.grafica} graficas={d.graficas} ajuste={d.cruce?.nivel === "ajuste"} />
      <EncabezadoImpreso
        filas={[
          ["Informe", informe?.nombre ?? titulo],
          ["Periodo", intervalo(d.rango.desde, d.rango.hasta)],
          ...[d.a, ...(d.b ? [d.b] : [])].map((x) => [x.p.nombre, `${REDES[x.red].nombre}. ${x.elegidas.length <= 12 ? x.elegidas.map((e) => e.nombre).join(", ") : `${x.elegidas.length} estaciones`}. Fuente: ${REDES[x.red].fuente}.`]),
        ]}
      />
      <AvisoCruce d={d} r={r} />
      {r.tipo !== "sin-cruce" && (
        <section className={`space-y-4 p-4 ${TARJETA}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="text-lg font-semibold text-stone-900">{titulo}</h2>
              <p className="text-sm text-stone-600">
                {GRAFICAS[d.grafica]}, {intervalo(d.rango.desde, d.rango.hasta)}
                {d.b ? "" : ` · ${nombresDe(d.a)}`}
              </p>
            </div>
            {hay && <BotonesDescarga csv={`/api/red-monitoreo/mis-informes?${d.consulta}`} />}
          </div>
          {frase && <Interpretacion lectura={{ ...frase, resultado: mayuscula(frase.resultado) }} />}
          <Dibujo d={d} r={r} />
          {hay && (
            <Plegado titulo="Sustento técnico">
              <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
                {metodo(d, r).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </Plegado>
          )}
        </section>
      )}
      {/* Solo se guarda lo que ya estaba guardado así; lo nuevo se arma en el constructor. */}
      {hay && informe && <GuardarInforme key={informe.id} consulta={d.consulta} informe={informe} />}
    </div>
  );
}
