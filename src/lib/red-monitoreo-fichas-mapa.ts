import { textoDistancia, type Cercano } from "@/lib/red-monitoreo-cruce";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import type { Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { frenteAlObjetivo } from "@/lib/red-monitoreo-rios";
import { motivo, NIVELES, type PuntoZona } from "@/lib/red-monitoreo-zonas";

/** Lo que sale al tocar algo en el mapa de Panorama: un municipio, un punto o un trámite. */
export type Ficha = { titulo: string; clase: string; color?: { fondo: string; texto: string; nombre: string }; filas: [rotulo: string, valor: string][]; enlace?: { ruta: string; texto: string } };

const PUNTO = "Punto donde la CDMB toma muestras de agua";
const consulta = (red: "AIRE" | "MDC", id: string, parametro: string) => ({ ruta: `/red-monitoreo?${new URLSearchParams({ red, parametro, estacion: id, periodo: "todo" })}`, texto: red === "AIRE" ? "Ver sus mediciones" : "Ver sus muestras" });
const cumple = ({ cumplen, evaluados }: Pick<Prioridad, "cumplen" | "evaluados">) => `${cumplen.toLocaleString("es-CO")} de ${plural(evaluados, "resultado", "resultados")} (${Math.floor((cumplen / evaluados) * 100)} %)`;
const alejado = (p: NonNullable<Prioridad["peor"]>) => frenteAlObjetivo({ ...p, valor: numero(p.valor) }, p.veces);

export function fichaPunto(p: PuntoPanorama, objetivos: Prioridad | undefined): Ficha {
  const color = { ...p.categoria };
  if (p.red === "AIRE") return { titulo: p.nombre, clase: "Estación de calidad del aire", color, filas: [["Índice de calidad del aire (ICA)", p.valor], ["PM2.5", `${numero(Math.round(p.medido * 10) / 10)} µg/m³`], ["Último dato", fechaTexto(p.fecha)]], enlace: consulta("AIRE", p.id, "PM25") };
  const { carga } = p;
  return {
    titulo: p.nombre.includes(p.codigo) ? p.nombre : `${p.codigo}, ${p.nombre}`,
    clase: PUNTO,
    color,
    filas: [
      ...(p.valor === "–" ? [] : [[p.rotulo ?? "Índice de calidad del agua (ICA7)", p.valor] as [string, string]]),
      ...(objetivos ? [["Cumple el objetivo de calidad", cumple(objetivos)] as [string, string]] : []),
      ...(objetivos?.peor ? [["Lo más alejado del objetivo", alejado(objetivos.peor)] as [string, string]] : []),
      ...(carga ? [["Carga contaminante", `${carga.menorQue ? "menos de " : ""}${kilos(carga.kg)} kg/día de DBO5${carga.admite === null ? "" : `; máxima, ${kilos(carga.admite)}`}`] as [string, string]] : []),
      ...(p.fecha ? [["Última muestra", fechaTexto(p.fecha)] as [string, string]] : []),
    ],
    enlace: consulta("MDC", p.id, "ICA7"),
  };
}

/** Un punto dentro de una zona por visitar: qué es, por qué tiene ese color y qué incumple. */
export const fichaPuntoZona = (p: PuntoZona): Ficha => ({
  titulo: `${p.codigo}, ${p.corriente}`,
  clase: PUNTO,
  color: { ...NIVELES[p.nivel], nombre: `Prioridad ${NIVELES[p.nivel].nombre.toLowerCase()}` },
  filas: [
    ...(p.exceso > 0 ? [["Motivo", motivo(p)] as [string, string]] : []),
    ["Cumple el objetivo de calidad", cumple(p)],
    ...(p.peor ? [["Lo más alejado del objetivo", alejado(p.peor)] as [string, string]] : []),
    ...(p.vereda ? [["Vereda", p.vereda] as [string, string]] : []),
    ...(p.fecha ? [["Muestra con exceso", fechaTexto(p.fecha)] as [string, string]] : []),
  ],
  enlace: consulta("MDC", p.id, "ICA7"),
});

/** El rótulo fijo junto al punto: el código solo no dice nada. */
export const rotuloPuntoZona = (p: PuntoZona) => `${p.codigo}: ${p.exceso > 0 ? "exceso de carga" : `${p.cumplen === 1 ? "cumple" : "cumplen"} ${p.cumplen} de ${p.evaluados}`}`;

export const fichaTramite = (t: Cercano): Ficha => ({
  titulo: t.tipo,
  clase: "Trámite ambiental con resolución de fondo",
  filas: [["Número", t.numero], ...(t.fecha ? [["Fecha", t.fecha] as [string, string]] : []), ...(t.estado ? [["Estado", t.estado] as [string, string]] : []), ...(t.vereda ? [["Vereda", t.vereda] as [string, string]] : []), ["Distancia al punto", textoDistancia(t.metros)]],
  enlace: { ruta: t.enlace, texto: "Abrir el expediente" },
});

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** La ficha como HTML para el globo del mapa. Todo el texto va escapado. */
export const htmlFicha = ({ titulo, clase, color, filas, enlace }: Ficha) =>
  `<div class="ficha-mapa"><strong>${esc(titulo)}</strong><span>${esc(clase)}</span>${color ? `<mark style="background:${esc(color.fondo)};color:${esc(color.texto)}">${esc(color.nombre)}</mark>` : ""}<dl>${filas.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(x)}</dd>`).join("")}</dl>${enlace ? `<a href="${esc(enlace.ruta)}" target="_blank" rel="noopener">${esc(enlace.texto)}</a>` : ""}</div>`;
