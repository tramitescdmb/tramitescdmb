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
const municipios = jurisdiccion.features.map((f) => f.properties.nombre);
const dentro = new Map();
const enRadio = (a, b) => {
  const celda = `${a},${b}`;
  if (!dentro.has(celda)) dentro.set(celda, distanciaAJurisdiccion(a / 2 + 0.25, b / 2 + 0.25, jurisdiccion) <= RADIO);
  return dentro.get(celda);
};

const fijas = new Set();
const dias = new Map();
const enMunicipios = new Map();
const sumar = (mapa, dia, clave) => {
  if (!mapa.has(dia)) mapa.set(dia, new Map());
  mapa.get(dia).set(clave, (mapa.get(dia).get(clave) ?? 0) + 1);
};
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
      sumar(dias, dia, `${a},${b}`);
      const m = jurisdiccion.features.findIndex((f) => puntoEnGeometria(la, lo, f.geometry));
      if (m >= 0) sumar(enMunicipios, dia, m);
    }
  }
}

const celdas = [...new Set([...dias.values()].flatMap((d) => [...d.keys()]))].sort();
const indice = new Map(celdas.map((c, i) => [c, i]));
const porDia = (mapa, posicion) =>
  Object.fromEntries([...mapa].sort(([a], [b]) => a.localeCompare(b)).map(([dia, m]) => [dia, [...m].map(([c, n]) => [posicion(c), n]).sort((x, y) => x[0] - y[0]).map(([i, n]) => `${i}:${n}`).join(" ")]));
const salida = {
  desde: `${desde}-01-01`,
  hasta: `${hasta}-12-31`,
  celdas,
  fijas: [...fijas].sort(),
  // Por día: índice de la celda y número de detecciones.
  dias: porDia(dias, (c) => indice.get(c)),
  // Las que caen dentro de la jurisdicción: índice del municipio y número de detecciones.
  municipios,
  enMunicipios: porDia(enMunicipios, (m) => m),
};
const destino = new URL("../../src/lib/red-monitoreo-incendios-historico.json", import.meta.url);
await writeFile(destino, `${JSON.stringify(salida)}\n`);
console.log(`${Object.keys(salida.dias).length} días, ${celdas.length} celdas, ${salida.fijas.length} fuentes fijas, ${Object.keys(salida.enMunicipios).length} días con incendios en la jurisdicción`);
