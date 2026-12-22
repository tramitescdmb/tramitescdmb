export type CapaContextoId = "areas" | "paramos" | "veredas" | "hidro" | "aicas" | "bosque_seco" | "subzonas";
export type CapaContexto = { id: CapaContextoId; etiqueta: string; fuente: string; archivo: string; color: string; soloContorno?: boolean };

/** Capas de contexto de los visores: archivos de public/geo, recortados a la jurisdicción, cada uno con su fuente. */
export const CAPAS_CONTEXTO: readonly CapaContexto[] = [
  { id: "areas", etiqueta: "Áreas protegidas", fuente: "RUNAP", archivo: "/geo/areas_protegidas_cdmb.geojson", color: "#1E6B3E" },
  { id: "paramos", etiqueta: "Páramos delimitados", fuente: "MADS", archivo: "/geo/paramos_cdmb.geojson", color: "#5E35B1" },
  { id: "veredas", etiqueta: "Veredas", fuente: "DANE", archivo: "/geo/veredas_cdmb.geojson", color: "#8D6E63", soloContorno: true },
  { id: "hidro", etiqueta: "Hidrografía (ríos y cuerpos de agua)", fuente: "IDEAM", archivo: "/geo/hidrografia_cdmb.geojson", color: "#3D7EB8" },
  { id: "aicas", etiqueta: "Áreas de conservación de aves (AICA)", fuente: "Humboldt", archivo: "/geo/aicas_cdmb.geojson", color: "#00897B" },
  { id: "bosque_seco", etiqueta: "Bosque seco tropical", fuente: "MADS", archivo: "/geo/bosque_seco_cdmb.geojson", color: "#C17817" },
  { id: "subzonas", etiqueta: "Subzonas hidrográficas", fuente: "IDEAM", archivo: "/geo/subzonas_cdmb.geojson", color: "#1565C0", soloContorno: true },
];
