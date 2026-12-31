/**
 * Sismos de la Red de monitoreo. El servidor del observatorio envía un resumen (scripts/red-monitoreo/sismos-observatorio.py):
 * las estaciones, los sismos del catálogo del USGS y la aceleración máxima del suelo en cada estación. Aquí solo se muestra
 * lo medido en la jurisdicción.
 */
import { municipioDe } from "@/lib/red-monitoreo-municipios";

export type Lectura = { estacion: string; pga: number; ruido: number };
export type EstacionSismica = { codigo: string; red: string; latitud: number; longitud: number; lugar: string; ultimo: string | null };
export type Sismo = { id: string; fecha: string; magnitud: number; tipo: string; latitud: number; longitud: number; profundidad: number; lugar: string; lecturas: Lectura[] };
export type EnvioSismos = { generado: string; desde: string; estaciones: EstacionSismica[]; sismos: Sismo[] };

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const fecha = (v: unknown): v is string => texto(v, 30) && /^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v));
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const codigo = (v: unknown): v is string => texto(v, 8) && /^[A-Z0-9]+$/.test(v);

/** Revisa lo recibido; lo que no tenga la forma esperada no entra. Null si el envío no sirve. */
export function leerEnvio(crudo: unknown): EnvioSismos | null {
  const e = obj(crudo);
  if (!fecha(e.generado) || !texto(e.desde, 10) || !Array.isArray(e.estaciones) || !Array.isArray(e.sismos) || !e.estaciones.length) return null;
  const estaciones = e.estaciones.slice(0, 200).flatMap((x): EstacionSismica[] => {
    const s = obj(x);
    if (!codigo(s.codigo) || !codigo(s.red) || !num(s.latitud) || !num(s.longitud)) return [];
    return [{ codigo: s.codigo, red: s.red, latitud: s.latitud, longitud: s.longitud, lugar: texto(s.lugar, 200) ? s.lugar : "", ultimo: fecha(s.ultimo) ? s.ultimo : null }];
  });
  const sismos = e.sismos.slice(0, 5000).flatMap((x): Sismo[] => {
    const s = obj(x);
    if (!texto(s.id, 40) || !/^\w+$/.test(s.id) || !fecha(s.fecha) || !num(s.magnitud) || !num(s.latitud) || !num(s.longitud) || !num(s.profundidad)) return [];
    const lecturas = (Array.isArray(s.lecturas) ? s.lecturas : []).slice(0, 200).flatMap((y): Lectura[] => {
      const l = obj(y);
      return codigo(l.estacion) && num(l.pga) && l.pga >= 0 && num(l.ruido) && l.ruido >= 0 ? [{ estacion: l.estacion, pga: l.pga, ruido: l.ruido }] : [];
    });
    return [{ id: s.id, fecha: s.fecha, magnitud: s.magnitud, tipo: texto(s.tipo, 12) ? s.tipo : "", latitud: s.latitud, longitud: s.longitud, profundidad: s.profundidad, lugar: texto(s.lugar, 200) ? s.lugar : "", lecturas }];
  });
  return estaciones.length ? { generado: e.generado, desde: e.desde, estaciones, sismos } : null;
}

// ---------- cuánto se movió el suelo ----------

/** Aceleración de la gravedad en cm/s². */
export const GRAVEDAD = 980.665;

/**
 * Escala del mapa de sacudida del USGS (Worden y otros, 2012): cada nivel llega hasta un porcentaje de la gravedad.
 * El color va del menor al mayor movimiento.
 */
export const NIVELES = [
  { nombre: "No se siente", hasta: 0.0464, color: "#d9efe3", tinta: "#14532d", efecto: "Solo lo registran los instrumentos." },
  { nombre: "Débil", hasta: 0.297, color: "#a8dcc0", tinta: "#14532d", efecto: "Lo percibirían personas en reposo, sobre todo en pisos altos." },
  { nombre: "Leve", hasta: 2.76, color: "#f7e37e", tinta: "#713f12", efecto: "Lo percibirían muchas personas; podrían vibrar puertas y ventanas." },
  { nombre: "Moderado", hasta: 6.2, color: "#f6bd60", tinta: "#713f12", efecto: "Lo percibiría la mayoría de las personas; podrían caer objetos." },
  { nombre: "Fuerte", hasta: 11.5, color: "#ee8b4a", tinta: "#431407", efecto: "Lo percibirían todas las personas; podrían agrietarse los acabados." },
  { nombre: "Muy fuerte", hasta: 21.5, color: "#d9573a", tinta: "#ffffff", efecto: "Podría haber daños en construcciones de baja resistencia." },
  { nombre: "Severo", hasta: Infinity, color: "#a4262c", tinta: "#ffffff", efecto: "Podría haber daños importantes en construcciones." },
] as const;
export type Nivel = (typeof NIVELES)[number];

export const nivelDe = (pga: number): Nivel => NIVELES.find((n) => (pga / GRAVEDAD) * 100 < n.hasta)!;

/** El sismo se distingue en una estación cuando su pico pasa de tres veces el ruido que había antes. */
export const VECES_RUIDO = 3;
export const distinguible = (l: Lectura) => l.pga > VECES_RUIDO * l.ruido;
/** Se da por registrado cuando lo distinguen al menos estas estaciones: en una sola puede ser un golpe o un vehículo. */
export const ESTACIONES_MINIMAS = 2;

export const porciento = (pga: number) => ((pga / GRAVEDAD) * 100).toLocaleString("es-CO", { maximumSignificantDigits: 2 });
export const aceleracion = (pga: number) => `${pga.toLocaleString("es-CO", { maximumSignificantDigits: 2 })} cm/s²`;

// ---------- estaciones ----------

const NOMBRES: Record<string, string> = {
  CARR: "Carrizal", CDMB: "Sede de la CDMB", CHER: "Campo Hermoso", LMES: "Mesa de Los Santos", LROS: "Vivero La Rosita", MORR: "Parque Morrorico",
  VHEL: "Villa Helena", VNAZ: "Vivero Nazareth", BUCF: "Floridablanca", CBUIS: "Bucaramanga", CGIR2: "Girón",
};

export const REDES_SISMICAS: Record<string, string> = { OS: "Observatorio Sismológico (CDMB y UDES)", CM: "Red Sismológica Nacional (SGC)" };

export type EstacionVista = EstacionSismica & { nombre: string; municipio: string; propietario: string; transmite: boolean };

/** Sin señal durante más de este tiempo antes del envío, la estación se da por sin señal. */
export const HORAS_SIN_SENAL = 1;

/** Solo las estaciones de los 13 municipios de la jurisdicción. */
export function estacionesDe(envio: EnvioSismos): EstacionVista[] {
  const corte = Date.parse(envio.generado) - HORAS_SIN_SENAL * 3_600_000;
  return envio.estaciones
    .flatMap((e) => {
      const municipio = municipioDe(e.latitud, e.longitud);
      if (!municipio) return [];
      return [{ ...e, municipio, nombre: NOMBRES[e.codigo] ?? (e.lugar || e.codigo), propietario: REDES_SISMICAS[e.red] ?? `Red ${e.red}`, transmite: Boolean(e.ultimo) && Date.parse(e.ultimo!) >= corte }];
    })
    .sort((a, b) => Number(b.transmite) - Number(a.transmite) || a.municipio.localeCompare(b.municipio, "es") || a.nombre.localeCompare(b.nombre, "es"));
}

// ---------- sismos ----------

const RUMBOS: Record<string, string> = {
  N: "al norte", NNE: "al nornoreste", NE: "al nororiente", ENE: "al estenoreste", E: "al oriente", ESE: "al estesureste", SE: "al suroriente", SSE: "al sursureste",
  S: "al sur", SSW: "al sursuroeste", SW: "al suroccidente", WSW: "al oestesuroeste", W: "al occidente", WNW: "al oestenoroeste", NW: "al noroccidente", NNW: "al nornoroeste",
};

/** El lugar como lo publica el USGS («13 km S of Piedecuesta, Colombia»), en español. */
export function lugarEnEspanol(lugar: string): string {
  const m = /^(\d+) km ([NSEW]{1,3}) of (.+?)(?:, Colombia)?$/.exec(lugar);
  if (m && RUMBOS[m[2]!]) return `${m[1]} km ${RUMBOS[m[2]!]} de ${m[3]}`;
  return lugar
    .replace(/^near the /i, "Cerca de ")
    .replace("Colombia-Venezuela border region", "Frontera entre Colombia y Venezuela")
    .replace(/^northern Colombia$/i, "Norte de Colombia")
    .replace(/, Colombia$/, "") || "Sin lugar registrado";
}

export type SismoVista = Sismo & {
  donde: string;
  /** Municipio de la jurisdicción donde estuvo el epicentro, si estuvo en ella. */
  epicentro: string | null;
  /** Lecturas de las estaciones de la jurisdicción: primero las que se distinguen del ruido, de mayor a menor. */
  medidas: (Lectura & { donde: EstacionVista })[];
  /** La mayor, si el sismo quedó registrado. */
  maxima: (Lectura & { donde: EstacionVista }) | null;
};

/**
 * Los sismos de la jurisdicción: los registrados por sus estaciones y los que tuvieron el epicentro en ella.
 * Con `municipio`, se muestra lo medido en ese municipio; el registro se confirma con todas las estaciones.
 */
export function sismosDe(envio: EnvioSismos, estaciones: EstacionVista[], { municipio, inicio, fin, soloDentro }: { municipio?: string | null; inicio?: number; fin?: number; soloDentro?: boolean } = {}): SismoVista[] {
  const todas = new Set(estaciones.map((e) => e.codigo));
  const suyas = new Map(estaciones.filter((e) => !municipio || e.municipio === municipio).map((e) => [e.codigo, e]));
  return envio.sismos
    .flatMap((s): SismoVista[] => {
      const cuando = Date.parse(s.fecha);
      if ((inicio && cuando < inicio) || (fin && cuando >= fin)) return [];
      const medidas = s.lecturas.flatMap((l) => (suyas.has(l.estacion) ? [{ ...l, donde: suyas.get(l.estacion)! }] : [])).sort((a, b) => Number(distinguible(b)) - Number(distinguible(a)) || b.pga - a.pga);
      const registrado = s.lecturas.filter((l) => todas.has(l.estacion) && distinguible(l)).length >= ESTACIONES_MINIMAS;
      const maxima = (registrado && medidas.find(distinguible)) || null;
      const epicentro = municipioDe(s.latitud, s.longitud);
      const aqui = Boolean(epicentro) && (!municipio || epicentro === municipio);
      if (soloDentro ? !aqui : !maxima && !aqui) return [];
      return [{ ...s, donde: lugarEnEspanol(s.lugar), epicentro, medidas, maxima }];
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** Dónde fue el sismo, diciendo primero si el epicentro está dentro o fuera de la jurisdicción. */
export const epicentroDe = (s: Pick<SismoVista, "epicentro" | "donde">) => (s.epicentro ? `epicentro en ${s.epicentro} (${s.donde})` : `epicentro fuera de la jurisdicción, ${s.donde}`);

export const PERIODOS = { "30": "Últimos 30 días", "365": "Últimos 12 meses", todo: "Desde 2024" } as const;
export type Periodo = keyof typeof PERIODOS;

/** La fecha en Colombia, «AAAA-MM-DD». */
export const diaColombia = (t: string | number) => new Date(new Date(t).getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
const medianoche = (dia: string) => Date.parse(`${dia}T00:00:00-05:00`);

export type RangoSismos = { clave: Periodo | null; desde: string; hasta: string; limites: { desde: string; hasta: string }; inicio: number; fin: number };

/** El periodo pedido: fechas libres («desde», «hasta») o uno de los rápidos. Nunca sale de las fechas con datos. */
export function rangoSismos(q: { periodo?: unknown; desde?: unknown; hasta?: unknown }, envio: EnvioSismos): RangoSismos {
  const limites = { desde: envio.desde, hasta: diaColombia(envio.generado) };
  const dia = (v: unknown) => (typeof v !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v)) ? null : v < limites.desde ? limites.desde : v > limites.hasta ? limites.hasta : v);
  const [a, b] = [dia(q.desde), dia(q.hasta)];
  if (a || b) {
    const [desde, hasta] = [a ?? limites.desde, b ?? limites.hasta].sort() as [string, string];
    return { clave: null, desde, hasta, limites, inicio: medianoche(desde), fin: medianoche(hasta) + 86_400_000 };
  }
  const clave: Periodo = q.periodo === "30" || q.periodo === "todo" ? q.periodo : "365";
  const inicio = clave === "todo" ? medianoche(limites.desde) : Date.parse(envio.generado) - Number(clave) * 86_400_000;
  const desde = diaColombia(inicio);
  return { clave, desde: desde < limites.desde ? limites.desde : desde, hasta: limites.hasta, limites, inicio, fin: Infinity };
}

/** Cuántos sismos hubo cada mes del periodo, también los meses sin ninguno. */
export function sismosPorMes(sismos: Pick<SismoVista, "fecha">[], { desde, hasta }: { desde: string; hasta: string }): { mes: string; total: number }[] {
  const cuenta = new Map<string, number>();
  for (const s of sismos) {
    const mes = diaColombia(s.fecha).slice(0, 7);
    cuenta.set(mes, (cuenta.get(mes) ?? 0) + 1);
  }
  const meses: { mes: string; total: number }[] = [];
  for (let [a, m] = desde.slice(0, 7).split("-").map(Number) as [number, number]; `${a}-${String(m).padStart(2, "0")}` <= hasta.slice(0, 7); m === 12 ? ([a, m] = [a + 1, 1]) : m++) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    meses.push({ mes, total: cuenta.get(mes) ?? 0 });
  }
  return meses;
}

export const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export const enlaceUsgs = (id: string) => `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`;

export function csvSismos(sismos: SismoVista[]): string {
  const celda = (t: string | number) => {
    const s = String(t);
    // Un número negativo no es una fórmula: con comilla, la hoja de cálculo lo leería como texto.
    if (/^-?\d+(,\d+)?$/.test(s)) return s;
    return /[;"\n]|^[=+\-@\t\r]/.test(s) && typeof t === "string" ? `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s;
  };
  const n = (v: number) => String(v).replace(".", ",");
  const filas = sismos.flatMap((s) =>
    (s.medidas.length ? s.medidas : [null]).map((m) => [
      fechaHora(s.fecha), n(s.magnitud), s.tipo, s.donde, n(Number(s.latitud.toFixed(4))), n(Number(s.longitud.toFixed(4))), n(Math.round(s.profundidad)), s.id,
      m ? m.donde.nombre : "", m ? m.estacion : "", m ? m.donde.municipio : "", m ? n(m.pga) : "", m ? n(m.ruido) : "", m ? (distinguible(m) ? nivelDe(m.pga).nombre : "No se distingue del ruido") : "",
    ]),
  );
  const titulos = ["Fecha y hora (Colombia)", "Magnitud", "Tipo de magnitud", "Lugar del sismo", "Latitud", "Longitud", "Profundidad (km)", "Identificador USGS", "Estación", "Código", "Municipio", "Aceleración máxima (cm/s²)", "Ruido previo (cm/s²)", "Movimiento del suelo"];
  return "\uFEFF" + [titulos, ...filas].map((f) => f.map(celda).join(";")).join("\r\n");
}
