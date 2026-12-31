/**
 * «Datos satelitales»: lluvia, temperatura, viento, polvo y aerosoles sobre los 13 municipios. Se lee de fuentes abiertas
 * (NASA POWER, estaciones automáticas del IDEAM en datos.gov.co y el modelo CAMS de Copernicus) al abrir cada pantalla y se
 * guarda unas horas en memoria. Nada se escribe en la base y ninguna consulta lleva datos de la CDMB.
 * Si una fuente no responde, la función devuelve null y la pantalla lo dice.
 */
import base from "@/lib/red-monitoreo-satelite-base.json";
import alturas from "@/lib/red-monitoreo-alturas.json";
import { disponibleHasta, leerCeldas, type Celda } from "@/lib/red-monitoreo-zarr";
import { diasDelMes, factorEn, media, mesesEntre, ponderado, puesto, rectaPorAltura, sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";

const IMERG = "imerg/temporal/power_imerg_monthly_temporal_utc.zarr";
const MERRA_MES = "merra2/temporal/power_merra2_monthly_temporal_utc.zarr";
const MERRA_HORA = "merra2/temporal/power_merra2_hourly_temporal_utc.zarr";
const SYN = "syn1deg/temporal/power_syn1deg_monthly_temporal_utc.zarr";

/** Primer mes que se ofrece; el polvo empieza donde empieza el modelo. */
export const PRIMER_MES = "2001-01";
export const PRIMER_MES_POLVO = "2022-09";

export const ESTACIONES = base.estaciones;
export const NORMALES = base.normales;
export const MUNICIPIOS = base.municipios;

const anio = (mes: string) => Number(mes.slice(0, 4));
const numeroMes = (mes: string) => Number(mes.slice(5)) - 1;
const indice = (mes: string, primerAnio: number) => (anio(mes) - primerAnio) * 12 + numeroMes(mes);

async function intentar<T>(fuente: string, leer: () => Promise<T>): Promise<T | null> {
  try {
    return await leer();
  } catch (e) {
    console.error(`Datos satelitales: sin respuesta de ${fuente}`, e instanceof Error ? e.message : e);
    return null;
  }
}

/** El último mes completo hasta esa fecha. */
const mesCompleto = (fecha: string) => (Number(fecha.slice(8)) >= diasDelMes(fecha.slice(0, 7)) ? fecha.slice(0, 7) : sumarMeses(fecha.slice(0, 7), -1));

/** Hasta qué mes completo llega cada producto. Sin respuesta de la NASA, se supone el mes anterior. */
export async function ultimosMeses() {
  const anterior = sumarMeses(new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }).slice(0, 7), -1);
  const d = await intentar("la NASA", disponibleHasta);
  const de = (producto: string, serie: string) => {
    const fecha = d?.[producto]?.temporal?.[serie];
    const texto = typeof fecha === "string" ? fecha : fecha?.utc;
    const mes = texto ? mesCompleto(texto) : anterior;
    return mes > anterior ? anterior : mes;
  };
  return { lluvia: de("imerg", "monthly"), temperatura: de("merra2", "monthly"), viento: de("merra2", "hourly"), aerosoles: de("syn1deg", "monthly"), polvo: anterior };
}

// ── Lluvia ──────────────────────────────────────────────────────────────────

/** Fracción de cada celda que cae en cada municipio. */
type Fraccion = Record<string, number | undefined>;
const pesoDe = (c: { municipios: Fraccion }) => Object.values(c.municipios).reduce<number>((t, v) => t + (v ?? 0), 0);

/**
 * Lluvia estimada del mes: satélite IMERG ajustado con las normales 1991-2020 del IDEAM. El total, el puesto y la serie
 * son del municipio si se pide uno y de la jurisdicción si no.
 */
export function lluviaSatelite(mes: string, municipio?: string) {
  return intentar("la NASA", async () => {
    const meses = mesesEntre(PRIMER_MES, mes);
    const celdas = base.lluvia;
    const series = await leerCeldas(IMERG, "IMERG_PRECTOT", celdas.map((c): Celda => [c.i, c.j]), indice(PRIMER_MES, 1998), indice(mes, 1998));
    const mm = series.map((s, k) => s.map((v, t) => (v >= 0 ? v * diasDelMes(meses[t]) * celdas[k].factor[numeroMes(meses[t])] : NaN)));
    const zona = (peso: (c: (typeof celdas)[number]) => number) => {
      const pesos = celdas.map(peso);
      return {
        mm: (t: number) => ponderado(mm.map((s, k) => [s[t], pesos[k]])),
        normal: (m: number) => ponderado(celdas.map((c, k) => [c.normal[m], pesos[k]])),
      };
    };
    const parteDe = (nombre: string) => (c: (typeof celdas)[number]) => (c.municipios as Fraccion)[nombre] ?? 0;
    const elegida = zona(municipio ? parteDe(municipio) : pesoDe);
    const ultimo = meses.length - 1;
    if (!Number.isFinite(elegida.mm(ultimo))) return null;
    const m = numeroMes(mes);
    const iguales = meses.flatMap((x, t) => (numeroMes(x) === m ? [{ anio: anio(x), valor: elegida.mm(t) }] : []));
    return {
      mes,
      total: { mm: elegida.mm(ultimo), normal: elegida.normal(m) },
      puesto: puesto(iguales, anio(mes)),
      /** Cuántas celdas del satélite suma el municipio; menos de 1 es un municipio más pequeño que una celda. */
      celdas: municipio ? celdas.reduce((t, c) => t + parteDe(municipio)(c), 0) : undefined,
      municipios: base.municipios.map((nombre) => {
        const z = zona(parteDe(nombre));
        return { municipio: nombre, mm: z.mm(ultimo), normal: z.normal(m) };
      }),
      serie: meses.slice(-24).map((x) => ({ mes: x, mm: elegida.mm(meses.indexOf(x)), normal: elegida.normal(numeroMes(x)) })),
    };
  });
}

/** Lluvia sumada de varios meses completos, y lo normal de esos mismos meses. Un mes sin dato del satélite no cuenta en ninguna de las dos. */
export function lluviaMeses(desde: string, hasta: string) {
  return intentar("la NASA", async () => {
    const meses = mesesEntre(desde, hasta);
    const celdas = base.lluvia;
    const series = await leerCeldas(IMERG, "IMERG_PRECTOT", celdas.map((c): Celda => [c.i, c.j]), indice(desde, 1998), indice(hasta, 1998));
    const zona = (peso: (c: (typeof celdas)[number]) => number) => {
      const pesos = celdas.map(peso);
      return meses.reduce(
        (t, mes, k) => {
          const m = numeroMes(mes);
          const mm = ponderado(series.map((s, i) => [s[k] >= 0 ? s[k] * diasDelMes(mes) * celdas[i].factor[m] : NaN, pesos[i]]));
          return Number.isFinite(mm) ? { mm: t.mm + mm, normal: t.normal + ponderado(celdas.map((c, i) => [c.normal[m], pesos[i]])), meses: t.meses + 1 } : t;
        },
        { mm: 0, normal: 0, meses: 0 },
      );
    };
    const total = zona(pesoDe);
    if (!total.meses) return null;
    return { total, municipios: base.municipios.map((municipio) => ({ municipio, ...zona((c) => (c.municipios as Fraccion)[municipio] ?? 0) })) };
  });
}

/** La estimación de toda la jurisdicción, mes por mes; los meses sin dato del satélite no salen. */
export function lluviaZonaPorMes(desde: string, hasta: string) {
  return intentar("la NASA", async () => {
    const celdas = base.lluvia;
    const series = await leerCeldas(IMERG, "IMERG_PRECTOT", celdas.map((c): Celda => [c.i, c.j]), indice(desde, 1998), indice(hasta, 1998));
    const pesos = celdas.map(pesoDe);
    return mesesEntre(desde, hasta).flatMap((mes, k) => {
      const mm = ponderado(series.map((s, i) => [s[k] >= 0 ? s[k] * diasDelMes(mes) * celdas[i].factor[numeroMes(mes)] : NaN, pesos[i]]));
      return Number.isFinite(mm) ? [{ mes, mm, normal: ponderado(celdas.map((c, i) => [c.normal[numeroMes(mes)], pesos[i]])) }] : [];
    });
  });
}

/** La misma estimación, mes por mes y municipio por municipio. */
export function lluviaPorMes(desde: string, hasta: string) {
  return intentar("la NASA", async () => {
    const celdas = base.lluvia;
    const series = await leerCeldas(IMERG, "IMERG_PRECTOT", celdas.map((c): Celda => [c.i, c.j]), indice(desde, 1998), indice(hasta, 1998));
    return mesesEntre(desde, hasta).map((mes, k) => ({
      mes,
      municipios: base.municipios.map((municipio) => ({ municipio, mm: ponderado(series.map((s, i) => [s[k] >= 0 ? s[k] * diasDelMes(mes) * celdas[i].factor[numeroMes(mes)] : NaN, (celdas[i].municipios as Fraccion)[municipio] ?? 0])), normal: ponderado(celdas.map((c) => [c.normal[numeroMes(mes)], (c.municipios as Fraccion)[municipio] ?? 0])) })),
    }));
  });
}

// ── Estaciones del IDEAM ────────────────────────────────────────────────────

const VIGENCIA_IDEAM = 6 * 3_600_000;
type Fila = Record<string, string>;
const memoria = globalThis as typeof globalThis & { ideamDatos?: Map<string, { hasta: number; dato: Promise<Fila[]> }> };

/** Resumen de un mes en las estaciones automáticas de la jurisdicción, tal como lo publica el IDEAM en datos.gov.co. */
function ideam(conjunto: string, select: string, group: string, mes: string): Promise<Fila[] | null> {
  const codigos = base.estaciones.map((e) => `'${e.codigo}'`).join(",");
  const url = `https://www.datos.gov.co/resource/${conjunto}.json?${new URLSearchParams({
    $select: select,
    // Con `between` y los códigos exactos la consulta usa el índice del portal y responde en segundos.
    $where: `codigoestacion in(${codigos}) and fechaobservacion between '${mes}-01T00:00:00' and '${mes}-${diasDelMes(mes)}T23:59:59'`,
    $group: group,
    $limit: "2000",
  })}`;
  const mapa = (memoria.ideamDatos ??= new Map());
  let previo = mapa.get(url);
  if (!previo || previo.hasta < Date.now()) {
    const dato = fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60_000) }).then((r) => {
      if (!r.ok) throw new Error(`datos.gov.co respondió ${r.status}`);
      return r.json() as Promise<Fila[]>;
    });
    previo = { hasta: Date.now() + VIGENCIA_IDEAM, dato };
    mapa.set(url, previo);
    dato.catch(() => mapa.delete(url));
    if (mapa.size > 60) mapa.delete(mapa.keys().next().value!);
  }
  return intentar("el IDEAM", () => previo.dato);
}

const estacionDe = new Map(base.estaciones.map((e) => [e.codigo, e]));
const DIAS = "count(distinct date_trunc_ymd(fechaobservacion)) as dias";
/** Un mes con dato en menos de nueve de cada diez días no se compara. */
const completo = (dias: number, mes: string) => dias >= 0.85 * diasDelMes(mes);

/** Cada estación con su resumen, en orden de nombre. */
function porEstacion<T>(filas: Fila[], leer: (f: Fila) => T) {
  return filas
    .flatMap((f) => {
      const e = estacionDe.get(f.codigoestacion);
      return e ? [{ ...e, ...leer(f) }] : [];
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export async function lluviaMedida(mes: string) {
  const filas = await ideam("s54a-sgyg", `codigoestacion,sum(valorobservado) as mm,${DIAS}`, "codigoestacion", mes);
  if (!filas) return null;
  const estaciones = porEstacion(filas, (f) => ({ mm: Number(f.mm), dias: Number(f.dias), completo: completo(Number(f.dias), mes) })).filter((e) => e.mm >= 0 && e.mm < 2000);
  const t = indice(mes, 1998);
  const celdas = estaciones.map((e): Celda => [Math.round((e.lat + 89.95) / 0.1), Math.round((e.lon + 179.95) / 0.1)]);
  const satelite = celdas.length ? await intentar("la NASA", () => leerCeldas(IMERG, "IMERG_PRECTOT", celdas, t, t)) : [];
  return estaciones.map((e, k) => {
    const v = satelite?.[k]?.[0] ?? NaN;
    return { ...e, satelite: v >= 0 ? v * diasDelMes(mes) * factorEn(base.normales, e.lat, e.lon, numeroMes(mes)) : NaN };
  });
}

export async function temperaturaMedida(mes: string) {
  const filas = await ideam("sbwg-7ju4", `codigoestacion,avg(valorobservado) as media,min(valorobservado) as minima,max(valorobservado) as maxima,${DIAS}`, "codigoestacion", mes);
  return filas && porEstacion(filas, (f) => ({ media: Number(f.media), minima: Number(f.minima), maxima: Number(f.maxima), dias: Number(f.dias), completo: completo(Number(f.dias), mes) }));
}

/**
 * Temperatura media del mes estimada en cada municipio con las estaciones de la jurisdicción y la altura del terreno: en la
 * cabecera y en las alturas que encierran la mayor parte del municipio. Cuenta las estaciones con la mitad del mes o más.
 */
export async function temperaturaPorMunicipio(mes: string) {
  const filas = await temperaturaMedida(mes);
  if (!filas) return null;
  const deEstacion = alturas.estaciones as Record<string, number | null>;
  const usadas = filas.flatMap((e) => {
    const altura = deEstacion[e.codigo];
    return altura != null && e.dias >= diasDelMes(mes) / 2 && e.media > 0 && e.media < 40 ? [{ altura, media: e.media }] : [];
  });
  const en = rectaPorAltura(usadas);
  if (!en) return null;
  const deMunicipio = alturas.municipios as Record<string, { cabecera: number; baja: number; alta: number }>;
  return {
    estaciones: usadas.length,
    municipios: base.municipios.map((municipio) => {
      const a = deMunicipio[municipio];
      return { municipio, altura: a.cabecera, cabecera: en(a.cabecera), fria: en(a.alta), calida: en(a.baja) };
    }),
  };
}

/** Frecuencia de la dirección por sector de 45° y velocidad media y máxima de cada estación. */
export async function vientoMedido(mes: string) {
  const sector = "((valorobservado::number+22.5)/45) - (((valorobservado::number+22.5)/45) % 1)";
  const [direcciones, velocidades] = await Promise.all([
    ideam("kiw7-v9ta", `codigoestacion,${sector} as sector,count(*) as n`, "codigoestacion,sector", mes),
    ideam("sgfv-3yp8", `codigoestacion,avg(valorobservado) as media,max(valorobservado) as maxima,${DIAS}`, "codigoestacion", mes),
  ]);
  if (!direcciones || !velocidades) return null;
  return porEstacion(velocidades, (f) => {
    const sectores = Array<number>(8).fill(0);
    for (const d of direcciones) {
      if (d.codigoestacion !== f.codigoestacion) continue;
      const k = Math.round(Number(d.sector));
      if (k >= 0 && k <= 8) sectores[k % 8] += Number(d.n);
    }
    return { sectores, media: Number(f.media), maxima: Number(f.maxima), dias: Number(f.dias), completo: completo(Number(f.dias), mes) };
  }).filter((e) => e.sectores.some((n) => n > 0));
}

// ── Temperatura y viento de la NASA (modelo MERRA-2) ────────────────────────

/** Cuánto se aparta el mes de lo normal (promedio 1991-2020 del mismo mes, el periodo de las normales del IDEAM), sobre la jurisdicción. */
export function temperaturaSatelite(mes: string) {
  return intentar("la NASA", async () => {
    const meses = mesesEntre("1991-01", mes);
    const series = await leerCeldas(MERRA_MES, "T2M", base.merra.map((c): Celda => [c.i, c.j]), indice("1991-01", 1981), indice(mes, 1981));
    const t2m = meses.map((_, t) => ponderado(series.map((s, k) => [s[t] > -90 ? s[t] : NaN, base.merra[k].peso])));
    const normal = Array.from({ length: 12 }, (_, m) => media(meses.flatMap((x, t) => (numeroMes(x) === m && anio(x) <= 2020 ? [t2m[t]] : []))));
    const anomalia = meses.map((x, t) => t2m[t] - normal[numeroMes(x)]);
    if (!Number.isFinite(anomalia[meses.length - 1])) return null;
    return {
      mes,
      anomalia: anomalia[meses.length - 1],
      puesto: puesto(meses.flatMap((x, t) => (numeroMes(x) === numeroMes(mes) && anio(x) >= anio(PRIMER_MES) ? [{ anio: anio(x), valor: t2m[t] }] : [])), anio(mes)),
      serie: meses.slice(-24).map((x) => ({ mes: x, anomalia: anomalia[meses.indexOf(x)] })),
    };
  });
}

/** Viento del modelo de la NASA en la celda que más cubre la jurisdicción, hora por hora del mes en hora de Colombia. */
export function vientoSatelite(mes: string) {
  return intentar("la NASA", async () => {
    const celda = base.merra.reduce((a, b) => (b.peso > a.peso ? b : a));
    const desde = (Date.UTC(anio(mes), numeroMes(mes), 1, 5) - Date.UTC(1980, 11, 31)) / 3_600_000;
    const hasta = desde + diasDelMes(mes) * 24 - 1;
    const [[direccion], [velocidad]] = await Promise.all(["WD10M", "WS10M"].map((v) => leerCeldas(MERRA_HORA, v, [[celda.i, celda.j]], desde, hasta)));
    const sectores = Array<number>(8).fill(0);
    const velocidades: number[] = [];
    direccion.forEach((g, t) => {
      if (!(g >= 0) || !(velocidad[t] >= 0)) return;
      sectores[Math.floor(((g + 22.5) % 360) / 45)]++;
      velocidades.push(velocidad[t]);
    });
    if (velocidades.length < 24 * 20) return null;
    return { sectores, media: media(velocidades), maxima: Math.max(...velocidades), lat: celda.lat, lon: celda.lon };
  });
}

// ── Polvo (CAMS, Copernicus) y aerosoles (CERES, NASA) ──────────────────────

/** Centro aproximado de la jurisdicción, para el modelo de polvo, cuya celda mide unos 40 km. */
const CENTRO = { lat: 7.25, lon: -73.12 };

/** Polvo mineral en superficie que estima el modelo CAMS: cada día del mes y el promedio de cada mes. */
export function polvoModelo(mes: string) {
  return intentar("el modelo de polvo", async () => {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?${new URLSearchParams({
      latitude: String(CENTRO.lat),
      longitude: String(CENTRO.lon),
      hourly: "dust",
      domains: "cams_global",
      timezone: "America/Bogota",
      start_date: `${PRIMER_MES_POLVO}-01`,
      end_date: `${mes}-${diasDelMes(mes)}`,
    })}`;
    const r = await fetch(url, { next: { revalidate: 21_600 }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`Respondió ${r.status}`);
    const { hourly } = (await r.json()) as { hourly: { time: string[]; dust: (number | null)[] } };
    const porDia = new Map<string, number[]>();
    hourly.time.forEach((t, i) => {
      const v = hourly.dust[i];
      if (v === null) return;
      const dia = t.slice(0, 10);
      if (!porDia.has(dia)) porDia.set(dia, []);
      porDia.get(dia)!.push(v);
    });
    const dias = [...porDia].filter(([, v]) => v.length >= 18).map(([fecha, v]) => ({ fecha, valor: media(v) }));
    const porMes = Map.groupBy(dias, (d) => d.fecha.slice(0, 7));
    const meses = [...porMes].filter(([, v]) => v.length >= 20).map(([m, v]) => ({ mes: m, valor: media(v.map((d) => d.valor)) }));
    const delMes = dias.filter((d) => d.fecha.startsWith(mes));
    const actual = meses.find((m) => m.mes === mes);
    if (!actual) return null;
    const iguales = meses.filter((m) => numeroMes(m.mes) === numeroMes(mes) && m.mes !== mes);
    return { mes, valor: actual.valor, anteriores: iguales.length ? { media: media(iguales.map((m) => m.valor)), anios: iguales.length } : null, dias: delMes, serie: meses.slice(-24) };
  });
}

/** Espesor óptico de aerosoles (polvo, humo y sal en toda la columna de aire) que mide la NASA, frente a 2001-2020. */
export function aerosolesSatelite(mes: string) {
  return intentar("la NASA", async () => {
    const meses = mesesEntre(PRIMER_MES, mes);
    const series = await leerCeldas(SYN, "AOD_55_ADJ", base.aerosoles.map((c): Celda => [c.i, c.j]), indice(PRIMER_MES, 2001), indice(mes, 2001));
    const aod = meses.map((_, t) => ponderado(series.map((s, k) => [s[t] >= 0 ? s[t] : NaN, base.aerosoles[k].peso])));
    const normal = Array.from({ length: 12 }, (_, m) => media(meses.flatMap((x, t) => (numeroMes(x) === m && anio(x) <= 2020 ? [aod[t]] : []))));
    if (!Number.isFinite(aod[meses.length - 1])) return null;
    return {
      mes,
      valor: aod[meses.length - 1],
      normal: normal[numeroMes(mes)],
      serie: meses.slice(-24).map((x) => ({ mes: x, valor: aod[meses.indexOf(x)], normal: normal[numeroMes(x)] })),
    };
  });
}
