import type { DatoPanel } from "@/components/red-monitoreo/PanoramaVista";
import type { FilaMunicipio, Panorama } from "@/lib/red-monitoreo-panorama";
import { CATEGORIAS_AGUA, categoriaAgua, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { claseAgua, VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";
import { nombreMes } from "@/lib/red-monitoreo-satelite-calculos";

const entero = (n: number) => Math.round(n).toLocaleString("es-CO");
const parte = (a: number, b: number) => Math.floor((a / b) * 100);
export const cambioLluvia = ({ mm, normal }: { mm: number; normal: number }) => {
  const c = Math.round((mm / normal - 1) * 100);
  return c === 0 ? "igual a lo normal" : `${Math.abs(c)} % ${c > 0 ? "por encima" : "por debajo"} de lo normal`;
};

/** Toda la jurisdicción como una fila más: suma lo que se cuenta y toma lo más alto del aire. */
export function totalJurisdiccion(p: Panorama): FilaMunicipio {
  const suma = (de: (f: FilaMunicipio) => number) => p.municipios.reduce((t, f) => t + de(f), 0);
  const conAire = p.municipios.flatMap((f) => (f.aire ? [f.aire] : []));
  const mayor = conAire.length ? conAire.reduce((a, b) => (b.ica > a.ica ? b : a)) : null;
  const conAgua = p.municipios.flatMap((f) => (f.agua ? [f.agua] : []));
  return {
    municipio: "",
    hectareas: suma((f) => f.hectareas),
    paramo: suma((f) => f.paramo),
    protegida: suma((f) => f.protegida),
    baja: Math.min(...p.municipios.map((f) => f.baja)),
    alta: Math.max(...p.municipios.map((f) => f.alta)),
    aire: mayor && { ...mayor, estaciones: conAire.reduce((t, a) => t + a.estaciones, 0), sobre: conAire.reduce((t, a) => t + a.sobre, 0) },
    agua: p.medianaAgua !== null ? { mediana: p.medianaAgua, categoria: CATEGORIAS_AGUA[categoriaAgua(p.medianaAgua)], puntos: conAgua.reduce((t, a) => t + a.puntos, 0), cumplen: conAgua.reduce((t, a) => t + a.cumplen, 0), evaluados: conAgua.reduce((t, a) => t + a.evaluados, 0) } : null,
    lluvia: p.lluviaTotal,
    incendios: p.focos.length,
  };
}

/** Las cinco cifras del panel, iguales para la jurisdicción y para cada municipio. */
export function cifrasPanel(p: Panorama, f: FilaMunicipio): DatoPanel[] {
  const total = f.municipio === "";
  const color = (c: { fondo: string } | null | undefined) => (c ? { fondo: c.fondo, texto: "#000000" } : undefined);
  return [
    f.aire
      ? { icono: "Calidad del aire", rotulo: "Calidad del aire, PM2.5", valor: `${f.aire.ica} · ${f.aire.categoria.nombre}`, color: f.aire.categoria, detalle: `ICA más alto de ${plural(f.aire.estaciones, "estación", "estaciones")}, último día válido. ${f.aire.sobre ? plural(f.aire.sobre, "día", "días") : "Ningún día"} sobre el límite en el último año con datos.` }
      : { icono: "Calidad del aire", rotulo: "Calidad del aire, PM2.5", valor: "Sin estación", detalle: `El SVCA no tiene estación con datos recientes en ${total ? "la jurisdicción" : "el municipio"}.` },
    f.agua?.evaluados
      ? { icono: "Corrientes hídricas", rotulo: "Objetivos de calidad del agua", valor: `${parte(f.agua.cumplen, f.agua.evaluados)} %`, color: color(claseAgua(f.agua.cumplen / f.agua.evaluados)), detalle: `${entero(f.agua.cumplen)} de ${entero(f.agua.evaluados)} resultados cumplen, en ${plural(f.agua.puntos, "punto", "puntos")} de monitoreo.` }
      : f.agua
        ? { icono: "Corrientes hídricas", rotulo: "Calidad del agua, ICA7", valor: `${textoIca7(f.agua.mediana)} · ${f.agua.categoria.nombre}`, color: f.agua.categoria, detalle: `Valor central de ${plural(f.agua.puntos, "punto", "puntos")}. Sus corrientes no tienen objetivos de calidad cargados.` }
        : { icono: "Corrientes hídricas", rotulo: "Calidad del agua", valor: "Sin muestras", detalle: "Ningún punto con muestra en los dos últimos años con datos." },
    f.lluvia
      ? { icono: "Lluvia", rotulo: `Lluvia, ${nombreMes(p.mesLluvia!)}`, valor: `${entero(f.lluvia.mm)} mm`, color: color(VISTAS_RELIEVE.lluvia.de!(f)), detalle: `${cambioLluvia(f.lluvia)[0].toUpperCase()}${cambioLluvia(f.lluvia).slice(1)} (${entero(f.lluvia.normal)} mm). Estimación por satélite, NASA IMERG.` }
      : { icono: "Lluvia", rotulo: "Lluvia", valor: "Sin respuesta", detalle: "La NASA no respondió la consulta." },
    { icono: "Incendios y calidad del aire", rotulo: "Puntos de incendio", valor: entero(f.incendios), color: total ? { fondo: "#f6b26b", texto: "#000000" } : color(VISTAS_RELIEVE.incendios.de!(f)), detalle: `Detectados por satélite del ${fechaTexto(p.rangoIncendios.desde)} al ${fechaTexto(p.rangoIncendios.hasta)}, NASA FIRMS.` },
    { icono: "Panorama", rotulo: "Páramo", valor: `${entero(f.paramo)} ha`, color: color(VISTAS_RELIEVE.territorio.de!(f)), detalle: `${((f.paramo / f.hectareas) * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} % ${total ? "de la jurisdicción" : "del municipio"}. En áreas protegidas: ${entero(f.protegida)} ha.` },
  ];
}

export const subtitulo = (f: FilaMunicipio) => `${f.municipio ? "" : "13 municipios, "}${entero(f.hectareas)} hectáreas, de ${entero(f.baja)} a ${entero(f.alta)} m de altura`;
