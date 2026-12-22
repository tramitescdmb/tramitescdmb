import type { Geometry } from "geojson";
import Papa from "papaparse";
import { areaPoligonoM2, distanciaM, puntoEnPoligono } from "@/lib/negocios-verdes-medir";
import { REDES, type Red } from "@/lib/red-monitoreo";
import type { RelacionCapa } from "@/lib/red-monitoreo-visor-capas";
import { numero } from "@/lib/red-monitoreo-estadistica";

/** Reglas del visor que no dependen de la base ni del mapa: geometría de los ríos, símbolos, descargas y reporte. */

export type Categoria = { nombre: string; rango?: string; fondo: string; texto: string };
export type PuntoVisor = {
  id: string;
  red: Red;
  codigo: string;
  nombre: string;
  municipio: string;
  lat: number;
  lon: number;
  valor: number;
  texto: string;
  /** Qué es la cifra, con su unidad: «ICA7 (mediana)», «pH (último muestreo)». */
  indicador: string;
  categoria: Categoria | null;
  fecha: string;
  /** Con dato en menos del 75 % de los días: la cifra no representa el periodo. */
  incompleto: boolean;
  detalle: [string, string][];
  serie: { etiqueta: string; valor: number; color: string }[];
  tituloSerie: string;
};
export type TramoRio = { hasta: string; rio: string; trazo: [number, number][] };

export const COLOR_LLUVIA = "#1d6fb8";
const RAMPAS = {
  MDC: ["#edf8fb", "#b3cde3", "#8c96c6", "#8856a7", "#6e016b"],
  RHC: ["#ffffd4", "#fed98e", "#fe9929", "#d95f0e", "#993404"],
};
export const COLOR_SERIE = { MDC: "#8856a7", RHC: "#d95f0e" };

/** Para los datos sin categorías oficiales: hasta cinco rangos con igual número de valores, de claro a oscuro. */
export function escalaDe(red: "MDC" | "RHC", valores: number[]): (v: number) => Categoria {
  const distintos = [...new Map([...valores].sort((a, b) => a - b).map((v) => [numero(v), v])).values()];
  const n = Math.min(5, distintos.length);
  const grupos = Array.from({ length: n }, (_, i) => distintos.slice(Math.round((i * distintos.length) / n), Math.round(((i + 1) * distintos.length) / n)));
  const clases = grupos.map((g, i): Categoria & { max: number } => {
    const tono = n === 1 ? 2 : Math.round((i * 4) / (n - 1));
    return { nombre: g.length > 1 ? `${numero(g[0])} a ${numero(g[g.length - 1])}` : numero(g[0]), max: g[g.length - 1], fondo: RAMPAS[red][tono], texto: tono > 2 ? "#ffffff" : "#000000" };
  });
  return (v) => clases.find((c) => v <= c.max) ?? clases[clases.length - 1];
}

/** Categorías que tienen puntos, de menor a mayor valor. */
export function categoriasPresentes(puntos: PuntoVisor[]): { categoria: Categoria; n: number }[] {
  const grupos = Map.groupBy([...puntos].sort((a, b) => a.valor - b.valor).filter((p) => p.categoria), (p) => p.categoria!.nombre);
  return [...grupos.values()].map((ps) => ({ categoria: ps[0].categoria!, n: ps.length }));
}

type Par = [number, number];
/** Una zona dibujada, un polígono de una capa o el círculo alrededor de un punto. En cada polígono, el primer anillo es el borde y los demás son huecos. */
export type Zona = { nombre: string | null; poligonos: Par[][][] };

export function poligonosDe(g: Geometry | null): Par[][][] {
  const anillos = (p: number[][][]) => p.map((a) => a.map(([lon, lat]): Par => [lat, lon]));
  return g?.type === "Polygon" ? [anillos(g.coordinates)] : g?.type === "MultiPolygon" ? g.coordinates.map(anillos) : [];
}
export const enZona = ({ poligonos }: Zona, p: Par) => poligonos.some(([borde, ...huecos]) => puntoEnPoligono(p, borde) && !huecos.some((h) => puntoEnPoligono(p, h)));
export const areaZona = ({ poligonos }: Zona) => poligonos.reduce((s, [borde, ...huecos]) => s + areaPoligonoM2(borde) - huecos.reduce((t, h) => t + areaPoligonoM2(h), 0), 0);
export const perimetroZona = ({ poligonos }: Zona) => poligonos.reduce((s, [borde]) => s + borde.reduce((t, v, i) => t + distanciaM(v, borde[(i + 1) % borde.length]), 0), 0);

export function circulo([lat, lon]: Par, radio: number): Par[] {
  const k = Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: 72 }, (_, i) => {
    const a = (i * Math.PI) / 36;
    return [lat + (radio / METROS_GRADO) * Math.sin(a), lon + (radio / (METROS_GRADO * k)) * Math.cos(a)];
  });
}

const METROS_GRADO = 111_320;
const plano = ([lat, lon]: Par, lat0: number): Par => [lon * METROS_GRADO * Math.cos((lat0 * Math.PI) / 180), lat * METROS_GRADO];

/** Un punto más lejos que esto del trazo del río no se ubica sobre él. */
const DISTANCIA_MAXIMA = 1500;

/** Posición de un punto sobre una línea: distancia recorrida desde el inicio y punto proyectado. */
export function proyectar(linea: Par[], p: Par): { avance: number; distancia: number; indice: number; lugar: Par } {
  const lat0 = p[0];
  const [px, py] = plano(p, lat0);
  let mejor = { avance: 0, distancia: Infinity, indice: 0, lugar: linea[0] };
  let recorrido = 0;
  for (let i = 1; i < linea.length; i++) {
    const [ax, ay] = plano(linea[i - 1], lat0);
    const [bx, by] = plano(linea[i], lat0);
    const largo = Math.hypot(bx - ax, by - ay);
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / largo ** 2));
    const distancia = Math.hypot(ax + t * (bx - ax) - px, ay + t * (by - ay) - py);
    if (distancia < mejor.distancia) mejor = { avance: recorrido + t * largo, distancia, indice: i - 1, lugar: [linea[i - 1][0] + t * (linea[i][0] - linea[i - 1][0]), linea[i - 1][1] + t * (linea[i][1] - linea[i - 1][1])] };
    recorrido += largo;
  }
  return mejor;
}

/**
 * Parte el trazo de un río entre puntos de monitoreo consecutivos, dados de aguas arriba a aguas abajo.
 * Cada tramo lleva el resultado del punto donde termina, que es el que recibe lo que ocurre en él.
 */
export function tramosDeRio(rio: string, lineas: Par[][], puntos: { id: string; lat: number; lon: number }[]): TramoRio[] {
  return lineas.flatMap((linea) => {
    const sobre = puntos.map((p) => ({ id: p.id, ...proyectar(linea, [p.lat, p.lon]) })).filter((p) => p.distancia <= DISTANCIA_MAXIMA);
    if (sobre.length < 2) return [];
    const sentido = Math.sign(sobre[sobre.length - 1].avance - sobre[0].avance);
    const salida: TramoRio[] = [];
    let previo = sobre[0];
    for (const p of sobre.slice(1)) {
      // Un punto que queda aguas arriba del anterior está sobre un afluente o mal ubicado: no parte el río.
      if (Math.sign(p.avance - previo.avance) !== sentido) continue;
      const [a, b] = sentido > 0 ? [previo, p] : [p, previo];
      const trazo = [a.lugar, ...linea.slice(a.indice + 1, b.indice + 1), b.lugar];
      salida.push({ hasta: p.id, rio, trazo: sentido > 0 ? trazo : trazo.reverse() });
      previo = p;
    }
    return salida;
  });
}

/** Radio del círculo de lluvia: el área, y no el radio, es proporcional a los milímetros. */
export const radioLluvia = (mm: number, maximo: number) => 4 + 13 * Math.sqrt(maximo > 0 ? Math.max(0, mm) / maximo : 0);

/** Una estación automática del aire también está en Hidrometeorología, con el código precedido de «A». */
export const esAutomatica = (p: { id: string }) => p.id.startsWith("RHC:A");

export type FiltroVisor = { redes: Red[]; municipio: string; q: string };
const normal = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function filtrarVisor<T extends Pick<PuntoVisor, "red" | "municipio" | "codigo" | "nombre">>(puntos: T[], f: FiltroVisor): T[] {
  const q = normal(f.q);
  return puntos.filter((p) => f.redes.includes(p.red) && (!f.municipio || p.municipio === f.municipio) && (!q || normal(`${p.codigo} ${p.nombre}`).includes(q)));
}

export const contar = (claves: string[]) => [...Map.groupBy(claves, (c) => c)].map(([clave, xs]) => ({ clave, n: xs.length }));

const seguro = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
const decimal = (n: number) => String(Math.round(n * 1e5) / 1e5).replace(".", ",");

/** Valor de cada punto en las capas encendidas, por nombre de columna. */
export type ColumnaCapa = { nombre: string; de: (p: PuntoVisor) => string };

export function csvVisor(puntos: PuntoVisor[], periodo: { desde: string; hasta: string }, capas: ColumnaCapa[] = []): string {
  const fields = ["red", "codigo", "nombre", "municipio", "latitud", "longitud", "indicador", "valor", "categoria", "ultimo_dato", "representa_el_periodo", "desde", "hasta", ...capas.map((c) => c.nombre)];
  const data = puntos.map((p) => [REDES[p.red].nombre, seguro(p.codigo), seguro(p.nombre), p.municipio, decimal(p.lat), decimal(p.lon), p.indicador, decimal(p.valor), p.categoria?.nombre ?? "", p.fecha, p.incompleto ? "NO" : "SI", periodo.desde, periodo.hasta, ...capas.map((c) => c.de(p))]);
  return "\uFEFF" + Papa.unparse({ fields, data }, { delimiter: ";" });
}

export function geoJsonVisor(puntos: PuntoVisor[], periodo: { desde: string; hasta: string }, zona: Zona | null = null, capas: ColumnaCapa[] = []): string {
  const features: unknown[] = puntos.map((p) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    properties: { red: REDES[p.red].nombre, codigo: p.codigo, nombre: p.nombre, municipio: p.municipio, indicador: p.indicador, valor: p.valor, categoria: p.categoria?.nombre ?? null, ultimo_dato: p.fecha, representa_el_periodo: !p.incompleto, ...periodo, ...Object.fromEntries(capas.map((c) => [c.nombre, c.de(p) || null])) },
  }));
  if (zona)
    features.unshift({
      type: "Feature",
      geometry: { type: "MultiPolygon", coordinates: zona.poligonos.map((p) => p.map((a) => [...a, a[0]].map(([lat, lon]) => [lon, lat]))) },
      properties: { tipo: "zona consultada", nombre: zona.nombre },
    });
  return JSON.stringify({ type: "FeatureCollection", features });
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type Limite = { nombre: string; anillos: Par[][] };
const ANCHO = 720;
const MARGEN = 14;

/** Mapa del reporte en SVG: no depende de servicios externos y se imprime con nitidez. */
export function svgMapa({ limites, tramos, puntos, zona = null, capas = [] }: { limites: Limite[]; tramos: TramoRio[]; puntos: PuntoVisor[]; zona?: Zona | null; capas?: RelacionCapa[] }): string {
  const encuadre: Par[] = zona ? [...zona.poligonos.flatMap((p) => p[0]), ...puntos.map((p): Par => [p.lat, p.lon])] : limites.length ? limites.flatMap((l) => l.anillos.flat()) : puntos.map((p): Par => [p.lat, p.lon]);
  if (encuadre.length === 0) return "";
  const lats = encuadre.map((p) => p[0]);
  const lons = encuadre.map((p) => p[1]);
  const [sur, norte, oeste, este] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const k = Math.cos((((sur + norte) / 2) * Math.PI) / 180);
  const escala = Math.min((ANCHO - 2 * MARGEN) / Math.max((este - oeste) * k, 1e-4), 760 / Math.max(norte - sur, 1e-4));
  const alto = Math.round((norte - sur) * escala + 2 * MARGEN);
  const izquierda = (ANCHO - (este - oeste) * k * escala) / 2;
  const xy = ([lat, lon]: Par) => [Math.round((izquierda + (lon - oeste) * k * escala) * 10) / 10, Math.round((MARGEN + (norte - lat) * escala) * 10) / 10];
  const linea = (ps: Par[], cerrar = false) => `M${ps.map((p) => xy(p).join(",")).join("L")}${cerrar ? "Z" : ""}`;
  const color = new Map(puntos.map((p) => [p.id, p.categoria?.fondo]));
  const maximo = Math.max(0, ...puntos.filter((p) => p.red === "RHC").map((p) => p.valor));
  const orden: Red[] = ["RHC", "MDC", "AIRE"];
  const dibujo = ({ capa, formas }: RelacionCapa) => {
    // Lo que queda por fuera del encuadre solo agranda el archivo.
    const visibles = formas.filter(({ caja: [s, o, n, e] }) => s <= norte && n >= sur && o <= este && e >= oeste);
    const d = visibles.map((f) => (f.linea ? linea(f.linea) : f.poligonos.flatMap((p) => p.map((a) => linea(a, true))).join(""))).join("");
    return `<path d="${d}" fill="${capa.color}" fill-rule="evenodd" fill-opacity="${capa.soloContorno || capa.id === "hidro" ? 0 : 0.2}" stroke="${capa.color}" stroke-width=".8"/>`;
  };
  const simbolo = (p: PuntoVisor) => {
    const [x, y] = xy([p.lat, p.lon]);
    if (p.red === "RHC" && !p.categoria) return `<circle cx="${x}" cy="${y}" r="${(radioLluvia(p.valor, maximo) * 0.7).toFixed(1)}" fill="${COLOR_LLUVIA}" fill-opacity="${p.incompleto ? 0 : 0.35}" stroke="${COLOR_LLUVIA}"${p.incompleto ? ' stroke-dasharray="2 2"' : ""}/>`;
    if (p.red !== "AIRE") return `<circle cx="${x}" cy="${y}" r="${p.red === "MDC" ? 4 : 6}" fill="${p.categoria!.fondo}" stroke="#292524" stroke-width=".8"/>`;
    return `<circle cx="${x}" cy="${y}" r="11" fill="${p.categoria!.fondo}" stroke="#292524"/><text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="10" font-weight="700" fill="${p.categoria!.texto}">${esc(p.texto)}</text>`;
  };
  return `<svg viewBox="0 0 ${ANCHO} ${alto}" role="img" aria-label="Mapa de los puntos del reporte" font-family="Segoe UI,Roboto,Arial,sans-serif"><clipPath id="marco"><rect width="${ANCHO}" height="${alto}"/></clipPath><rect width="${ANCHO}" height="${alto}" fill="#f7f8f6"/><g clip-path="url(#marco)">${limites
    .map((l) => `<path d="${l.anillos.map((a) => linea(a, true)).join("")}" fill="#ffffff" stroke="#6b8f82" stroke-width="1"/>`)
    .join("")}${capas.map(dibujo).join("")}${limites
    .map((l) => {
      const a = l.anillos.reduce((m, x) => (x.length > m.length ? x : m));
      const [xs, ys] = [a.map((p) => xy(p)[0]), a.map((p) => xy(p)[1])];
      return `<text x="${(Math.min(...xs) + Math.max(...xs)) / 2}" y="${(Math.min(...ys) + Math.max(...ys)) / 2}" text-anchor="middle" font-size="10" fill="#57736a">${esc(l.nombre)}</text>`;
    })
    .join("")}${tramos
    .filter((t) => color.get(t.hasta))
    .map((t) => `<path d="${linea(t.trazo)}" fill="none" stroke="#44403c" stroke-width="4.6" stroke-linecap="round"/><path d="${linea(t.trazo)}" fill="none" stroke="${color.get(t.hasta)}" stroke-width="3.2" stroke-linecap="round"/>`)
    .join("")}${zona ? `<path d="${zona.poligonos.flatMap((p) => p.map((a) => linea(a, true))).join("")}" fill-rule="evenodd" fill="#ff8623" fill-opacity=".1" stroke="#d9660b" stroke-width="1.6" stroke-dasharray="6 4"/>` : ""}${orden.flatMap((r) => puntos.filter((p) => p.red === r).map(simbolo)).join("")}</g><rect x=".5" y=".5" width="${ANCHO - 1}" height="${alto - 1}" fill="none" stroke="#c9cfc9"/></svg>`;
}

export type DatosReporte = { titulo: string; periodo: string; filtros: [string, string][]; puntos: PuntoVisor[]; tramos: TramoRio[]; limites: Limite[]; zona?: Zona | null; area?: string; perimetro?: string; capas?: RelacionCapa[]; generado: string };

/** Reporte imprimible de lo que está en el mapa o de la zona dibujada. */
export function htmlReporteVisor(d: DatosReporte): string {
  const redes = (Object.keys(REDES) as Red[]).filter((r) => d.puntos.some((p) => p.red === r));
  const muestra = (c: Categoria) => `<span class="cat" style="background:${c.fondo};color:${c.texto}">${esc(c.nombre)}</span>`;
  const seccion = (r: Red) => {
    const ps = d.puntos.filter((p) => p.red === r);
    const conteo = categoriasPresentes(ps).map(({ categoria, n }) => `<li>${muestra(categoria)} ${n} de ${ps.length}</li>`);
    const indicador = ps[0].indicador;
    const columnas = ps[0].detalle.map(([k]) => k);
    return `<section><h2>${esc(REDES[r].nombre)}: ${esc(indicador)}</h2>${conteo.length ? `<ul class="conteo">${conteo.join("")}</ul>` : ""}<table><thead><tr><th>${r === "MDC" ? "Punto" : "Estación"}</th><th>Municipio</th><th class="n">${esc(indicador)}</th>${ps[0].categoria ? "<th>Categoría</th>" : ""}${columnas.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${ps
      .map((p) => `<tr><td>${esc(p.red === "MDC" && !p.nombre.includes(p.codigo) ? `${p.codigo} ${p.nombre}` : p.nombre)}</td><td>${esc(p.municipio)}</td><td class="n"><b>${esc(p.texto)}</b></td>${p.categoria ? `<td>${muestra(p.categoria)}</td>` : ""}${columnas.map((c) => `<td>${esc(p.detalle.find(([k]) => k === c)?.[1] ?? "")}</td>`).join("")}</tr>`)
      .join("")}</tbody></table>${ps.some((p) => p.incompleto) ? `<p class="nota">El círculo punteado indica una estación con dato en menos del 75 % de los días: su cifra no representa el periodo.</p>` : ""}</section>`;
  };
  const capas = d.capas ?? [];
  const nombreDe = (p: PuntoVisor) => (p.red === "MDC" ? p.codigo : p.nombre);
  const relacion = ({ capa, grupos, sinPuntos, fuera }: RelacionCapa) => {
    const rio = capa.id === "hidro";
    const con = d.puntos.length - fuera;
    const resumen = rio ? `${con} de ${d.puntos.length} puntos están a 500 m o menos de un cauce o cuerpo de agua con nombre.` : `${con} de ${d.puntos.length} puntos están dentro de esta capa.`;
    const libres = sinPuntos.length === 0 ? "" : `<p class="nota">Sin puntos de monitoreo${d.zona ? " en la parte que cae en la zona" : ""}: ${capa.id === "veredas" ? `${sinPuntos.length} veredas` : esc(sinPuntos.join("; "))}.</p>`;
    const filas = grupos.map(
      (g) => `<tr><td>${esc(g.nombre)}${g.tipo ? `<br><span class="nota">${esc(g.tipo)}</span>` : ""}</td><td class="n">${g.puntos.length}</td><td class="puntos">${redes
        .flatMap((r) => {
          const ps = g.puntos.filter((p) => p.red === r);
          return ps.length ? [`<p><b>${esc(ps[0].indicador)}.</b> ${ps.map((p) => `<span>${p.categoria ? `<i style="background:${p.categoria.fondo}"></i>` : ""}${esc(nombreDe(p))}: ${esc(p.texto)}</span>`).join("; ")}</p>`] : [];
        })
        .join("")}</td></tr>`,
    );
    return `<section><h2><i style="background:${capa.color}"></i>${esc(capa.etiqueta)} (${esc(capa.fuente)})</h2><p class="resumen">${resumen}</p>${filas.length ? `<table class="capa"><thead><tr><th>${rio ? "Cauce o cuerpo de agua" : "Nombre"}</th><th class="n">Puntos</th><th>Resultados</th></tr></thead><tbody>${filas.join("")}</tbody></table>` : ""}${libres}</section>`;
  };
  const datos: [string, string][] = [["Periodo", d.periodo], ...d.filtros, ...(d.zona?.nombre ? [["Zona", d.zona.nombre] as [string, string]] : []), ...(d.area ? [["Área de la zona", d.area] as [string, string]] : []), ...(d.perimetro ? [["Perímetro", d.perimetro] as [string, string]] : []), ["Puntos", redes.map((r) => `${REDES[r].nombre}: ${d.puntos.filter((p) => p.red === r).length}`).join(". ")], ...(capas.length ? [["Capas", capas.map((c) => c.capa.etiqueta).join("; ")] as [string, string]] : []), ["Generado", d.generado]];
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(d.titulo)}</title><style>
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:13px/1.45 "Segoe UI",Roboto,Arial,sans-serif;color:#1c1917;max-width:820px;margin:24px auto;padding:0 16px}
header{border-bottom:3px solid #038f67;padding-bottom:8px;margin-bottom:12px}h1{font-size:20px;margin:0}header p{margin:2px 0 0;color:#57534e}
dl{display:grid;grid-template-columns:auto 1fr;gap:2px 16px;margin:0 0 12px}dt{color:#78716c}dd{margin:0}
svg{display:block;width:auto;max-width:100%;height:auto;max-height:165mm;margin:0 auto}h2,.conteo{break-after:avoid}h2{font-size:15px;margin:20px 0 6px}
.conteo{list-style:none;display:flex;flex-wrap:wrap;gap:4px 14px;padding:0;margin:0 0 8px}.cat{border-radius:3px;padding:1px 7px;font-size:11.5px;white-space:nowrap}
table{border-collapse:collapse;width:100%;font-size:11.5px}th,td{border-bottom:1px solid #e7e5e4;padding:4px 7px;text-align:left;vertical-align:top}thead{display:table-header-group}th{color:#57534e;font-weight:600;border-bottom-color:#a8a29e}.n{text-align:right;white-space:nowrap}table:not(.capa) td:nth-last-child(-n+2){white-space:nowrap}tr{break-inside:avoid}
.capa td:first-child{width:32%}.puntos p{margin:0 0 3px}.puntos span{white-space:nowrap}.resumen{margin:0 0 6px;break-after:avoid}.leyenda{list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:2px 14px;padding:0;margin:6px 0 0;font-size:11px}i{display:inline-block;width:9px;height:9px;border:1px solid #57534e;margin-right:4px}
.nota,footer{color:#78716c;font-size:11px}footer{margin-top:22px;border-top:1px solid #d6d3d1;padding-top:8px}
button{padding:8px 16px;background:#038f67;color:#fff;border:0;border-radius:6px;font:inherit;cursor:pointer;margin-bottom:12px}@media print{button{display:none}body{margin:0;max-width:none;padding:0}}@page{size:letter;margin:12mm}
</style></head><body><header><h1>${esc(d.titulo)}</h1><p>Red de monitoreo. Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga, CDMB</p></header><button onclick="window.print()">Imprimir o guardar como PDF</button><dl>${datos.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>${svgMapa(d)}${capas.length ? `<ul class="leyenda">${capas.map(({ capa }) => `<li><i style="background:${capa.color}"></i>${esc(capa.etiqueta)}</li>`).join("")}</ul>` : ""}${capas.map(relacion).join("")}${redes.map(seccion).join("")}<footer>Fuentes: ${redes.map((r) => esc(REDES[r].fuente)).join("; ")}.${capas.length ? ` Capas: ${esc([...new Set(capas.map((c) => c.capa.fuente))].join(", "))}, recortadas a la jurisdicción.` : ""} Límites municipales: OpenStreetMap. Ríos: IDEAM. El color de cada tramo de río corresponde al dato del punto de monitoreo donde termina el tramo.</footer></body></html>`;
}
