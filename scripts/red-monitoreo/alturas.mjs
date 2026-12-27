/**
 * Arma src/lib/red-monitoreo-alturas.json: a qué altura están la cabecera y el territorio de cada municipio y cada
 * estación de la jurisdicción, con el modelo de elevación SRTM (archivos abiertos «Terrain Tiles» de AWS). Con eso se
 * estima la temperatura de cada municipio. Correrlo solo si cambian los límites o las estaciones:
 *   node scripts/red-monitoreo/alturas.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { puntoEnGeometria } from "../../src/lib/jurisdiccion-cdmb.ts";

const leer = async (ruta) => JSON.parse(await readFile(new URL(ruta, import.meta.url), "utf8"));
const jurisdiccion = await leer("../../public/geo/municipios_cdmb.geojson");
const { estaciones } = await leer("../../src/lib/red-monitoreo-satelite-base.json");

/** Cada tesela cubre un grado, con un punto por segundo de arco (unos 30 m). */
const teselas = new Map();
function tesela(lat, lon) {
  const nombre = `N${String(lat).padStart(2, "0")}/N${String(lat).padStart(2, "0")}W${String(-lon).padStart(3, "0")}`;
  if (!teselas.has(nombre)) {
    teselas.set(
      nombre,
      fetch(`https://s3.amazonaws.com/elevation-tiles-prod/skadi/${nombre}.hgt.gz`).then(async (r) => {
        if (!r.ok) throw new Error(`${nombre}: respondió ${r.status}`);
        return gunzipSync(Buffer.from(await r.arrayBuffer()));
      }),
    );
  }
  return teselas.get(nombre);
}

async function altura(lat, lon) {
  const [la, lo] = [Math.floor(lat), Math.floor(lon)];
  const datos = await tesela(la, lo);
  const v = datos.readInt16BE((Math.round((la + 1 - lat) * 3600) * 3601 + Math.round((lon - lo) * 3600)) * 2);
  return v > -1000 ? v : null;
}

const cabeceras = await (await fetch(`https://www.datos.gov.co/resource/gdxc-w37w.json?${new URLSearchParams({ $where: "cod_dpto='68'", $limit: "200" })}`)).json();
const sinTildes = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const numero = (t) => Number(String(t).replace(",", "."));

const municipios = {};
for (const f of jurisdiccion.features) {
  const nombre = f.properties.nombre;
  const puntos = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap((p) => p[0]);
  const [lons, lats] = [puntos.map((p) => p[0]), puntos.map((p) => p[1])];
  const alturas = [];
  const [sur, norte, oeste, este] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  for (let lat = sur; lat <= norte; lat += 0.002) {
    for (let lon = oeste; lon <= este; lon += 0.002) {
      if (!puntoEnGeometria(lat, lon, f.geometry)) continue;
      const h = await altura(lat, lon);
      if (h !== null) alturas.push(h);
    }
  }
  alturas.sort((a, b) => a - b);
  const cabecera = cabeceras.find((c) => sinTildes(c.nom_mpio) === sinTildes(nombre));
  if (!cabecera || !alturas.length) throw new Error(`Faltan datos de ${nombre}`);
  const [lat, lon] = [numero(cabecera.latitud), numero(cabecera.longitud)];
  municipios[nombre] = {
    // Dónde está la cabecera: dice en qué zona del modelo de la NASA cae.
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    cabecera: await altura(lat, lon),
    // Las alturas que dejan por debajo el 10 % y el 90 % del territorio.
    baja: alturas[Math.floor(alturas.length * 0.1)],
    alta: alturas[Math.floor(alturas.length * 0.9)],
  };
}

const deEstaciones = {};
for (const e of estaciones) deEstaciones[e.codigo] = await altura(e.lat, e.lon);

await writeFile(new URL("../../src/lib/red-monitoreo-alturas.json", import.meta.url), JSON.stringify({ generado: new Date().toISOString().slice(0, 10), municipios, estaciones: deEstaciones }) + "\n");
console.log(municipios);
