// Prueba punto-en-polígono (ray casting) contra el límite de los 13 municipios de la jurisdicción
// CDMB (public/geo/municipios_cdmb.geojson). Puro — sin `fs`, así que es seguro importarlo tanto desde
// componentes cliente (que hacen fetch del GeoJSON público) como desde el servidor.
export type AnilloGeoJson = [number, number][];
export type GeometriaPoligono = { type: "Polygon"; coordinates: AnilloGeoJson[] } | { type: "MultiPolygon"; coordinates: AnilloGeoJson[][] };
export type ColeccionPoligonos = { features: { geometry: GeometriaPoligono }[] };

function puntoEnAnillo(lat: number, lon: number, anillo: AnilloGeoJson): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]!;
    const [xj, yj] = anillo[j]!;
    const interseca = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (interseca) dentro = !dentro;
  }
  return dentro;
}

function puntoEnPoligonoConHuecos(lat: number, lon: number, anillos: AnilloGeoJson[]): boolean {
  if (anillos.length === 0 || !puntoEnAnillo(lat, lon, anillos[0]!)) return false;
  for (let k = 1; k < anillos.length; k++) {
    if (puntoEnAnillo(lat, lon, anillos[k]!)) return false; // cae en un hueco del polígono
  }
  return true;
}

export function puntoEnGeometria(lat: number, lon: number, geom: GeometriaPoligono): boolean {
  const poligonos = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  return poligonos.some((anillos) => puntoEnPoligonoConHuecos(lat, lon, anillos));
}

export function puntoDentroDeFeatures(lat: number, lon: number, coleccion: ColeccionPoligonos): boolean {
  return coleccion.features.some((f) => puntoEnGeometria(lat, lon, f.geometry));
}

const KM_GRADO = 111.32;

/** Kilómetros en línea recta hasta el límite de la jurisdicción; 0 si el punto está adentro. */
export function distanciaAJurisdiccion(lat: number, lon: number, coleccion: ColeccionPoligonos): number {
  if (puntoDentroDeFeatures(lat, lon, coleccion)) return 0;
  const ancho = KM_GRADO * Math.cos((lat * Math.PI) / 180);
  let menor = Infinity;
  for (const { geometry: g } of coleccion.features) {
    for (const anillo of g.type === "Polygon" ? g.coordinates : g.coordinates.flat()) {
      for (let i = 1; i < anillo.length; i++) {
        const [ax, ay] = [(anillo[i - 1]![0] - lon) * ancho, (anillo[i - 1]![1] - lat) * KM_GRADO];
        const [dx, dy] = [(anillo[i]![0] - lon) * ancho - ax, (anillo[i]![1] - lat) * KM_GRADO - ay];
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        menor = Math.min(menor, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
  }
  return menor;
}

let cacheGeojson: Promise<ColeccionPoligonos> | null = null;

export function cargarJurisdiccionCdmb(): Promise<ColeccionPoligonos> {
  cacheGeojson ??= fetch("/geo/municipios_cdmb.geojson").then((r) => r.json());
  return cacheGeojson;
}
