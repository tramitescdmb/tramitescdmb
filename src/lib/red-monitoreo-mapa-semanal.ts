import { readFileSync } from "fs";
import path from "path";
import { desdeLatLon } from "@/lib/coordenadas";

type Anillo = [number, number][];
type Geo = { features: { properties: { nombre?: string }; geometry: { type: string; coordinates: unknown } }[] };

/** Cabeceras municipales que ubican al lector en el mapa. */
const CABECERAS = [
  { nombre: "Bucaramanga", lat: 7.1193, lon: -73.1227 },
  { nombre: "Floridablanca", lat: 7.0622, lon: -73.0864 },
  { nombre: "Girón", lat: 7.0708, lon: -73.1698 },
  { nombre: "Piedecuesta", lat: 6.9877, lon: -73.0495 },
  { nombre: "Lebrija", lat: 7.1131, lon: -73.2178 },
];

const planas = (lat: number, lon: number): [number, number] => {
  const { planaX, planaY } = desdeLatLon(lat, lon);
  return [planaX, planaY];
};

function lineas({ type, coordinates }: Geo["features"][number]["geometry"]): Anillo[] {
  if (type === "LineString") return [coordinates as Anillo];
  if (type === "Polygon" || type === "MultiLineString") return coordinates as Anillo[];
  return type === "MultiPolygon" ? (coordinates as Anillo[][]).flat() : [];
}

/** Trazos en coordenadas planas (MAGNA-SIRGAS, origen nacional). */
function capa(archivo: string, incluir: (nombre: string, tipo: string) => boolean): Anillo[] {
  const geo: Geo = JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", archivo), "utf8"));
  return geo.features.filter((f) => incluir(f.properties.nombre ?? "", f.geometry.type)).flatMap((f) => lineas(f.geometry).map((l) => l.map(([lon, lat]) => planas(lat, lon))));
}

let base: { limites: Anillo[]; rios: Anillo[] } | null = null;

export type MapaSemana = {
  limites: string;
  rios: string;
  puntos: Map<string, [number, number]>;
  cabeceras: { nombre: string; x: number; y: number }[];
  /** Cuadrícula de coordenadas planas. */
  este: { valor: number; x: number }[];
  norte: { valor: number; y: number }[];
};

const MARGEN = 5000;

/** Mapa de las estaciones en un recuadro de `ancho` por `alto`, con las coordenadas ya escaladas. Null si ninguna estación tiene coordenadas. */
export function mapaSemana(estaciones: { id: string; latitud: number | null; longitud: number | null }[], ancho: number, alto: number): MapaSemana | null {
  const ubicadas = estaciones.flatMap((e) => (e.latitud === null || e.longitud === null ? [] : [{ id: e.id, p: planas(e.latitud, e.longitud) }]));
  if (ubicadas.length === 0) return null;
  base ??= { limites: capa("municipios_cdmb.geojson", () => true), rios: capa("hidrografia_cdmb.geojson", (nombre, tipo) => tipo === "LineString" && /^r[ií]o /i.test(nombre)) };
  const [xs, ys] = [0, 1].map((k) => ubicadas.map((u) => u.p[k]));
  const centro = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const metros = Math.max((Math.max(...xs) - Math.min(...xs) + 2 * MARGEN) / ancho, (Math.max(...ys) - Math.min(...ys) + 2 * MARGEN) / alto);
  const [oeste, techo] = [centro[0] - (ancho * metros) / 2, centro[1] + (alto * metros) / 2];
  const x = (v: number) => Math.round(((v - oeste) / metros) * 10) / 10;
  const y = (v: number) => Math.round(((techo - v) / metros) * 10) / 10;
  const trazo = (capas: Anillo[]) =>
    capas
      .filter((l) => l.some(([a, b]) => x(a) > -ancho && x(a) < 2 * ancho && y(b) > -alto && y(b) < 2 * alto))
      .map((l) => `M${l.map(([a, b]) => `${x(a)} ${y(b)}`).join("L")}`)
      .join("");
  const paso = [1000, 2000, 5000, 10000, 20000, 50000].find((p) => (ancho * metros) / p <= 6) ?? 100000;
  const marcas = (desde: number, hasta: number) => Array.from({ length: Math.floor(hasta / paso) - Math.ceil(desde / paso) + 1 }, (_, i) => (Math.ceil(desde / paso) + i) * paso);
  return {
    limites: trazo(base.limites),
    rios: trazo(base.rios),
    puntos: new Map(ubicadas.map((u) => [u.id, [x(u.p[0]), y(u.p[1])]])),
    cabeceras: CABECERAS.map((c) => ({ nombre: c.nombre, p: planas(c.lat, c.lon) }))
      .map((c) => ({ nombre: c.nombre, x: x(c.p[0]), y: y(c.p[1]) }))
      .filter((c) => c.x > 10 && c.x < ancho - 90 && c.y > 20 && c.y < alto - 20),
    este: marcas(oeste, oeste + ancho * metros).map((valor) => ({ valor, x: x(valor) })),
    norte: marcas(techo - alto * metros, techo).map((valor) => ({ valor, y: y(valor) })),
  };
}
