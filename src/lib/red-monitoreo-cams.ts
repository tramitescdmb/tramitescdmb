import { unstable_cache } from "next/cache";
import { sumarDias } from "@/lib/red-monitoreo";
import type { Dia } from "@/lib/red-monitoreo-estadistica";

/**
 * Modelo global CAMS de Copernicus, por la interfaz pública de Open-Meteo. Celda de unos 45 km que cubre Bucaramanga y su
 * área metropolitana. La consulta solo lleva las coordenadas de la ciudad.
 */
const SITIO = "https://air-quality-api.open-meteo.com/v1/air-quality";
const LUGAR = { latitude: "7.12", longitude: "-73.12" };
/** Primer día completo del archivo. */
const DESDE = "2022-08-04";
export const DIAS_PRONOSTICO = 5;
const HORAS_DIA = 18;

export type ModeloAire = { series: Record<string, Dia[]>; consultado: string };

type Horas = { time: string[]; valores: (number | null)[] };
const porDia = ({ time, valores }: Horas) => {
  const dias = new Map<string, number[]>();
  time.forEach((t, i) => {
    const v = valores[i];
    if (v === null || v === undefined) return;
    const dia = dias.get(t.slice(0, 10));
    if (dia) dia.push(v);
    else dias.set(t.slice(0, 10), [v]);
  });
  return dias;
};

export const diario = (time: string[], valores: (number | null)[]): Dia[] =>
  [...porDia({ time, valores })].flatMap(([fecha, xs]) => (xs.length >= HORAS_DIA ? [{ fecha, valor: xs.reduce((s, x) => s + x, 0) / xs.length }] : []));

/** Mayor media de 8 horas seguidas del día, para comparar con el ozono de la norma. */
export const maximo8h = (time: string[], valores: (number | null)[]): Dia[] =>
  [...porDia({ time, valores })].flatMap(([fecha, xs]) => {
    if (xs.length < HORAS_DIA) return [];
    const medias = xs.slice(7).map((_, i) => xs.slice(i, i + 8).reduce((s, x) => s + x, 0) / 8);
    return [{ fecha, valor: Math.max(...medias) }];
  });

async function consultar(hoy: string): Promise<ModeloAire> {
  const q = new URLSearchParams({ ...LUGAR, hourly: "pm2_5,pm10,ozone", domains: "cams_global", timezone: "America/Bogota", start_date: DESDE, end_date: sumarDias(hoy, DIAS_PRONOSTICO) });
  const r = await fetch(`${SITIO}?${q}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Open-Meteo respondió ${r.status}`);
  const { hourly: h } = (await r.json()) as { hourly: Record<"pm2_5" | "pm10" | "ozone", (number | null)[]> & { time: string[] } };
  const redondear = (dias: Dia[]) => dias.map((d) => ({ ...d, valor: Math.round(d.valor * 100) / 100 }));
  return { series: { PM25: redondear(diario(h.time, h.pm2_5)), PM10: redondear(diario(h.time, h.pm10)), O38H: redondear(maximo8h(h.time, h.ozone)) }, consultado: new Date().toISOString() };
}

/** Copernicus publica cada 12 horas: el SIC consulta cada 6. */
const guardado = unstable_cache(consultar, ["red-monitoreo-cams-1"], { revalidate: 6 * 3600 });

/** Null si la fuente no responde. */
export async function modeloAire(hoy: string): Promise<ModeloAire | null> {
  try {
    return await guardado(hoy);
  } catch (e) {
    console.error("Pronóstico del aire: sin respuesta de Open-Meteo", e);
    return null;
  }
}
