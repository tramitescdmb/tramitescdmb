import { contornoJurisdiccion, kilometrosAJurisdiccion, municipioEnJurisdiccion } from "@/lib/jurisdiccion-cdmb-servidor";
import { sumarDias } from "@/lib/red-monitoreo";
import historico from "@/lib/red-monitoreo-incendios-historico.json";

/**
 * Incendios que detecta el satélite NOAA-20 (sensor VIIRS) a 300 km o menos de la jurisdicción de la CDMB, contados por día y
 * por celdas de medio grado, y por municipio los que caen dentro de ella. El archivo histórico lo arma scripts/red-monitoreo/incendios-historicos.mjs; los últimos siete días se leen de
 * la NASA. La consulta no lleva ningún dato de la CDMB.
 */
/** Kilómetros desde el límite de la jurisdicción. */
export const RADIO = 300;
export const RADIO_CERCA = 100;
/** Días que se suman: el humo de un incendio sigue en la región después de apagado. */
export const DIAS_INCENDIOS = 5;
export const ARCHIVO = { desde: historico.desde, hasta: historico.hasta };
const FUENTE = "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_America_7d.csv";

/** Detecciones de un día: por celda («latitud,longitud» de la esquina, en medios grados) y por municipio de la jurisdicción. */
export type DiaIncendios = { celdas: Record<string, number>; municipios: Record<string, number> };
export type Incendios = {
  dias: Map<string, DiaIncendios>;
  /** Días completos de la lectura reciente; null si la NASA no ha respondido. */
  reciente: { desde: string; hasta: string } | null;
  consultado: string | null;
};

export const centroCelda = (celda: string): [number, number] => {
  const [a, b] = celda.split(",").map(Number);
  return [a / 2 + 0.25, b / 2 + 0.25];
};
const DISTANCIAS = new Map(historico.celdas.map((c) => [c, kilometrosAJurisdiccion(...centroCelda(c))]));
const FIJAS = new Set(historico.fijas);
export const MUNICIPIOS = historico.municipios;
let lineas: [number, number][][] | null = null;
/** Las líneas a 100 y a 300 km del límite, para el mapa. */
export const contornos = () => (lineas ??= [contornoJurisdiccion(RADIO_CERCA), contornoJurisdiccion(RADIO)]);

const contar = (texto: string | undefined, nombres: string[]): Record<string, number> =>
  Object.fromEntries(
    (texto ?? "").split(" ").filter(Boolean).map((t) => {
      const [i, n] = t.split(":").map(Number);
      return [nombres[i], n];
    }),
  );
const delArchivo = () =>
  new Map<string, DiaIncendios>(Object.entries(historico.dias).map(([dia, texto]) => [dia, { celdas: contar(texto, historico.celdas), municipios: contar((historico.enMunicipios as Record<string, string>)[dia], historico.municipios) }]));

/** Lee el archivo de siete días de la NASA con las mismas reglas del histórico: sin confianza baja y sin fuentes fijas. */
export function leerRecientes(csv: string): Record<string, DiaIncendios> {
  const [cabeza, ...filas] = csv.trim().split(/\r?\n/);
  const columnas = cabeza.split(",");
  const [la, lo, dia, confianza] = ["latitude", "longitude", "acq_date", "confidence"].map((c) => columnas.indexOf(c));
  if ([la, lo, dia, confianza].includes(-1)) throw new Error("El archivo de incendios de la NASA cambió de formato");
  const salida: Record<string, DiaIncendios> = {};
  for (const fila of filas) {
    const v = fila.split(",");
    const [x, y] = [Number(v[la]), Number(v[lo])];
    if (!/^\d{4}-\d\d-\d\d$/.test(v[dia] ?? "")) continue;
    const delDia = (salida[v[dia]] ??= { celdas: {}, municipios: {} });
    const celda = `${Math.floor(x * 2)},${Math.floor(y * 2)}`;
    if (v[confianza].startsWith("l") || !DISTANCIAS.has(celda) || FIJAS.has(`${Math.round(x * 50)},${Math.round(y * 50)}`)) continue;
    delDia.celdas[celda] = (delDia.celdas[celda] ?? 0) + 1;
    const municipio = DISTANCIAS.get(celda)! < RADIO_CERCA ? municipioEnJurisdiccion(x, y) : null;
    if (municipio) delDia.municipios[municipio] = (delDia.municipios[municipio] ?? 0) + 1;
  }
  return salida;
}

type Lectura = { dias: Record<string, DiaIncendios>; consultado: string };
const VIGENCIA = 3 * 3_600_000;
/** Si la NASA no responde, no se vuelve a intentar antes de este tiempo. */
const REINTENTO = 2 * 60_000;
/** Lo que una pantalla espera la primera lectura. Después abre sin ella, y la consulta sigue por su cuenta. */
const ESPERA = 4000;
// En `globalThis`: el servidor puede cargar este módulo una vez por cada pantalla.
const memoria = globalThis as typeof globalThis & { incendiosNasa?: { lectura: Lectura | null; proxima: number; enCurso: Promise<void> | null } };

async function consultar(): Promise<Lectura> {
  const r = await fetch(FUENTE, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
  return { dias: leerRecientes(await r.text()), consultado: new Date().toISOString() };
}

/** Pide la lectura reciente si ya venció, sin esperarla. Mientras llega la nueva se usa la anterior. */
export function prepararIncendios() {
  const m = (memoria.incendiosNasa ??= { lectura: null, proxima: 0, enCurso: null });
  if (!m.enCurso && Date.now() >= m.proxima) {
    m.enCurso = consultar()
      .then((lectura) => {
        m.lectura = lectura;
        m.proxima = Date.now() + VIGENCIA;
      })
      .catch((e) => {
        m.proxima = Date.now() + REINTENTO;
        console.error("Incendios: sin respuesta de la NASA", e);
      })
      .finally(() => {
        m.enCurso = null;
      });
  }
  return m;
}

/** El primer día y el último del archivo reciente están incompletos: solo cuentan los del medio, anteriores a hoy. */
export async function incendiosHasta(hoy: string): Promise<Incendios> {
  const dias = delArchivo();
  const m = prepararIncendios();
  if (!m.lectura && m.enCurso) {
    let reloj: NodeJS.Timeout;
    await Promise.race([m.enCurso, new Promise((r) => (reloj = setTimeout(r, ESPERA)))]).finally(() => clearTimeout(reloj));
  }
  // Una lectura de hace más de un día ya no cubre los últimos días.
  if (!m.lectura || Date.now() - Date.parse(m.lectura.consultado) > 86_400_000) return { dias, reciente: null, consultado: null };
  const { dias: ultimos, consultado } = m.lectura;
  const completos = Object.keys(ultimos).sort().slice(1).filter((d) => d < hoy);
  for (const d of completos) dias.set(d, ultimos[d]);
  return { dias, reciente: completos.length ? { desde: completos[0], hasta: completos[completos.length - 1] } : null, consultado };
}

export const cubierto = (i: Incendios, dia: string) => (dia >= ARCHIVO.desde && dia <= ARCHIVO.hasta) || (i.reciente !== null && dia >= i.reciente.desde && dia <= i.reciente.hasta);

/** Detecciones de los cinco días que terminan en `hasta`, en la jurisdicción y a menos de 100 km de ella, y entre 100 y 300 km. Null si falta un día en las fuentes. */
export function conteo(i: Incendios, hasta: string): [number, number] | null {
  const suma: [number, number] = [0, 0];
  for (let k = 0; k < DIAS_INCENDIOS; k++) {
    const dia = sumarDias(hasta, -k);
    if (!cubierto(i, dia)) return null;
    for (const [celda, n] of Object.entries(i.dias.get(dia)?.celdas ?? {})) suma[DISTANCIAS.get(celda)! < RADIO_CERCA ? 0 : 1] += n;
  }
  return suma;
}

export type Celda = { latitud: number; longitud: number; n: number };

/** Detecciones entre dos fechas, para el mapa: por celda y en cada distancia. Los días sin archivo no suman. */
export function detecciones(i: Incendios, desde: string, hasta: string): { cerca: number; lejos: number; celdas: Celda[] } {
  const suma = new Map<string, number>();
  for (const [dia, { celdas }] of i.dias) if (dia >= desde && dia <= hasta) for (const [celda, n] of Object.entries(celdas)) suma.set(celda, (suma.get(celda) ?? 0) + n);
  const total = (dentro: boolean) => [...suma].reduce((s, [celda, n]) => (DISTANCIAS.get(celda)! < RADIO_CERCA === dentro ? s + n : s), 0);
  return {
    cerca: total(true),
    lejos: total(false),
    celdas: [...suma].map(([celda, n]) => ({ latitud: centroCelda(celda)[0], longitud: centroCelda(celda)[1], n })).sort((a, b) => b.n - a.n),
  };
}

/** Los días de un periodo que la NASA todavía no publica: entre el archivo anual y la lectura reciente. */
export function sinArchivo(i: Incendios, desde: string, hasta: string): { desde: string; hasta: string } | null {
  const [a, b] = [sumarDias(ARCHIVO.hasta, 1), i.reciente ? sumarDias(i.reciente.desde, -1) : hasta];
  const hueco = { desde: a > desde ? a : desde, hasta: b < hasta ? b : hasta };
  return hueco.desde <= hueco.hasta ? hueco : null;
}

/** Detecciones dentro de la jurisdicción entre dos fechas, de los 13 municipios, de mayor a menor. */
export function porMunicipio(i: Incendios, desde: string, hasta: string): { municipio: string; n: number }[] {
  const suma = new Map(MUNICIPIOS.map((m) => [m, 0]));
  for (const [dia, { municipios }] of i.dias) if (dia >= desde && dia <= hasta) for (const [m, n] of Object.entries(municipios)) suma.set(m, suma.get(m)! + n);
  return [...suma].map(([municipio, n]) => ({ municipio, n })).sort((a, b) => b.n - a.n || a.municipio.localeCompare(b.municipio, "es"));
}
