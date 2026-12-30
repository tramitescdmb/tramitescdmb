export type CapaContextoId = "areas" | "paramos" | "veredas" | "hidro" | "aicas" | "bosque_seco" | "subzonas" | "amenaza_masa" | "amenaza_inundacion" | "amenaza_torrencial" | "microcuencas" | "pomca" | "porh";
export type CapaContexto = {
  id: CapaContextoId;
  etiqueta: string;
  fuente: string;
  archivo: string;
  color: string;
  soloContorno?: boolean;
  /** Capa de cauces: un punto se relaciona con el tramo cercano, no con un polígono que lo contenga. */
  lineas?: boolean;
  grosor?: number;
  /** Color de cada `properties.categoria` de la capa. */
  categorias?: readonly { nombre: string; color: string }[];
  /** Lo que la capa no cubre: sin esto, un sitio sin color se leería como sitio sin amenaza. */
  nota?: string;
};

const AMENAZA = [
  { nombre: "Alta", color: "#d7301f" },
  { nombre: "Media", color: "#fc8d59" },
  { nombre: "Baja", color: "#fdd49e" },
] as const;
const SIN_METROPOLI = "No cubre Bucaramanga, Floridablanca, Girón, Piedecuesta ni Suratá";
const SIN_DATO = "allí la falta de color no significa que no haya amenaza.";

/** Capas de contexto de los visores: archivos de public/geo, recortados a la jurisdicción, cada uno con su fuente. */
export const CAPAS_CONTEXTO: readonly CapaContexto[] = [
  { id: "areas", etiqueta: "Áreas protegidas", fuente: "RUNAP", archivo: "/geo/areas_protegidas_cdmb.geojson", color: "#6aa84f" },
  { id: "paramos", etiqueta: "Páramos delimitados", fuente: "MADS", archivo: "/geo/paramos_cdmb.geojson", color: "#5E35B1" },
  { id: "veredas", etiqueta: "Veredas", fuente: "DANE", archivo: "/geo/veredas_cdmb.geojson", color: "#8D6E63", soloContorno: true },
  { id: "hidro", etiqueta: "Hidrografía (ríos y cuerpos de agua)", fuente: "IDEAM", archivo: "/geo/hidrografia_cdmb.geojson", color: "#3D7EB8", lineas: true },
  { id: "aicas", etiqueta: "Áreas de conservación de aves (AICA)", fuente: "Humboldt", archivo: "/geo/aicas_cdmb.geojson", color: "#4db6ac" },
  { id: "bosque_seco", etiqueta: "Bosque seco tropical", fuente: "MADS", archivo: "/geo/bosque_seco_cdmb.geojson", color: "#C17817" },
  { id: "subzonas", etiqueta: "Subzonas hidrográficas", fuente: "IDEAM", archivo: "/geo/subzonas_cdmb.geojson", color: "#1565C0", soloContorno: true },
  { id: "amenaza_masa", etiqueta: "Amenaza por movimientos en masa", fuente: "CDMB, 2024", archivo: "/geo/amenaza_masa_cdmb.geojson", color: "#d7301f", categorias: AMENAZA, nota: `${SIN_METROPOLI}; ${SIN_DATO}` },
  { id: "amenaza_inundacion", etiqueta: "Amenaza por inundación", fuente: "CDMB, 2024", archivo: "/geo/amenaza_inundacion_cdmb.geojson", color: "#fc8d59", categorias: AMENAZA, nota: `${SIN_METROPOLI}; ${SIN_DATO}` },
  { id: "amenaza_torrencial", etiqueta: "Amenaza por avenidas torrenciales", fuente: "CDMB, 2024", archivo: "/geo/amenaza_torrencial_cdmb.geojson", color: "#b30000", categorias: AMENAZA, nota: `No cubre Bucaramanga, Floridablanca, Girón, Piedecuesta, Suratá, Tona ni Vetas; ${SIN_DATO}` },
  { id: "microcuencas", etiqueta: "Microcuencas", fuente: "CDMB, 2023", archivo: "/geo/microcuencas_cdmb.geojson", color: "#00838f", soloContorno: true },
  {
    id: "pomca",
    etiqueta: "Zonificación ambiental de los POMCA",
    fuente: "MinAmbiente",
    archivo: "/geo/pomca_zonificacion_cdmb.geojson",
    color: "#267300",
    categorias: [
      { nombre: "Áreas protegidas", color: "#00a884" },
      { nombre: "Áreas de protección", color: "#267300" },
      { nombre: "Áreas de restauración", color: "#7fcf9f" },
      { nombre: "Producción agrícola, ganadera y uso sostenible", color: "#d8c46a" },
      { nombre: "Áreas urbanas", color: "#f08a8a" },
      { nombre: "Otras zonas de uso y manejo", color: "#8400a8" },
      { nombre: "Áreas objeto de ajuste cartográfico", color: "#686868" },
    ],
    nota: "Solo las cuencas con POMCA publicado; parte de Piedecuesta y de Tona queda por fuera.",
  },
  { id: "porh", etiqueta: "Ríos con ordenamiento (PORH)", fuente: "MinAmbiente", archivo: "/geo/porh_cdmb.geojson", color: "#c2187a", lineas: true, grosor: 4 },
];

/** Estilo de las capas con categorías o con grosor propio; null para las demás, que cada visor pinta a su manera. */
export function estiloPropio(capa: CapaContexto, propiedades: unknown) {
  if (capa.grosor) return { color: capa.color, weight: capa.grosor, fillOpacity: 0 };
  if (!capa.categorias) return null;
  const categoria = (propiedades as { categoria?: string } | null | undefined)?.categoria;
  const color = capa.categorias.find((c) => c.nombre === categoria)?.color ?? capa.color;
  return { color, weight: 0.6, fillColor: color, fillOpacity: 0.45 };
}
