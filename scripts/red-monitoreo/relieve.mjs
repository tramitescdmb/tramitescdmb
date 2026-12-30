/**
 * Arma el relieve de «Panorama de la jurisdicción»: public/geo/relieve_cdmb.bin (altura y municipio de cada punto de una malla)
 * y src/lib/red-monitoreo-territorio.json (superficie, alturas, páramo y áreas protegidas de cada municipio). La altura es del
 * modelo SRTM (archivos abiertos «Terrain Tiles» de AWS). Correrlo solo si cambian los límites o las capas de public/geo:
 *   node scripts/red-monitoreo/relieve.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { puntoEnGeometria } from "../../src/lib/jurisdiccion-cdmb.ts";

const geo = async (n) => JSON.parse(await readFile(new URL(`../../public/geo/${n}_cdmb.geojson`, import.meta.url), "utf8")).features;
const [municipios, paramos, protegidas] = await Promise.all(["municipios", "paramos", "areas_protegidas"].map(geo));

/** Separación de la malla, en grados (unos 330 m). */
const PASO = 0.003;
const planos = (x) => (typeof x[0] === "number" ? [x] : x.flatMap(planos));
const conCaja = (f) => {
  const ps = planos(f.geometry.coordinates);
  const [xs, ys] = [ps.map((p) => p[0]), ps.map((p) => p[1])];
  return { nombre: f.properties.nombre, geometry: f.geometry, caja: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
};
const dentro = (f, lat, lon) => lon >= f.caja[0] && lon <= f.caja[2] && lat >= f.caja[1] && lat <= f.caja[3] && puntoEnGeometria(lat, lon, f.geometry);
const [M, P, A] = [municipios, paramos, protegidas].map((fs) => fs.map(conCaja));

const teselas = new Map();
function tesela(lat, lon) {
  const nombre = `N${String(lat).padStart(2, "0")}W${String(-lon).padStart(3, "0")}`;
  if (!teselas.has(nombre)) {
    teselas.set(nombre, fetch(`https://s3.amazonaws.com/elevation-tiles-prod/skadi/${nombre.slice(0, 3)}/${nombre}.hgt.gz`).then(async (r) => {
      if (!r.ok) throw new Error(`${nombre}: respondió ${r.status}`);
      return gunzipSync(Buffer.from(await r.arrayBuffer()));
    }));
  }
  return teselas.get(nombre);
}
async function altura(lat, lon) {
  const [la, lo] = [Math.floor(lat), Math.floor(lon)];
  const datos = await tesela(la, lo);
  return Math.max(0, datos.readInt16BE((Math.round((la + 1 - lat) * 3600) * 3601 + Math.round((lon - lo) * 3600)) * 2));
}

const oeste = Math.min(...M.map((m) => m.caja[0])) - PASO;
const sur = Math.min(...M.map((m) => m.caja[1])) - PASO;
const columnas = Math.ceil((Math.max(...M.map((m) => m.caja[2])) + PASO - oeste) / PASO) + 1;
const filas = Math.ceil((Math.max(...M.map((m) => m.caja[3])) + PASO - sur) / PASO) + 1;

const alturas = new Int16Array(filas * columnas);
const de = new Uint8Array(filas * columnas);
const territorio = Object.fromEntries(M.map((m) => [m.nombre, { hectareas: 0, paramo: 0, protegida: 0, conservacion: 0, baja: Infinity, alta: -Infinity }]));
for (let f = 0; f < filas; f++) {
  const lat = sur + f * PASO;
  const ha = ((PASO * 110_574) * (PASO * 111_320 * Math.cos((lat * Math.PI) / 180))) / 10_000;
  for (let c = 0; c < columnas; c++) {
    const lon = oeste + c * PASO;
    const i = f * columnas + c;
    alturas[i] = await altura(lat, lon);
    const k = M.findIndex((m) => dentro(m, lat, lon));
    de[i] = k + 1;
    if (k < 0) continue;
    const t = territorio[M[k].nombre];
    t.hectareas += ha;
    const [enParamo, enProtegida] = [P, A].map((capa) => capa.some((x) => dentro(x, lat, lon)));
    if (enParamo) t.paramo += ha;
    if (enProtegida) t.protegida += ha;
    // Donde se cruzan se cuenta una sola vez.
    if (enParamo || enProtegida) t.conservacion += ha;
    t.baja = Math.min(t.baja, alturas[i]);
    t.alta = Math.max(t.alta, alturas[i]);
  }
}
for (const t of Object.values(territorio)) for (const k of ["hectareas", "paramo", "protegida", "conservacion"]) t[k] = Math.round(t[k]);

await writeFile(new URL("../../public/geo/relieve_cdmb.bin", import.meta.url), Buffer.concat([Buffer.from(alturas.buffer), Buffer.from(de.buffer)]));
await writeFile(
  new URL("../../src/lib/red-monitoreo-territorio.json", import.meta.url),
  JSON.stringify({ malla: { oeste, sur, paso: PASO, columnas, filas }, municipios: territorio, nombres: M.map((m) => m.nombre) }),
);
console.log(filas, columnas, territorio);
