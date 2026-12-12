import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";

/**
 * Indicadores de servicio del SGDEA (requisitos no funcionales 8.1 a 8.6): disponibilidad medida, recuperación,
 * tiempos de búsqueda y estado de los índices. Todo se consulta desde la pantalla «Indicadores de servicio»;
 * ninguna de estas evidencias exige ejecutar comandos.
 */

// ── Disponibilidad ──────────────────────────────────────────────────────────────────────────────────────────
// El vigilante del servidor (una consulta por minuto) agrega líneas «fecha codigo_app s codigo_web s ok» a
// disponibilidad-AAAAMM.log; esta función las lee y calcula el período pedido.

export const LIMITE_INACTIVIDAD_TRIMESTRE_H = 10;
export const LIMITE_INACTIVIDAD_ANIO_H = 40;

export function carpetaDisponibilidad(): string {
  return process.env.DISPONIBILIDAD_DIR || "/var/log/tramites";
}

export type MedicionPeriodo = {
  etiqueta: string;
  desde: Date;
  mediciones: number;
  minutosSinRespuesta: number;
  rachaMaxima: number;
  disponibilidad: number | null; // porcentaje
  horasInactividad: number;
  limiteHoras: number | null;
};

export type Disponibilidad = {
  hayDatos: boolean;
  primeraMedicion: Date | null;
  ultimaMedicion: Date | null;
  periodos: MedicionPeriodo[];
  segundosP95: number | null;
};

type Linea = { t: number; ok: boolean; segundosWeb: number };

async function leerLineas(desdeMs: number): Promise<Linea[]> {
  const dir = carpetaDisponibilidad();
  let nombres: string[] = [];
  try {
    nombres = (await fs.readdir(dir)).filter((n) => /^disponibilidad-\d{6}\.log$/.test(n)).sort();
  } catch {
    return [];
  }
  const lineas: Linea[] = [];
  const desdeMes = new Date(desdeMs);
  const minimo = `disponibilidad-${desdeMes.getUTCFullYear()}${String(desdeMes.getUTCMonth() + 1).padStart(2, "0")}.log`;
  for (const n of nombres.filter((x) => x >= minimo)) {
    const texto = await fs.readFile(path.join(dir, n), "utf8").catch(() => "");
    for (const l of texto.split("\n")) {
      const c = l.trim().split(/\s+/);
      if (c.length < 6) continue;
      const t = Date.parse(c[0]!);
      if (Number.isNaN(t) || t < desdeMs) continue;
      lineas.push({ t, ok: c[5] === "1", segundosWeb: Number(c[4]) || 0 });
    }
  }
  return lineas;
}

function resumir(etiqueta: string, desde: Date, limiteHoras: number | null, lineas: Linea[]): MedicionPeriodo {
  const l = lineas.filter((x) => x.t >= desde.getTime());
  let mal = 0;
  let racha = 0;
  let maxima = 0;
  for (const x of l) {
    if (x.ok) racha = 0;
    else {
      mal++;
      racha++;
      if (racha > maxima) maxima = racha;
    }
  }
  return {
    etiqueta,
    desde,
    mediciones: l.length,
    minutosSinRespuesta: mal,
    rachaMaxima: maxima,
    disponibilidad: l.length ? (100 * (l.length - mal)) / l.length : null,
    horasInactividad: mal / 60,
    limiteHoras,
  };
}

export async function leerDisponibilidad(ahora = new Date()): Promise<Disponibilidad> {
  const inicioAnio = new Date(Date.UTC(ahora.getUTCFullYear(), 0, 1));
  const trimestre = Math.floor(ahora.getUTCMonth() / 3);
  const inicioTrimestre = new Date(Date.UTC(ahora.getUTCFullYear(), trimestre * 3, 1));
  const hace30 = new Date(ahora.getTime() - 30 * 86400_000);
  const hace24h = new Date(ahora.getTime() - 86400_000);
  const lineas = await leerLineas(Math.min(inicioAnio.getTime(), hace30.getTime()));
  if (!lineas.length) return { hayDatos: false, primeraMedicion: null, ultimaMedicion: null, periodos: [], segundosP95: null };
  const web = lineas.filter((x) => x.t >= hace30.getTime() && x.ok).map((x) => x.segundosWeb).sort((a, b) => a - b);
  return {
    hayDatos: true,
    primeraMedicion: new Date(lineas[0]!.t),
    ultimaMedicion: new Date(lineas[lineas.length - 1]!.t),
    periodos: [
      resumir("Últimas 24 horas", hace24h, null, lineas),
      resumir("Últimos 30 días", hace30, null, lineas),
      resumir(`Trimestre en curso (T${trimestre + 1})`, inicioTrimestre, LIMITE_INACTIVIDAD_TRIMESTRE_H, lineas),
      resumir(`Año ${ahora.getUTCFullYear()}`, inicioAnio, LIMITE_INACTIVIDAD_ANIO_H, lineas),
    ],
    segundosP95: web.length ? web[Math.min(web.length - 1, Math.ceil(0.95 * web.length) - 1)]! : null,
  };
}

// ── Recuperación ────────────────────────────────────────────────────────────────────────────────────────────

export const OBJETIVO_RECUPERACION_SEGUNDOS = 2 * 3600;

export async function ejecucionesDeProceso(proceso: string, cuantas = 6) {
  return db.ejecucionProceso.findMany({ where: { proceso }, orderBy: { inicio: "desc" }, take: cuantas });
}

/** Tiempo de restauración (segundos) que informa la prueba mensual en su resumen («restaurado en N s»). */
export function segundosDeRestauracion(resumen: string | null): number | null {
  const m = resumen?.match(/restaurado en (\d+) s/);
  return m ? Number(m[1]) : null;
}

// ── Búsqueda y volumen ──────────────────────────────────────────────────────────────────────────────────────

export type RutaMedida = { grupo: "Búsqueda sencilla" | "Búsqueda compleja" | "Funcionalidad"; nombre: string; ruta: string; limite: number };

export const RUTAS_MEDICION: RutaMedida[] = [
  { grupo: "Búsqueda sencilla", nombre: "Buscador general", ruta: "/api/buscar?q=agua", limite: 3 },
  { grupo: "Búsqueda sencilla", nombre: "Radicados por texto", ruta: "/correspondencia?q=solicitud", limite: 3 },
  { grupo: "Búsqueda sencilla", nombre: "Expedientes del SGDEA por texto", ruta: "/correspondencia/expedientes?q=2026", limite: 3 },
  { grupo: "Búsqueda compleja", nombre: "Radicados con varios filtros", ruta: "/correspondencia?q=a&tipo=RECIBIDA&vencimiento=vencidas&orden=antiguos", limite: 5 },
  { grupo: "Búsqueda compleja", nombre: "Radicados por contenido de los adjuntos", ruta: "/correspondencia?q=resolucion%20ambiental&orden=antiguos", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Panel", ruta: "/correspondencia/panel", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Bitácora", ruta: "/correspondencia/bitacora", limite: 5 },
  { grupo: "Funcionalidad", nombre: "Matriz MoReq", ruta: "/correspondencia/matriz-moreq", limite: 5 },
];

export type ResultadoRuta = {
  grupo: RutaMedida["grupo"];
  nombre: string;
  limite: number;
  p50: number;
  p95: number;
  max: number;
  p95Concurrente: number;
  errores: number;
  cumple: boolean;
};

export type ResultadoMedicion = {
  usuariosSimultaneos: number;
  volumen: { comunicaciones: number; documentos: number; expedientes: number };
  rutas: ResultadoRuta[];
  cumple: boolean;
};

function percentil(valores: number[], p: number): number {
  if (!valores.length) return 0;
  const o = [...valores].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)]!;
}

async function pedir(base: string, cookie: string, ruta: string): Promise<{ s: number; error: boolean }> {
  const t0 = performance.now();
  try {
    const r = await fetch(base + ruta, { headers: { cookie }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
    await r.arrayBuffer();
    return { s: (performance.now() - t0) / 1000, error: r.status >= 400 || r.status === 307 };
  } catch {
    return { s: (performance.now() - t0) / 1000, error: true };
  }
}

export async function contarVolumen() {
  const [comunicaciones, documentos, expedientes] = await Promise.all([
    db.comunicacion.count(),
    db.documentoArchivo.count(),
    db.expedienteDocumental.count(),
  ]);
  return { comunicaciones, documentos, expedientes };
}

/**
 * Mide las rutas de búsqueda y de uso principal contra la propia plataforma con la sesión de quien pulsa el botón:
 * una pasada de calentamiento, tres pedidos seguidos y una ráfaga de 10 usuarios simultáneos por ruta.
 */
export async function medirTiempos(cookie: string, usuarios = 10): Promise<ResultadoMedicion> {
  const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
  const rutas: ResultadoRuta[] = [];
  for (const r of RUTAS_MEDICION) {
    await pedir(base, cookie, r.ruta);
    const seguidos: { s: number; error: boolean }[] = [];
    for (let i = 0; i < 3; i++) seguidos.push(await pedir(base, cookie, r.ruta));
    const rafaga = await Promise.all(Array.from({ length: usuarios }, () => pedir(base, cookie, r.ruta)));
    const p95 = percentil(seguidos.map((x) => x.s), 95);
    const p95c = percentil(rafaga.map((x) => x.s), 95);
    const errores = [...seguidos, ...rafaga].filter((x) => x.error).length;
    rutas.push({
      grupo: r.grupo,
      nombre: r.nombre,
      limite: r.limite,
      p50: percentil(seguidos.map((x) => x.s), 50),
      p95,
      max: Math.max(...seguidos.map((x) => x.s), ...rafaga.map((x) => x.s)),
      p95Concurrente: p95c,
      errores,
      cumple: errores === 0 && p95 <= r.limite && p95c <= r.limite,
    });
  }
  return { usuariosSimultaneos: usuarios, volumen: await contarVolumen(), rutas, cumple: rutas.every((r) => r.cumple) };
}

export const PROCESO_MEDICION = "medicion-tiempos";

export function leerMedicion(resumen: string | null): ResultadoMedicion | null {
  try {
    const v = resumen ? (JSON.parse(resumen) as ResultadoMedicion) : null;
    return v && Array.isArray(v.rutas) ? v : null;
  } catch {
    return null;
  }
}

// ── Índices de búsqueda ─────────────────────────────────────────────────────────────────────────────────────

/** Índices de trigramas (pg_trgm) que mantienen rápida la búsqueda por texto aunque crezca el volumen. */
export async function estadoIndicesBusqueda(): Promise<{ extension: boolean; indices: string[] }> {
  try {
    const ext = await db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_extension WHERE extname = 'pg_trgm'`;
    const idx = await db.$queryRaw<{ indexname: string }[]>`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE '%\_trgm' ORDER BY indexname`;
    return { extension: (ext[0]?.n ?? 0) > 0, indices: idx.map((i) => i.indexname) };
  } catch {
    return { extension: false, indices: [] };
  }
}
