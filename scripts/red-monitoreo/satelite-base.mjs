/**
 * Arma src/lib/red-monitoreo-satelite-base.json: las celdas de la NASA que cubren los 13 municipios, las normales de lluvia
 * 1991-2020 del IDEAM con que se ajusta el satélite IMERG y las estaciones automáticas de la jurisdicción. Correrlo solo
 * si cambian las normales, los límites o las estaciones:
 *   node scripts/red-monitoreo/satelite-base.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { puntoEnGeometria } from "../../src/lib/jurisdiccion-cdmb.ts";
import { leerCeldas } from "../../src/lib/red-monitoreo-zarr.ts";

const jurisdiccion = JSON.parse(await readFile(new URL("../../public/geo/municipios_cdmb.geojson", import.meta.url), "utf8"));
const municipios = jurisdiccion.features.map((f) => f.properties.nombre).sort((a, b) => a.localeCompare(b, "es"));
const sinTildes = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const municipioDe = (nombre) => municipios.find((m) => sinTildes(m) === sinTildes(nombre));

const datos = async (conjunto, consulta) => {
  const r = await fetch(`https://www.datos.gov.co/resource/${conjunto}.json?${new URLSearchParams(consulta)}`);
  if (!r.ok) throw new Error(`datos.gov.co respondió ${r.status}`);
  return r.json();
};
const enMunicipios = `municipio in(${municipios.map((m) => `'${m}'`).join(",")})`;

/** Celdas de una malla que tocan la jurisdicción, con la fracción de cada una que cae en cada municipio. */
function celdas(lat0, dLat, lon0, dLon) {
  const salida = [];
  const N = 20;
  for (let i = Math.floor((6.5 - lat0) / dLat); i <= Math.ceil((8.3 - lat0) / dLat); i++) {
    for (let j = Math.floor((-74.3 - lon0) / dLon); j <= Math.ceil((-72.3 - lon0) / dLon); j++) {
      const [lat, lon] = [lat0 + i * dLat, lon0 + j * dLon];
      const cuenta = {};
      for (let a = 0; a < N; a++) {
        for (let b = 0; b < N; b++) {
          const f = jurisdiccion.features.find((x) => puntoEnGeometria(lat + ((a + 0.5) / N - 0.5) * dLat, lon + ((b + 0.5) / N - 0.5) * dLon, x.geometry));
          if (f) cuenta[f.properties.nombre] = (cuenta[f.properties.nombre] ?? 0) + 1 / (N * N);
        }
      }
      if (Object.keys(cuenta).length) salida.push({ i, j, lat: +lat.toFixed(4), lon: +lon.toFixed(4), municipios: Object.fromEntries(Object.entries(cuenta).map(([m, v]) => [m, +v.toFixed(4)])) });
    }
  }
  return salida;
}
const peso = (c) => +Object.values(c.municipios).reduce((t, v) => t + v, 0).toFixed(4);

const imerg = celdas(-89.95, 0.1, -179.95, 0.1);
const merra = celdas(-90, 0.5, -180, 0.625).map((c) => ({ i: c.i, j: c.j, lat: c.lat, lon: c.lon, peso: peso(c) }));
const aerosoles = celdas(-89.5, 1, -179.5, 1).map((c) => ({ i: c.i, j: c.j, lat: c.lat, lon: c.lon, peso: peso(c) }));

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const filas = await datos("nsz2-kzcq", { $where: `departamento='Santander' and periodo='1991-2020' and ${enMunicipios}`, $limit: "500" });
const normales = filas.filter((f) => f.par_metro === "PRECIPITACIÓN").map((f) => ({ nombre: f.estaci_n.replace(/\s+/g, " ").trim(), municipio: municipioDe(f.municipio), lat: Number(f.latitud), lon: Number(f.longitud), mm: MESES.map((m) => Number(f[m])) }));
if (normales.length < 15) throw new Error(`Solo llegaron ${normales.length} normales de lluvia`);

// Promedio 2001-2020 de cada mes según el satélite, en las celdas de la jurisdicción y en las de las estaciones.
const indices = (p) => [Math.round((p.lat + 89.95) / 0.1), Math.round((p.lon + 179.95) / 0.1)];
const desde = (2001 - 1998) * 12;
const series = await leerCeldas("imerg/temporal/power_imerg_monthly_temporal_utc.zarr", "IMERG_PRECTOT", [...imerg.map((c) => [c.i, c.j]), ...normales.map(indices)], desde, desde + 20 * 12 - 1);
const clima = series.map((s) =>
  MESES.map((_, m) => {
    const dias = (anio) => new Date(Date.UTC(anio, m + 1, 0)).getUTCDate();
    const valores = Array.from({ length: 20 }, (_, a) => s[a * 12 + m] * dias(2001 + a));
    if (valores.some((v) => !(v >= 0))) throw new Error("El satélite tiene meses sin dato entre 2001 y 2020");
    return valores.reduce((t, v) => t + v, 0) / 20;
  }),
);
const factores = normales.map((n, k) => ({ lat: n.lat, lon: n.lon, f: n.mm.map((mm, m) => mm / clima[imerg.length + k][m]) }));
/** El ajuste de un punto: promedio de los de las estaciones, con más peso las cercanas. */
const factor = (lat, lon, m) => {
  const w = factores.map((e) => 1 / Math.max((lat - e.lat) ** 2 + (lon - e.lon) ** 2, 1e-4));
  return factores.reduce((t, e, k) => t + w[k] * e.f[m], 0) / w.reduce((t, v) => t + v, 0);
};

const catalogo = await datos("hp9r-jxuu", { $where: `departamento='Santander' and estado='Activa' and ${enMunicipios}`, $limit: "500" });
const ENTIDADES = [[/MESETA DE BUCARAMANGA|CDMB/i, "CDMB"], [/IDEAM|HIDROLOG/i, "IDEAM"], [/ALCALD/i, "Alcaldía de Bucaramanga"], [/ISAG/i, "ISAGÉN"]];
/** El catálogo del IDEAM escribe los nombres en mayúsculas, sin algunas tildes y con el artículo al final. */
const ARREGLOS = { "Naranjo El": "El Naranjo", "Vivero Surata": "Vivero Suratá", "Santurban (El Salado)": "Santurbán (El Salado)", "La Judia": "La Judía", Cdmb: "CDMB", Sena: "SENA" };
const titulo = (t) => {
  const n = t.toLocaleLowerCase("es").replace(/(^|[\s(])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("es")).replace(/(?<=\s)(De|A|Vía)(?=\s)/g, (p) => p.toLocaleLowerCase("es"));
  return Object.entries(ARREGLOS).reduce((x, [mal, bien]) => x.replace(new RegExp(`(?<!\\p{L})${mal.replace(/[()]/g, "\\$&")}(?!\\p{L})`, "u"), bien), n);
};
const registradas = [...new Map(catalogo
  .filter((e) => e.tecnologia?.startsWith("Autom") && !e.categoria.startsWith("Limni"))
  .map((e) => [e.codigo.padStart(10, "0"), {
    codigo: e.codigo.padStart(10, "0"),
    nombre: titulo(e.nombre.replace(/\[.*$/, "").replace(/\s*-\s*AUT\s*$/i, "").replace(/\s+AUT\s*$/i, "").replace(/\s+/g, " ").trim()),
    municipio: municipioDe(e.municipio),
    lat: +Number(e.latitud).toFixed(5),
    lon: +Number(e.longitud).toFixed(5),
    entidad: ENTIDADES.find(([re]) => re.test(e.entidad ?? ""))?.[1] ?? "Otra entidad",
  }])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
// Las estaciones del IDEAM con normal publicada (a menos de 2 km) permiten comparar lo medido con lo normal.
const temperaturas = filas.filter((f) => f.par_metro === "TEMPERATURA MEDIA");
const cercana = (lista, e) => lista.find((n) => Math.hypot(Number(n.latitud ?? n.lat) - e.lat, Number(n.longitud ?? n.lon) - e.lon) < 0.018);
const estaciones = registradas.map((e) => {
  if (e.entidad !== "IDEAM") return e;
  const lluvia = cercana(normales, e);
  const temperatura = cercana(temperaturas, e);
  return { ...e, ...(lluvia && { lluviaNormal: lluvia.mm }), ...(temperatura && { temperaturaNormal: MESES.map((m) => Number(temperatura[m])) }) };
});

const redondo = (v, n = 1) => +v.toFixed(n);
await writeFile(
  new URL("../../src/lib/red-monitoreo-satelite-base.json", import.meta.url),
  JSON.stringify({
    generado: new Date().toISOString().slice(0, 10),
    municipios,
    lluvia: imerg.map((c, k) => ({ i: c.i, j: c.j, lat: c.lat, lon: c.lon, municipios: c.municipios, factor: MESES.map((_, m) => redondo(factor(c.lat, c.lon, m), 4)), normal: MESES.map((_, m) => redondo(clima[k][m] * factor(c.lat, c.lon, m))) })),
    normales: factores.map((f, k) => ({ nombre: normales[k].nombre, municipio: normales[k].municipio, lat: f.lat, lon: f.lon, factor: f.f.map((v) => redondo(v, 4)) })),
    merra,
    aerosoles,
    estaciones,
  }) + "\n",
);
console.log(`${imerg.length} celdas de lluvia, ${normales.length} normales, ${merra.length} celdas MERRA-2, ${aerosoles.length} de aerosoles, ${estaciones.length} estaciones automáticas`);
