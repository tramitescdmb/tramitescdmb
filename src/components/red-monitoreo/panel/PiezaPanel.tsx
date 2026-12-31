"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Download, ExternalLink, GripVertical, Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import Papa from "papaparse";
import { Torta } from "@/components/charts/Torta";
import { LineasConstructor } from "@/components/red-monitoreo/LineasConstructor";
import { ApiladasPanel, BarrasPanel, Cartesiana, DispersionPanel, MatrizPanel, MedidorPanel, Minigrafico } from "@/components/red-monitoreo/panel/Graficos";
import { consultaDe, useConjuntos } from "@/components/red-monitoreo/panel/conjuntos";
import { redondo } from "@/components/red-monitoreo/panel/excel";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { EditorTexto, TextoPanel } from "@/components/red-monitoreo/panel/TextoPanel";
import { MapaPanel, type PuntoMapa } from "@/components/red-monitoreo/panel/MapaPanel";
import { diasEntre, nombreConUnidad, type Rango } from "@/lib/red-monitoreo";
import { claveTexto, MAX_LINEAS, sitioDe } from "@/lib/red-monitoreo-constructor";
import { MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { deNombre, fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { apilar, cambio, conUnAnioMas, cruzar, DIMENSIONES, filtrar, matriz, medir, mesesEnteros, nombreMedida, repartir, repartirCategorias, soloEstaciones, unidadMedida, valorDe, type Dimension, type Filtros, type Pieza, type Renglon } from "@/lib/red-monitoreo-panel";
import { calcularMarcas, hayTexto, renglonesDe, textoPlano, usaDatos } from "@/lib/red-monitoreo-panel-texto";
import type { ParametroPanel } from "@/lib/red-monitoreo-panel-datos";

export type Tabla = { columnas: string[]; filas: (string | number | null)[][] };
type Bajada = { por: Dimension | "dia"; filtro: Filtros; texto: string };

const ESTADO = "flex min-h-40 items-center justify-center px-4 py-8 text-center text-sm text-stone-600";
const PASAR: Partial<Record<Dimension, keyof Filtros>> = { anio: "anio", mes: "mes", temporada: "temporada", municipio: "municipio", estacion: "estacion" };

export function tituloPieza(z: Pieza, p?: ParametroPanel, p2?: ParametroPanel): string {
  if (z.titulo) return z.titulo;
  if (z.tipo === "texto") return "Texto";
  if (!p) return "Pieza";
  if (z.tipo === "dispersion") return `${p.nombre} y ${p2?.nombre ?? "otro parámetro"}`;
  if (z.tipo === "medidor") return `${p.nombre}${z.meta !== undefined ? " frente al valor de referencia" : p.limiteAnual === undefined ? "" : " frente al límite anual"}`;
  if (z.tipo === "torta") return p.clases ?? `Categorías de ${deNombre(p)}`;
  if (z.tipo === "apiladas") return `${p.clases ?? `Categorías de ${deNombre(p)}`}${p.clases ? "," : ""} por ${DIMENSIONES[z.por ?? "anio"].toLowerCase()}`;
  const por = z.por ? `, ${z.por === "mes" ? "mes a mes" : `por ${DIMENSIONES[z.por].toLowerCase()}`}` : "";
  return `${nombreMedida(z.medida, p)} de ${deNombre(p)}${por}`;
}

/** La lluvia se suma: la unidad dice en cuánto tiempo. */
function unidadDe(z: Pieza, p: ParametroPanel, por: Dimension | "dia" | undefined) {
  const u = unidadMedida(z.medida, p);
  if (!p.acumulado || (z.medida !== "usual" && z.medida !== "cambio")) return u;
  return z.medida === "usual" && (por === "anio" || (z.tipo === "matriz" && por !== "temporada")) ? `${u} al año` : por === "dia" ? u : `${u} al mes`;
}

const lugarDe = (p: ParametroPanel, n: number) => (p.porMunicipio ? (n === 1 ? "municipio" : "municipios") : n === 1 ? "estación" : "estaciones");

const COLORES = ["#82c9ab", "#e06c0c", "#2a78d6", "#7c3aed", "#be185d", "#78716c"];

function TablaPanel({ columnas, filas }: Tabla) {
  return (
    <Extenso total={plural(filas.length, "fila", "filas")}>
      <table className="w-full text-sm">
        <thead className="bg-stone-50 text-left text-xs text-stone-600">
          <tr>
            {columnas.map((c, i) => (
              <th key={i} scope="col" className="px-2 py-1.5 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {filas.map((f, i) => (
            <tr key={i}>
              {f.map((c, k) => (
                <td key={k} className="px-2 py-1 tabular-nums text-stone-800">
                  {typeof c === "number" ? numero(c) : (c ?? "–")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Extenso>
  );
}

function descargar(nombre: string, { columnas, filas }: Tabla) {
  const celda = (v: string | number | null) => (typeof v === "number" ? String(redondo(v)).replace(".", ",") : v === null ? "" : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
  const texto = "\uFEFF" + Papa.unparse({ fields: columnas, data: filas.map((f) => f.map(celda)) }, { delimiter: ";" });
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60)}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Herramienta({ icono: Icono, texto, ...resto }: { icono: LucideIcon; texto: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={texto} aria-label={texto} className="rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-30" {...resto}>
      <Icono className="h-4 w-4" aria-hidden />
    </button>
  );
}

const ANCHOS = { 1: "lg:col-span-1 print:col-span-1", 2: "lg:col-span-2 print:col-span-2", 3: "lg:col-span-3 print:col-span-3" } as const;

export type AccionPieza = "editar" | "duplicar" | "quitar" | "antes" | "despues";

export function PiezaPanel({ z, parametros, rango, filtros, propios: puestos, elegir, edicion, arrastre, accion, orden, alCalcular, escribir, textoAntes, imprimir }: { z: Pieza; /** Se está preparando el PDF. */ imprimir?: boolean; /** Guarda lo escrito en un bloque de texto. */ escribir: (renglones: Renglon[]) => void; /** Agrega un bloque de texto antes de esta pieza. */ textoAntes?: () => void; parametros: Map<string, ParametroPanel>; rango: Rango; /** Los que le llegan de las demás piezas y de la barra. */ filtros: Filtros; /** Los que puso esta pieza. */ propios: Filtros; elegir: (campo: keyof Filtros, valor: string) => void; edicion: boolean; arrastre: { activa: boolean; destino: boolean; empezar: () => void; pasar: () => void; soltar: () => void; terminar: () => void }; accion: (a: AccionPieza) => void; orden: { primera: boolean; ultima: boolean }; /** Entrega el título y los datos que muestra, para la descarga del tablero. */ alCalcular: (id: string, titulo: string, tabla: Tabla | null) => void }) {
  const p = parametros.get(`${z.red}|${z.parametro}`);
  const p2 = z.parametro2 ? parametros.get(`${z.red2}|${z.parametro2}`) : undefined;
  const [bajadas, setBajadas] = useState<Bajada[]>([]);
  const nivel = bajadas[bajadas.length - 1];
  const por = nivel?.por ?? z.por;
  const mesDias = nivel?.por === "dia" ? nivel.filtro.mes! : null;

  // Al cambiar lo que muestra la pieza se vuelve al primer nivel.
  const forma = `${z.tipo}|${z.red}|${z.parametro}|${z.por}`;
  const [formaVista, setFormaVista] = useState(forma);
  if (forma !== formaVista) {
    setFormaVista(forma);
    setBajadas([]);
  }

  const dias = mesDias ? mesesEnteros({ desde: `${mesDias}-01`, hasta: `${mesDias}-01` }) : undefined;
  const [entero, c2] = useConjuntos([p && (z.tipo !== "texto" || usaDatos(z)) ? consultaDe(p, dias ?? conUnAnioMas(rango), { categorias: z.tipo === "apiladas" || z.tipo === "torta", porDia: dias !== undefined }) : null, p2 ? consultaDe(p2, conUnAnioMas(rango)) : null]);
  const c = useMemo(() => entero && soloEstaciones(entero, z.estaciones), [entero, z.estaciones]);

  // Los filtros llegan en objetos nuevos cada vez: se comparan por su contenido para no recalcular sin necesidad.
  const claveFiltros = JSON.stringify({ ...filtros, ...nivel?.filtro });
  const f = useMemo(() => JSON.parse(claveFiltros) as Filtros, [claveFiltros]);
  const clavePropios = JSON.stringify(puestos);
  const propios = useMemo(() => JSON.parse(clavePropios) as Filtros, [clavePropios]);
  const marcas = useMemo(() => (z.tipo === "texto" && p && c ? calcularMarcas(c, p, rango, f, Boolean(z.estaciones?.length)) : null), [z.tipo, z.estaciones, p, c, rango, f]);
  const cuerpo = useMemo((): { dibujo: ReactNode; tabla: Tabla | null } => {
    const aviso = (t: string) => ({ dibujo: <p className={ESTADO}>{t}</p>, tabla: null });
    if (z.tipo === "texto") {
      const renglones = renglonesDe(z);
      if (!hayTexto(renglones)) return aviso("Este bloque no tiene texto.");
      if (marcas === null && usaDatos(z)) {
        if (!p) return aviso("Este parámetro ya no tiene datos en el SIC.");
        if (c === undefined) return { dibujo: <div role="status" aria-label="Cargando" className="h-20 animate-pulse rounded bg-stone-100" />, tabla: null };
        return aviso("No se pudieron leer los datos. Cambie el periodo o recargue la página.");
      }
      return { dibujo: <TextoPanel renglones={renglones} marcas={marcas} />, tabla: { columnas: ["Texto"], filas: textoPlano(renglones, marcas).filter(Boolean).map((t) => [t]) } };
    }
    if (!p) return aviso("Este parámetro ya no tiene datos en el SIC.");
    if (c === undefined || (p2 && c2 === undefined)) return { dibujo: <div role="status" aria-label="Cargando" className="h-40 animate-pulse rounded bg-stone-100" />, tabla: null };
    if (c === null || (p2 && c2 === null)) return aviso("No se pudieron leer los datos. Cambie el periodo o recargue la página.");
    const o = { p, continua: p.continua, medida: mesDias && z.medida !== "maximo" && z.medida !== "minimo" ? ("usual" as const) : z.medida, filtros: f };
    const unidad = unidadDe(z, p, por);
    const filas = filtrar(c, f, rango);
    if (filas.length === 0 && z.estaciones?.length && filtrar(entero!, f, rango).length) return aviso("Las estaciones elegidas no tienen datos en lo que se muestra. Cámbielas con el lápiz.");
    if (filas.length === 0) return aviso(filtrar(c, {}, rango).length ? "Sin datos en lo que está seleccionado." : `Sin datos en el periodo. Los de este parámetro van del ${fechaTexto(p.disponible.desde)} al ${fechaTexto(p.disponible.hasta)}.`);
    const insuficiente = () => aviso(z.medida === "cambio" ? "No hay meses que se puedan comparar con los del año anterior." : "No hay datos suficientes. Un mes o un año entra con el 75 % de sus días o más.");
    const campo = por && por !== "dia" ? PASAR[por] : undefined;
    const alElegir = campo ? (k: string) => elegir(campo, k) : undefined;
    const elegida = campo && propios[campo];

    if (z.tipo === "cifra") {
      const v = z.medida === "cambio" ? cambio(c, filas, o) : valorDe(filas, o);
      if (!v) return insuficiente();
      const d = z.medida === "usual" ? cambio(c, filas, o) : null;
      const texto = numero(v.valor).replace("-", "−");
      return {
        dibujo: (
          <div>
            <p className="text-3xl font-semibold tracking-tight text-stone-900">
              {texto} <span className="text-base font-normal text-stone-600">{unidad}</span>
            </p>
            <p className="mt-1 text-sm text-stone-600">
              {v.estaciones} {lugarDe(p, v.estaciones)}
            </p>
            {d && <p className="mt-1 text-sm text-stone-800">{Math.abs(d.valor) < Math.abs(v.valor) / 100 ? "Similar a la de los mismos meses del año anterior" : `${numero(Math.abs(d.valor))} ${unidad} ${d.valor > 0 ? "más" : "menos"} que en los mismos meses del año anterior`}</p>}
            {z.medida === "usual" && <Minigrafico puntos={repartir(c, "mes", rango, o)} />}
          </div>
        ),
        tabla: { columnas: ["Medida", unidad], filas: [[nombreMedida(z.medida, p), v.valor]] },
      };
    }
    if (z.tipo === "medidor") {
      const m = medir(c, p, p.continua, rango, f, z.meta);
      if (!m) return z.meta === undefined && p.limiteAnual === undefined && p.max !== 1 ? aviso("Escriba con el lápiz el valor de referencia con el que se compara.") : insuficiente();
      const lugares = `${m.estaciones} ${lugarDe(p, m.estaciones)}`;
      const parte = `${numero((100 * m.valor) / m.tope)} %`;
      const [marca, malo, detalle] =
        z.meta !== undefined ? (["Referencia", p.mejor === "mas" ? "debajo" : p.mejor === "menos" ? "encima" : undefined, `Promedio del periodo en ${lugares}: ${parte} del valor de referencia.`] as const)
        : m.anio ? (["Límite", "encima", `Promedio de ${m.anio} en ${lugares}: ${parte} del límite anual (Resolución 2254 de 2017).`] as const)
        : ([null, undefined, `Promedio del periodo en ${lugares}. ${p.mejor === "mas" ? "Más cerca de 1 es mejor." : "Más cerca de 0 es mejor."}`] as const);
      return { dibujo: <MedidorPanel valor={m.valor} tope={m.tope} unidad={unidad} marca={marca} malo={malo} detalle={detalle} />, tabla: { columnas: ["Año", `Promedio (${unidad})`, marca ?? "Máximo de la escala"], filas: [[m.anio ?? "Periodo", m.valor, m.tope]] } };
    }
    if (z.tipo === "dispersion") {
      if (!p2 || !c2) return aviso("Elija el segundo parámetro.");
      const r = cruzar(c, c2, rango, o, { p: p2, continua: p2.continua, medida: z.medida, filtros: f });
      if (r.pares.length < 3) return aviso("No se pueden cruzar en este periodo: no hay tres meses en que los dos coincidan en la misma estación o municipio. Amplíe el periodo o cambie un parámetro.");
      const donde = r.lugar === "estación" ? ("estacion" as const) : ("municipio" as const);
      const eje = (q: ParametroPanel) => ({ nombre: q.nombre, unidad: unidadDe({ ...z, tipo: "lineas" }, q, "mes") });
      return {
        dibujo: (
          <>
            <DispersionPanel pares={r.pares} x={eje(p)} y={eje(p2)} elegida={propios[donde]} alElegir={(k) => elegir(donde, k)} />
            <p className="mt-1 text-xs font-medium text-stone-800">{r.lugar === "estación" ? "Se pueden cruzar: se midieron en la misma estación y en los mismos meses." : "Se pueden cruzar, con un ajuste: no comparten estación; por esta razón, se comparan por municipio."}</p>
            <p className="mt-1 text-xs text-stone-600">
              Cada punto es un mes en {r.lugar === "estación" ? "una estación" : "un municipio"}. El cambio simultáneo no demuestra una relación de causa.
            </p>
          </>
        ),
        tabla: { columnas: ["Lugar y mes", nombreConUnidad(p), nombreConUnidad(p2)], filas: r.pares.map((x) => [x.etiqueta, x.x, x.y]) },
      };
    }
    if (z.tipo === "apiladas") {
      const barras = apilar(c, (por as Dimension) ?? "anio", rango, f);
      if (!c.categorias || barras.length === 0) return aviso(p.clases ? "Ningún punto con datos tiene objetivo de calidad para este contaminante." : "Este parámetro no tiene categorías oficiales.");
      return { dibujo: <ApiladasPanel barras={barras} categorias={c.categorias} unidad={p.continua ? "días" : "muestras"} elegida={elegida} alElegir={alElegir} />, tabla: { columnas: [DIMENSIONES[(por as Dimension) ?? "anio"], ...c.categorias.map((k) => `${k.nombre} (%)`), "Datos"], filas: barras.map((b) => [b.etiqueta, ...b.partes, b.total]) } };
    }
    if (z.tipo === "torta") {
      const porciones = repartirCategorias(c, f, rango);
      if (porciones.every((x) => x.valor === 0)) return aviso(c.categorias ? "No hay datos para clasificar en lo que está seleccionado." : "Este parámetro no tiene categorías oficiales.");
      return { dibujo: <Torta porciones={porciones} vacio="Sin datos." unidad={p.continua ? "días" : "muestras"} />, tabla: { columnas: ["Categoría", p.continua ? "Días" : "Muestras"], filas: porciones.map((x) => [x.etiqueta, x.valor]) } };
    }
    if (z.tipo === "matriz") {
      const de = (por as Dimension) ?? "temporada";
      const m = matriz(c, de, rango, o);
      if (m.filas.length === 0) return insuficiente();
      const resumen = z.medida === "maximo" ? "Máximo" : z.medida === "minimo" ? "Mínimo" : "Promedio";
      return {
        dibujo: <MatrizPanel rotulo={DIMENSIONES[de]} {...m} resumen={resumen} pie={p.acumulado && de === "temporada" && z.medida === "usual" ? "Total del año" : resumen} unidad={unidad} elegida={elegida} alElegir={alElegir} anioElegido={propios.anio} alElegirAnio={(a) => elegir("anio", a)} />,
        tabla: { columnas: [DIMENSIONES[de], ...m.anios, resumen], filas: m.filas.map((x) => [x.etiqueta, ...x.celdas, x.total]) },
      };
    }
    const reparto: Dimension = por === "dia" ? "mes" : (por ?? "mes");
    if (z.tipo === "lineas" && z.separar && reparto !== "temporada") {
      const sitios = [...new Map(filas.map((x) => [sitioDe(c.estaciones[x.e].id), c.estaciones[x.e].nombre]))].sort((a, b) => a[1].localeCompare(b[1], "es"));
      if (sitios.length > MAX_LINEAS) return aviso(`Son ${sitios.length} estaciones: elija hasta ${MAX_LINEAS} con el lápiz para ver una línea por cada una.`);
      const lineas = sitios.map(([id, nombre], i) => ({ nombre, color: COLORES[i], puntos: repartir(soloEstaciones(c, [id]), reparto, rango, o) }));
      const claves = [...new Set(lineas.flatMap((l) => l.puntos.map((x) => x.clave)))].sort();
      if (claves.length === 0) return insuficiente();
      return {
        dibujo: <LineasConstructor lineas={lineas} unidad={unidad} continua={p.continua} alto={260} />,
        tabla: { columnas: [por === "dia" ? "Día" : DIMENSIONES[reparto], ...lineas.map((l) => `${l.nombre} (${unidad})`)], filas: claves.map((k) => [claveTexto(k), ...lineas.map((l) => l.puntos.find((x) => x.clave === k)?.valor ?? null)]) },
      };
    }
    const puntos = repartir(c, reparto, rango, o);
    if (puntos.length === 0) return insuficiente();
    const tabla: Tabla = { columnas: [por === "dia" ? "Día" : DIMENSIONES[reparto], `${nombreMedida(o.medida, p)} (${unidad})`, p.porMunicipio ? "Municipios" : "Estaciones"], filas: puntos.map((x) => [x.etiqueta, x.valor, x.estaciones]) };
    if (z.tipo === "tabla") {
      // Repartida por estación, la columna de cuántas estaciones entran sobra.
      const sinCuenta = reparto === "estacion" || p.porMunicipio ? { columnas: tabla.columnas.slice(0, 2), filas: tabla.filas.map((x) => x.slice(0, 2)) } : tabla;
      return { dibujo: <TablaPanel {...sinCuenta} />, tabla: sinCuenta };
    }
    const enUnidad = unidad && unidad !== p.codigo ? <p className="-mt-2 mb-2 text-xs text-stone-600">En {unidad}{p.acumulado && z.medida === "usual" && unidad.endsWith("al mes") && reparto !== "mes" ? ", en promedio" : ""}</p> : null;
    if (z.tipo === "barras") return { dibujo: <>{enUnidad}<BarrasPanel puntos={puntos} unidad={unidad} elegida={elegida} alElegir={alElegir} /></>, tabla };
    if (z.tipo === "mapa") {
      const lugar = new Map(c.estaciones.map((e) => [sitioDe(e.id), e]));
      const ubicados = reparto === "municipio" ? [] : puntos.flatMap((x): PuntoMapa[] => (lugar.get(x.clave)?.lat != null && lugar.get(x.clave)?.lon != null ? [{ ...x, lat: lugar.get(x.clave)!.lat!, lon: lugar.get(x.clave)!.lon! }] : []));
      const faltan = reparto === "municipio" ? 0 : puntos.length - ubicados.length;
      return {
        dibujo: (
          <>
            <MapaPanel puntos={ubicados} municipios={reparto === "municipio" ? puntos : null} unidad={unidad} elegida={elegida} alElegir={alElegir} ancho={z.ancho} imprimir={imprimir} />
            {faltan > 0 && <p className="text-xs text-stone-600">{faltan === 1 ? "Una estación no tiene coordenadas" : `${faltan} estaciones no tienen coordenadas`} y no {faltan === 1 ? "sale" : "salen"} en el mapa.</p>}
          </>
        ),
        tabla,
      };
    }
    return { dibujo: <>{enUnidad}<Cartesiana lugares={p.porMunicipio ? ["municipio", "municipios"] : undefined} tipo={z.tipo} puntos={puntos} unidad={unidad} cortar={p.continua && reparto !== "temporada"} elegida={elegida} alElegir={alElegir} /></>, tabla };
  }, [z, p, p2, c, c2, entero, f, rango, por, mesDias, propios, elegir, marcas, imprimir]);

  // Bajar un nivel usa lo que está elegido en la misma pieza.
  const temporal = z.tipo === "lineas" || z.tipo === "areas" || z.tipo === "columnas";
  const bajar: Bajada | null =
    temporal && por === "anio" && propios.anio ? { por: "mes", filtro: { anio: propios.anio }, texto: `Ver los meses de ${propios.anio}` }
    : temporal && por === "mes" && propios.mes && p?.continua && !p.soloMes ? { por: "dia", filtro: { mes: propios.mes }, texto: `Ver los días de ${claveTexto(propios.mes)}` }
    : z.tipo === "barras" && por === "municipio" && propios.municipio && !p?.porMunicipio ? { por: "estacion", filtro: { municipio: propios.municipio }, texto: `Ver las estaciones de ${propios.municipio}` }
    : null;

  const titulo = tituloPieza(z, p, p2);
  const sinTitulo = z.tipo === "texto" && !z.titulo;
  const { tabla } = cuerpo;
  useEffect(() => alCalcular(z.id, titulo, tabla), [alCalcular, z.id, titulo, tabla]);
  const detalle = () => {
    const q = new URLSearchParams({ red: z.red, parametro: z.parametro });
    const mes = f.mes;
    const { desde, hasta } = mes ? mesesEnteros({ desde: `${mes}-01`, hasta: `${mes}-01` }) : f.anio ? { desde: `${f.anio}-01-01`, hasta: `${f.anio}-12-31` } : rango;
    q.set("desde", desde);
    q.set("hasta", hasta);
    if (diasEntre(desde, hasta) <= 366) q.set("agrupar", "dia");
    if (c && (f.estacion || f.municipio || z.estaciones?.length)) for (const e of c.estaciones) if ((!z.estaciones?.length || z.estaciones.includes(sitioDe(e.id))) && (!f.estacion || sitioDe(e.id) === f.estacion) && (!f.municipio || e.municipio === f.municipio)) q.append("estacion", e.id);
    if (p2) for (const [k, v] of [["red2", p2.red], ["parametro2", p2.codigo], ["agrupar", "mes"]]) q.set(k, v);
    return `/red-monitoreo/mis-informes/constructor?${q}`;
  };

  return (
    <article
      id={`pieza-${z.id}`}
      className={`group relative flex min-w-0 flex-col rounded-md border bg-white p-4 print:break-inside-avoid ${ANCHOS[z.ancho]} ${arrastre.activa ? "border-stone-200 opacity-50" : arrastre.destino ? "border-cdmb-600 ring-2 ring-cdmb-600" : "border-stone-200"}`}
      onDragOver={(e) => {
        if (!edicion) return;
        e.preventDefault();
        arrastre.pasar();
      }}
      onDrop={(e) => {
        e.preventDefault();
        arrastre.soltar();
      }}
    >
      {edicion && textoAntes && (
        <button type="button" onClick={textoAntes} aria-label={`Agregar texto antes de: ${titulo}`} className="absolute -top-3.5 left-3 z-10 inline-flex items-center gap-1 rounded-full border border-cdmb-600 bg-white px-2 py-0.5 text-xs font-medium text-cdmb-700 opacity-0 hover:bg-cdmb-50 focus:opacity-100 group-hover:opacity-100 print:hidden [@media(hover:none)]:opacity-100">
          <Plus className="h-3 w-3" aria-hidden />
          Texto aquí
        </button>
      )}
      <header className={`mb-3 flex items-start justify-between gap-2 ${sinTitulo ? (edicion ? "print:hidden" : "hidden") : ""}`}>
        <h2 className="min-w-0 text-sm font-semibold leading-snug text-stone-900">{titulo}</h2>
        <div className="flex flex-none items-center print:hidden">
          {edicion && (
            <>
              <span
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", z.id);
                  arrastre.empezar();
                }}
                onDragEnd={arrastre.terminar}
                title="Arrastre para mover"
                className="hidden cursor-grab p-1 text-stone-500 hover:text-stone-900 lg:block"
              >
                <GripVertical className="h-4 w-4" aria-hidden />
              </span>
              <Herramienta icono={ArrowLeft} texto={`Mover antes: ${titulo}`} disabled={orden.primera} onClick={() => accion("antes")} />
              <Herramienta icono={ArrowRight} texto={`Mover después: ${titulo}`} disabled={orden.ultima} onClick={() => accion("despues")} />
              <Herramienta icono={Copy} texto={`Duplicar: ${titulo}`} onClick={() => accion("duplicar")} />
              <Herramienta icono={Trash2} texto={`Quitar: ${titulo}`} onClick={() => accion("quitar")} />
              <Herramienta icono={Pencil} texto={`Editar: ${titulo}`} onClick={() => accion("editar")} />
            </>
          )}
          {!edicion && cuerpo.tabla && z.tipo !== "texto" && <Herramienta icono={Download} texto={`Descargar CSV: ${titulo}`} onClick={() => descargar(titulo, cuerpo.tabla!)} />}
          {!edicion && p && !p.nota && !p2?.nota && z.tipo !== "texto" && (
            <a href={detalle()} target="_blank" rel="noreferrer" title="Ver el detalle en el constructor" aria-label={`Ver el detalle: ${titulo}`} className="rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900">
              <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          )}
        </div>
      </header>
      {(nivel || bajar) && (
        <div className="mb-2 flex flex-wrap gap-2 text-xs font-medium text-cdmb-700 print:hidden">
          {nivel && (
            <button type="button" onClick={() => setBajadas(bajadas.slice(0, -1))} className="inline-flex items-center gap-1 hover:underline">
              <ArrowUp className="h-3.5 w-3.5" aria-hidden />
              Subir un nivel
            </button>
          )}
          {bajar && (
            <button type="button" onClick={() => setBajadas([...bajadas, bajar])} className="inline-flex items-center gap-1 hover:underline">
              <ArrowDown className="h-3.5 w-3.5" aria-hidden />
              {bajar.texto}
            </button>
          )}
        </div>
      )}
      {nivel && <p className="mb-1 text-xs font-medium text-stone-700">{nivel.filtro.municipio ?? (nivel.filtro.mes ? `${MESES[Number(nivel.filtro.mes.slice(5)) - 1]} de ${nivel.filtro.mes.slice(0, 4)}` : nivel.filtro.anio)}</p>}
      <div className="min-w-0 flex-1">{z.tipo === "texto" && edicion ? <EditorTexto renglones={renglonesDe(z)} marcas={marcas} p={p} cambiar={escribir} /> : cuerpo.dibujo}</div>
      {p?.nota && z.tipo !== "texto" && (
        <details className="group/nota mt-2 text-xs text-stone-600 print:hidden">
          <summary className="cursor-pointer font-medium text-cdmb-800 hover:underline">Cómo se obtiene</summary>
          <p className="mt-1 leading-relaxed">{p.nota}</p>
        </details>
      )}
    </article>
  );
}
