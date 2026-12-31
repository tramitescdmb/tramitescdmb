/** Micrositio público del ambiente. El nombre se cambia solo aquí. */
export const NOMBRE_AMBIENTE = "Atlas Ambiental";
export const RUTA_AMBIENTE = "/ambiente";

export const MODULOS_AMBIENTE = [
  { clave: "aire", nombre: "Aire", texto: "Calidad del aire en Bucaramanga y Piedecuesta" },
  { clave: "agua", nombre: "Agua", texto: "Los ríos de la jurisdicción y los municipios que recorren" },
  { clave: "clima", nombre: "Clima", texto: "La lluvia del mes frente a lo normal" },
  { clave: "sismos", nombre: "Sismos", texto: "Los sismos recientes, su magnitud y su lugar" },
  { clave: "naturaleza", nombre: "Naturaleza", texto: "Páramos y áreas protegidas en el mapa" },
  { clave: "aprenda", nombre: "Aprenda", texto: "Qué se mide, cómo se mide y qué significa cada color" },
] as const;
export type ModuloAmbiente = (typeof MODULOS_AMBIENTE)[number]["clave"];

export type FotoAmbiente = { titulo: string; autor: string; enlace: string; licencia?: { nombre: string; url: string } };

const NOTICIAS = "https://www.cdmb.gov.co/tema/noticias";

/** Foto de cada módulo, en `public/ambiente/fotos/`; el que no la tiene muestra su ilustración. Las de Wikimedia Commons exigen mostrar autor y licencia. */
export const FOTOS_AMBIENTE: Partial<Record<ModuloAmbiente, FotoAmbiente>> = {
  clima: { titulo: "Lluvia sobre un tejado", autor: "CDMB", enlace: NOTICIAS },
  naturaleza: { titulo: "Oso hormiguero en un árbol", autor: "CDMB", enlace: NOTICIAS },
  aprenda: { titulo: "Laboratorio de la CDMB", autor: "CDMB", enlace: NOTICIAS },
};
export const rutaFoto = (modulo: ModuloAmbiente) => `/ambiente/fotos/${modulo}.jpg`;

/** Contaminantes que se publican. El promedio del mes sale de `base`; el índice de calidad del aire, de `indice`. */
export const CONTAMINANTES_PUBLICOS = [
  { base: "PM25", indice: "PM25", nombre: "PM2.5" },
  { base: "PM10", indice: "PM10", nombre: "PM10" },
  { base: "O3", indice: "O38H", nombre: "Ozono" },
] as const;

/** Distancia a Bucaramanga, en kilómetros, hasta donde se muestran sismos. */
export const KM_SISMOS = 200;

export type MesEstacion = { estacionId: string; parametro: string; mes: string; promedio: number; dias: number };

/** El último mes en que alguna estación tiene datos suficientes de algún contaminante. `minimo` es la parte del mes que debe tener datos. */
export function ultimoMesCompleto(filas: MesEstacion[], diasDelMes: (mes: string) => number, minimo: number): string | null {
  return filas.reduce<string | null>((m, f) => (f.dias >= minimo * diasDelMes(f.mes) && (m === null || f.mes > m) ? f.mes : m), null);
}

/** «43 % menos de lo normal». */
export function frenteANormal(mm: number, normal: number): string {
  const p = Math.round((mm / normal - 1) * 100);
  return p === 0 ? "Igual a lo normal" : `${Math.abs(p)} % ${p < 0 ? "menos" : "más"} de lo normal`;
}
