/**
 * Coordenadas de visita y última etapa de las solicitudes de SINCA, tomadas de la base
 * Oracle (C.NCA_VISITA y C.NCA_SOLICITUDEDO) con scripts/sinca-visitas/extraer-visitas.sh,
 * que corre en el servidor de Oracle y deja un archivo de texto con una línea por registro:
 *
 *   V|nroSolicitud|fechaVisita|latGrados|latMin|latSeg|lonGrados|lonMin|lonSeg|altitud
 *   E|nroSolicitud|etapa|fecha
 *
 * Las fechas vienen como AAAA-MM-DD o AAAA-MM-DD HH:MI:SS. Los números pueden traer coma decimal.
 * Nada se inventa: se guardan los valores tal como vienen y, aparte, el decimal calculado
 * solo si los valores son válidos.
 */
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { dentroDeZonaCdmb } from "@/lib/coordenadas-texto";

export interface VisitaLeida {
  nroSolicitud: number;
  fechaVisita: Date | null;
  latGrados: string | null;
  latMinutos: string | null;
  latSegundos: string | null;
  lonGrados: string | null;
  lonMinutos: string | null;
  lonSegundos: string | null;
  altitud: string | null;
  lat: number | null;
  lon: number | null;
  enZona: boolean;
}

export interface EtapaLeida {
  nroSolicitud: number;
  etapa: string;
  fecha: Date | null;
}

export interface ArchivoVisitas {
  visitas: VisitaLeida[];
  etapas: EtapaLeida[];
  /** Líneas que no tienen el formato esperado (se ignoran). */
  ilegibles: number;
}

const texto = (v: string | undefined): string | null => {
  const s = (v ?? "").trim();
  return s === "" ? null : s;
};

function numero(v: string | null): number | null {
  if (v === null) return null;
  const limpio = v.replace(",", ".");
  // Oracle omite el cero inicial: ",5" o "-,5".
  const n = Number(/^-?\./.test(limpio) ? limpio.replace(".", "0.") : limpio);
  return Number.isFinite(n) ? n : null;
}

/** Fecha de Oracle (AAAA-MM-DD [HH:MI:SS]) como hora de Colombia. */
export function fechaOracle(v: string | null): Date | null {
  if (!v) return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  const [, a, mes, d, h = "00", mi = "00", s = "00"] = m;
  const f = new Date(`${a}-${mes}-${d}T${h}:${mi}:${s}-05:00`);
  if (Number.isNaN(f.getTime())) return null;
  const anio = f.getUTCFullYear();
  return anio < 1950 || anio > new Date().getUTCFullYear() + 1 ? null : f;
}

/**
 * Grados, minutos y segundos a decimal. En SINCA el signo de la longitud se guarda en
 * los grados (-72) y aplica a toda la coordenada; si los grados vienen sin signo se toma
 * como occidente (Colombia), igual que con las coordenadas de la solicitud. La latitud
 * conserva el signo que traiga. Devuelve null si algún valor no es válido.
 */
export function gmsSinca(grados: string | null, minutos: string | null, segundos: string | null, esLongitud: boolean): number | null {
  const g = numero(grados);
  if (g === null) return null;
  const m = minutos === null ? 0 : numero(minutos);
  const s = segundos === null ? 0 : numero(segundos);
  if (m === null || s === null || m < 0 || s < 0 || m >= 60 || s >= 60) return null;
  const negativo = esLongitud || (grados ?? "").trim().startsWith("-");
  const valor = Math.abs(g) + m / 60 + s / 3600;
  if (valor > (esLongitud ? 180 : 90)) return null;
  return negativo ? -valor : valor;
}

export function parseArchivoVisitas(contenido: string): ArchivoVisitas {
  const visitas: VisitaLeida[] = [];
  const etapas: EtapaLeida[] = [];
  let ilegibles = 0;
  for (const bruta of contenido.split(/\r?\n/)) {
    const linea = bruta.trim();
    if (!linea) continue;
    const c = linea.split("|");
    const nro = Number((c[1] ?? "").trim());
    const nroValido = Number.isInteger(nro) && nro > 0;
    if (c[0] === "V" && c.length === 10 && nroValido) {
      const [latGrados, latMinutos, latSegundos, lonGrados, lonMinutos, lonSegundos, altitud] = c.slice(3).map(texto);
      let lat = gmsSinca(latGrados, latMinutos, latSegundos, false);
      let lon = gmsSinca(lonGrados, lonMinutos, lonSegundos, true);
      if (lat === null || lon === null) lat = lon = null;
      visitas.push({
        nroSolicitud: nro,
        fechaVisita: fechaOracle(texto(c[2])),
        latGrados,
        latMinutos,
        latSegundos,
        lonGrados,
        lonMinutos,
        lonSegundos,
        altitud,
        lat,
        lon,
        enZona: lat !== null && lon !== null && dentroDeZonaCdmb(lat, lon),
      });
    } else if (c[0] === "E" && c.length === 4 && nroValido && texto(c[2])) {
      etapas.push({ nroSolicitud: nro, etapa: texto(c[2])!, fecha: fechaOracle(texto(c[3])) });
    } else {
      ilegibles++;
    }
  }
  return { visitas, etapas, ilegibles };
}

/** Visitas de una solicitud, la más reciente primero (las que no tienen fecha, al final). */
export function ordenarVisitas<T extends { fechaVisita: Date | null; id?: number }>(visitas: T[]): T[] {
  return [...visitas].sort((a, b) => {
    const fa = a.fechaVisita?.getTime() ?? -Infinity;
    const fb = b.fechaVisita?.getTime() ?? -Infinity;
    if (fa !== fb) return fb - fa;
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

export interface ResultadoCargaVisitas {
  ok: boolean;
  error?: string;
  visitasRecibidas: number;
  visitasValidas: number;
  visitasFueraDeZona: number;
  visitasInvalidas: number;
  solicitudesConVisita: number;
  solicitudesEnHistorico: number;
  etapasRecibidas: number;
  etapasEnHistorico: number;
  lineasIlegibles: number;
}

/**
 * Reemplaza por completo las visitas (y las etapas, si el archivo las trae) con lo leído.
 * Se guardan todas las solicitudes del archivo, no solo las que hoy están en el histórico,
 * para que una resolución que llegue después en la sincronización ya encuentre su visita.
 */
export async function cargarVisitasSinca(contenido: string): Promise<ResultadoCargaVisitas> {
  const { visitas, etapas, ilegibles } = parseArchivoVisitas(contenido);
  const validas = visitas.filter((v) => v.lat !== null);
  const conVisita = new Set(visitas.map((v) => v.nroSolicitud));
  const base: ResultadoCargaVisitas = {
    ok: false,
    visitasRecibidas: visitas.length,
    visitasValidas: validas.length,
    visitasFueraDeZona: validas.filter((v) => !v.enZona).length,
    visitasInvalidas: visitas.length - validas.length,
    solicitudesConVisita: conVisita.size,
    solicitudesEnHistorico: 0,
    etapasRecibidas: etapas.length,
    etapasEnHistorico: 0,
    lineasIlegibles: ilegibles,
  };
  if (visitas.length === 0) {
    return { ...base, error: "El archivo no trae ninguna visita (líneas V|…); no se cambió nada." };
  }

  const enHistorico = new Set(
    (await db.sincaResolucion.findMany({ select: { nroSolicitud: true } })).map((r) => r.nroSolicitud)
  );
  base.solicitudesEnHistorico = [...conVisita].filter((n) => enHistorico.has(n)).length;
  const etapasUnicas = new Map(etapas.map((e) => [e.nroSolicitud, e]));
  base.etapasEnHistorico = [...etapasUnicas.keys()].filter((n) => enHistorico.has(n)).length;

  const LOTE = 1000;
  const ahora = new Date();
  const operaciones: Prisma.PrismaPromise<unknown>[] = [db.sincaVisita.deleteMany({})];
  for (let i = 0; i < visitas.length; i += LOTE) {
    operaciones.push(db.sincaVisita.createMany({ data: visitas.slice(i, i + LOTE).map((v) => ({ ...v, cargadoEn: ahora })) }));
  }
  if (etapasUnicas.size > 0) {
    const filas = [...etapasUnicas.values()].map((e) => ({ ...e, cargadoEn: ahora }));
    operaciones.push(db.sincaEtapa.deleteMany({}));
    for (let i = 0; i < filas.length; i += LOTE) operaciones.push(db.sincaEtapa.createMany({ data: filas.slice(i, i + LOTE) }));
  }
  await db.$transaction(operaciones);
  return { ...base, ok: true };
}
