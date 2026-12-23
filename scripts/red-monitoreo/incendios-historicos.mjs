/**
 * Arma src/lib/red-monitoreo-incendios-historico.json con las detecciones de incendio del satélite NOAA-20 (sensor VIIRS)
 * que publica la NASA por país y año. Correrlo cuando la NASA publique un año nuevo:
 *   node scripts/red-monitoreo/incendios-historicos.mjs 2022 2026
 * El tercer argumento, opcional, es una carpeta con los archivos ya descargados (<año><País>.csv).
 */
import { readFile, writeFile } from "node:fs/promises";
import { distanciaAJurisdiccion, puntoEnGeometria } from "../../src/lib/jurisdiccion-cdmb.ts";

const [desde, hasta, carpeta] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
if (!desde || !hasta) throw new Error("Uso: incendios-historicos.mjs <primer año> <último año> [carpeta]");
/** Kilómetros desde el límite de la jurisdicción de la CDMB. */
const RADIO = 300;
const jurisdiccion = JSON.parse(await readFile(new URL("../../public/geo/municipios_cdmb.geojson", import.meta.url), "utf8"));
const veredas = JSON.parse(await readFile(new URL("../../public/geo/veredas_cdmb.geojson", import.meta.url), "utf8"));
const dentro = new Map();
const enRadio = (a, b) => {
  const celda = `${a},${b}`;
  if (!dentro.has(celda)) dentro.set(celda, distanciaAJurisdiccion(a / 2 + 0.25, b / 2 + 0.25, jurisdiccion) <= RADIO);
  return dentro.get(celda);
};

const fijas = new Set();
const dias = new Map();
const puntos = [];
for (let anio = desde; anio <= hasta; anio++) {
  for (const pais of ["Colombia", "Venezuela"]) {
    const texto = carpeta
      ? await readFile(`${carpeta}/${anio}${pais}.csv`, "utf8")
      : await fetch(`https://firms.modaps.eosdis.nasa.gov/data/country/viirs-jpss1/${anio}/viirs-jpss1_${anio}_${pais}.csv`).then((r) => {
          if (!r.ok) throw new Error(`${anio} ${pais}: la NASA respondió ${r.status}`);
          return r.text();
        });
    const [cabeza, ...filas] = texto.trim().split(/\r?\n/);
    const columna = Object.fromEntries(cabeza.split(",").map((c, i) => [c, i]));
    for (const fila of filas) {
      const v = fila.split(",");
      const [la, lo] = [Number(v[columna.latitude]), Number(v[columna.longitude])];
      // Celdas de medio grado (unos 55 km), con el centro dentro del radio.
      const [a, b] = [Math.floor(la * 2), Math.floor(lo * 2)];
      if (!enRadio(a, b)) continue;
      // Tipo 0 es vegetación. Los demás son volcanes, industria o teas de gas, que siempre están encendidos.
      if (v[columna.type] !== "0") {
        fijas.add(`${Math.round(la * 50)},${Math.round(lo * 50)}`);
        continue;
      }
      if (v[columna.confidence] === "l") continue;
      const dia = v[columna.acq_date];
      if (!dias.has(dia)) dias.set(dia, new Map());
      dias.get(dia).set(`${a},${b}`, (dias.get(dia).get(`${a},${b}`) ?? 0) + 1);
      const municipio = jurisdiccion.features.find((f) => puntoEnGeometria(la, lo, f.geometry))?.properties.nombre;
      if (!municipio) continue;
      const vereda = veredas.features.find((f) => f.properties.municipio === municipio && puntoEnGeometria(la, lo, f.geometry))?.properties.nombre ?? null;
      puntos.push([dia, v[columna.acq_time].padStart(4, "0"), Number(la.toFixed(4)), Number(lo.toFixed(4)), municipio, vereda]);
    }
  }
}

const celdas = [...new Set([...dias.values()].flatMap((d) => [...d.keys()]))].sort();
const indice = new Map(celdas.map((c, i) => [c, i]));
const salida = {
  desde: `${desde}-01-01`,
  hasta: `${hasta}-12-31`,
  celdas,
  fijas: [...fijas].sort(),
  // Por día: índice de la celda y número de detecciones.
  dias: Object.fromEntries([...dias].sort(([a], [b]) => a.localeCompare(b)).map(([dia, m]) => [dia, [...m].map(([c, n]) => [indice.get(c), n]).sort((x, y) => x[0] - y[0]).map(([i, n]) => `${i}:${n}`).join(" ")])),
  // Las que caen dentro de la jurisdicción, una por una: día y hora UTC, coordenadas, municipio y vereda.
  puntos: puntos.sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`)),
};
const destino = new URL("../../src/lib/red-monitoreo-incendios-historico.json", import.meta.url);
await writeFile(destino, `${JSON.stringify(salida)}\n`);
console.log(`${Object.keys(salida.dias).length} días, ${celdas.length} celdas, ${salida.fijas.length} fuentes fijas, ${puntos.length} detecciones en la jurisdicción`);
