/** Micrositio público del ambiente. El nombre se cambia solo aquí. */
export const NOMBRE_AMBIENTE = "Atlas Ambiental";
export const RUTA_AMBIENTE = "/ambiente";

export const MODULOS_AMBIENTE = [
  { clave: "aire", nombre: "Aire", texto: "Calidad del aire en Bucaramanga y Piedecuesta" },
  { clave: "agua", nombre: "Agua", texto: "Los ríos de la jurisdicción y los municipios que recorren" },
  { clave: "clima", nombre: "Clima", texto: "La lluvia del mes frente a lo normal" },
  { clave: "sismos", nombre: "Sismos", texto: "Los sismos con epicentro en la jurisdicción" },
  { clave: "naturaleza", nombre: "Naturaleza", texto: "Páramos y áreas protegidas en el mapa" },
  { clave: "aprenda", nombre: "Aprenda", texto: "Qué se mide, cómo se mide y qué significa cada color" },
] as const;
export type ModuloAmbiente = (typeof MODULOS_AMBIENTE)[number]["clave"];

export type FotoAmbiente = { titulo: string; enlace: string };

const NOTICIAS = "https://www.cdmb.gov.co/tema/noticias";

/** Foto de cada módulo, en `public/ambiente/fotos/`. Todas son de la página de la CDMB. */
export const FOTOS_AMBIENTE: Record<ModuloAmbiente, FotoAmbiente> = {
  aire: { titulo: "Montañas, bosque y agua bajo cielo despejado", enlace: NOTICIAS },
  agua: { titulo: "Laguna de páramo", enlace: NOTICIAS },
  clima: { titulo: "Lluvia sobre un tejado", enlace: NOTICIAS },
  sismos: { titulo: "Recorrido de campo en El Playón", enlace: NOTICIAS },
  naturaleza: { titulo: "Oso hormiguero en un árbol", enlace: NOTICIAS },
  aprenda: { titulo: "Laboratorio de la CDMB", enlace: NOTICIAS },
};
export const rutaFoto = (modulo: ModuloAmbiente) => `/ambiente/fotos/${modulo}.jpg`;

/** Fauna atendida o visitada por la CDMB, para el módulo Naturaleza. */
export const FOTOS_FAUNA = [
  { archivo: "fauna-zorro", titulo: "Un zorro vuelve al bosque después de ser atendido" },
  { archivo: "fauna-liberacion", titulo: "Liberación de animales silvestres en Rionegro" },
  { archivo: "fauna-mariposa", titulo: "Mariposario de Neomundo" },
] as const;

/** Contaminantes que se publican. El promedio del mes sale de `base`; el índice de calidad del aire, de `indice`. */
export const CONTAMINANTES_PUBLICOS = [
  { base: "PM25", indice: "PM25", nombre: "PM2.5" },
  { base: "PM10", indice: "PM10", nombre: "PM10" },
  { base: "O3", indice: "O38H", nombre: "Ozono" },
] as const;

export type MesEstacion = { estacionId: string; parametro: string; mes: string; promedio: number; dias: number };

/** El último mes en que alguna estación tiene datos suficientes de algún contaminante. `minimo` es la parte del mes que debe tener datos. */
export function ultimoMesCompleto(filas: MesEstacion[], diasDelMes: (mes: string) => number, minimo: number): string | null {
  return filas.reduce<string | null>((m, f) => (f.dias >= minimo * diasDelMes(f.mes) && (m === null || f.mes > m) ? f.mes : m), null);
}

/** Los mismos ríos, vistos desde cada municipio. */
export function municipiosConRios(rios: { nombre: string; municipios: string[] }[]): { municipio: string; rios: string[] }[] {
  const salida = new Map<string, string[]>();
  for (const r of rios) for (const m of r.municipios) salida.set(m, [...(salida.get(m) ?? []), r.nombre]);
  return [...salida].map(([municipio, suyos]) => ({ municipio, rios: suyos })).sort((a, b) => a.municipio.localeCompare(b.municipio, "es"));
}

/** «43 % menos de lo normal». */
export function frenteANormal(mm: number, normal: number): string {
  const p = Math.round((mm / normal - 1) * 100);
  return p === 0 ? "Igual a lo normal" : `${Math.abs(p)} % ${p < 0 ? "menos" : "más"} de lo normal`;
}
