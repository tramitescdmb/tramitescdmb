import { unstable_cache } from "next/cache";
import { sumarDias } from "@/lib/red-monitoreo";
import historico from "@/lib/red-monitoreo-incendios-historico.json";

/**
 * Incendios que detecta el satélite NOAA-20 (sensor VIIRS) a 300 km o menos de Bucaramanga, contados por día y por celdas de
 * medio grado. El archivo histórico lo arma scripts/red-monitoreo/incendios-historicos.mjs; los últimos siete días se leen de
 * la NASA. La consulta no lleva ningún dato de la CDMB.
 */
export const CENTRO = { latitud: 7.12, longitud: -73.12 };
export const RADIO = 300;
export const RADIO_CERCA = 100;
/** Días que se suman: el humo de un incendio sigue en la región después de apagado. */
export const DIAS_INCENDIOS = 5;
export const ARCHIVO = { desde: historico.desde, hasta: historico.hasta };
const FUENTE = "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_America_7d.csv";

/** Detecciones de un día por celda: «latitud,longitud» de la esquina, en medios grados. */
export type DiaIncendios = Record<string, number>;
export type Incendios = {
  dias: Map<string, DiaIncendios>;
  /** Días completos de la lectura reciente; null si la NASA no respondió. */
  reciente: { desde: string; hasta: string } | null;
  consultado: string | null;
};

const kilometros = (la: number, lo: number) => 111.32 * Math.hypot(la - CENTRO.latitud, (lo - CENTRO.longitud) * Math.cos((CENTRO.latitud * Math.PI) / 180));
export const centroCelda = (celda: string): [number, number] => {
  const [a, b] = celda.split(",").map(Number);
  return [a / 2 + 0.25, b / 2 + 0.25];
};
const DISTANCIAS = new Map(historico.celdas.map((c) => [c, kilometros(...centroCelda(c))]));
const FIJAS = new Set(historico.fijas);

const delArchivo = () =>
  new Map<string, DiaIncendios>(
    Object.entries(historico.dias).map(([dia, texto]) => [
      dia,
      Object.fromEntries(
        texto.split(" ").map((t) => {
          const [i, n] = t.split(":").map(Number);
          return [historico.celdas[i], n];
        }),
      ),
    ]),
  );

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
    const delDia = (salida[v[dia]] ??= {});
    const celda = `${Math.floor(x * 2)},${Math.floor(y * 2)}`;
    if (v[confianza].startsWith("l") || !DISTANCIAS.has(celda) || FIJAS.has(`${Math.round(x * 50)},${Math.round(y * 50)}`)) continue;
    delDia[celda] = (delDia[celda] ?? 0) + 1;
  }
  return salida;
}

const consultar = unstable_cache(
  async () => {
    const r = await fetch(FUENTE, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
    if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
    return { dias: leerRecientes(await r.text()), consultado: new Date().toISOString() };
  },
  ["red-monitoreo-incendios-1"],
  { revalidate: 3 * 3600 },
);

/** El primer día y el último del archivo reciente están incompletos: solo cuentan los del medio, anteriores a hoy. */
export async function incendiosHasta(hoy: string): Promise<Incendios> {
  const dias = delArchivo();
  try {
    const { dias: ultimos, consultado } = await consultar();
    const completos = Object.keys(ultimos).sort().slice(1).filter((d) => d < hoy);
    for (const d of completos) dias.set(d, ultimos[d]);
    return { dias, reciente: completos.length ? { desde: completos[0], hasta: completos[completos.length - 1] } : null, consultado };
  } catch (e) {
    console.error("Incendios: sin respuesta de la NASA", e);
    return { dias, reciente: null, consultado: null };
  }
}

export const cubierto = (i: Incendios, dia: string) => (dia >= ARCHIVO.desde && dia <= ARCHIVO.hasta) || (i.reciente !== null && dia >= i.reciente.desde && dia <= i.reciente.hasta);

/** Detecciones de los cinco días que terminan en `hasta`, a menos de 100 km y entre 100 y 300 km. Null si falta un día en las fuentes. */
export function conteo(i: Incendios, hasta: string): [number, number] | null {
  const suma: [number, number] = [0, 0];
  for (let k = 0; k < DIAS_INCENDIOS; k++) {
    const dia = sumarDias(hasta, -k);
    if (!cubierto(i, dia)) return null;
    for (const [celda, n] of Object.entries(i.dias.get(dia) ?? {})) suma[DISTANCIAS.get(celda)! < RADIO_CERCA ? 0 : 1] += n;
  }
  return suma;
}

/** Las celdas de los cinco días que terminan en `hasta`, para el mapa. */
export function celdas(i: Incendios, hasta: string): { latitud: number; longitud: number; n: number }[] {
  const suma = new Map<string, number>();
  for (let k = 0; k < DIAS_INCENDIOS; k++) for (const [celda, n] of Object.entries(i.dias.get(sumarDias(hasta, -k)) ?? {})) suma.set(celda, (suma.get(celda) ?? 0) + n);
  return [...suma].map(([celda, n]) => ({ latitud: centroCelda(celda)[0], longitud: centroCelda(celda)[1], n })).sort((a, b) => b.n - a.n);
}
