/**
 * Arma src/lib/red-monitoreo-incendios-historico.json con las detecciones de incendio del satélite NOAA-20 (sensor VIIRS)
 * que publica la NASA por país y año. Correrlo cuando la NASA publique un año nuevo:
 *   node scripts/red-monitoreo/incendios-historicos.mjs 2022 2026
 * El tercer argumento, opcional, es una carpeta con los archivos ya descargados (<año><País>.csv).
 */
import { readFile, writeFile } from "node:fs/promises";

const [desde, hasta, carpeta] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
if (!desde || !hasta) throw new Error("Uso: incendios-historicos.mjs <primer año> <último año> [carpeta]");
const CENTRO = [7.12, -73.12];
const RADIO = 300;
const km = (la, lo) => 111.32 * Math.hypot(la - CENTRO[0], (lo - CENTRO[1]) * Math.cos((CENTRO[0] * Math.PI) / 180));

const fijas = new Set();
const dias = new Map();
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
      if (km(a / 2 + 0.25, b / 2 + 0.25) > RADIO) continue;
      // Tipo 0 es vegetación. Los demás son volcanes, industria o teas de gas, que siempre están encendidos.
      if (v[columna.type] !== "0") {
        fijas.add(`${Math.round(la * 50)},${Math.round(lo * 50)}`);
        continue;
      }
      if (v[columna.confidence] === "l") continue;
      const dia = v[columna.acq_date];
      if (!dias.has(dia)) dias.set(dia, new Map());
      dias.get(dia).set(`${a},${b}`, (dias.get(dia).get(`${a},${b}`) ?? 0) + 1);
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
  dias: Object.fromEntries([...dias].sort(([a], [b]) => a.localeCompare(b)).map(([dia, m]) => [dia, [...m].sort((x, y) => indice.get(x[0]) - indice.get(y[0])).map(([c, n]) => `${indice.get(c)}:${n}`).join(" ")])),
};
const destino = new URL("../../src/lib/red-monitoreo-incendios-historico.json", import.meta.url);
await writeFile(destino, `${JSON.stringify(salida)}\n`);
console.log(`${Object.keys(salida.dias).length} días, ${celdas.length} celdas, ${salida.fijas.length} fuentes fijas`);
