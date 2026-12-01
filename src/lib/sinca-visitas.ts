/**
 * Coordenadas de visita y última etapa de las solicitudes de SINCA, tomadas de la base
 * Oracle (C.NCA_VISITA y C.NCA_SOLICITUDEDO) con scripts/sinca-visitas/extraer-visitas.sh,
 * que corre en el servidor de Oracle y deja un archivo de texto con una línea por registro:
 *
 *   V|nroSolicitud|fechaVisita|latGrados|latMin|latSeg|lonGrados|lonMin|lonSeg|altitud|esUltima(S/N)
 *   E|nroSolicitud|etapa|fecha
 *   FIN|cantidadV|cantidadE      (última línea; si falta o no cuadra, no se carga nada)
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
  esUltima: boolean;
}

export interface EtapaLeida {
  nroSolicitud: number;
  etapa: string;
  fecha: Date | null;
}

export interface ArchivoVisitas {
  visitas: VisitaLeida[];
  etapas: EtapaLeida[];
  /** Líneas que no tienen el formato esperado. */
  ilegibles: number;
  /** Cantidades de la línea FIN (null si no vino o no es la última). */
  fin: { visitas: number; etapas: number } | null;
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
  let fin: ArchivoVisitas["fin"] = null;
  for (const bruta of contenido.split(/\r?\n/)) {
    const linea = bruta.trim();
    if (!linea) continue;
    const c = linea.split("|");
    if (fin) {
      // Nada puede venir después de FIN.
      fin = null;
      ilegibles++;
    }
    if (c[0] === "FIN" && c.length === 3 && /^\d+$/.test(c[1]) && /^\d+$/.test(c[2])) {
      fin = { visitas: Number(c[1]), etapas: Number(c[2]) };
      continue;
    }
    const nro = Number((c[1] ?? "").trim());
    const nroValido = Number.isInteger(nro) && nro > 0;
    if (c[0] === "V" && c.length === 11 && nroValido && (c[10] === "S" || c[10] === "N")) {
      const [latGrados, latMinutos, latSegundos, lonGrados, lonMinutos, lonSegundos, altitud] = c.slice(3, 10).map(texto);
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
        esUltima: c[10] === "S",
      });
    } else if (c[0] === "E" && c.length === 4 && nroValido && texto(c[2])) {
      etapas.push({ nroSolicitud: nro, etapa: texto(c[2])!, fecha: fechaOracle(texto(c[3])) });
    } else {
      ilegibles++;
    }
  }
  return { visitas, etapas, ilegibles, fin };
}

export interface ResultadoCargaVisitas {
  ok: boolean;
  error?: string;
  visitasRecibidas: number;
  visitasValidas: number;
  visitasFueraDeZona: number;
  visitasInvalidas: number;
  /** Visitas que son la última de su solicitud (las que se muestran en la ficha). */
  visitasUltimas: number;
  solicitudesConVisita: number;
  solicitudesEnHistorico: number;
  etapasRecibidas: number;
  etapasEnHistorico: number;
  lineasIlegibles: number;
}

/**
 * Reemplaza por completo las visitas y las etapas con lo leído, solo si el archivo está
 * completo: línea FIN al final con las mismas cantidades, ninguna línea ilegible y al menos
 * una visita y una etapa. Si no, no toca nada.
 * Se guardan todas las solicitudes del archivo, no solo las que hoy están en el histórico,
 * para que una resolución que llegue después en la sincronización ya encuentre su visita;
 * la ficha del histórico solo existe para las solicitudes del histórico.
 */
export async function cargarVisitasSinca(contenido: string): Promise<ResultadoCargaVisitas> {
  const { visitas, etapas, ilegibles, fin } = parseArchivoVisitas(contenido);
  const validas = visitas.filter((v) => v.lat !== null);
  const conVisita = new Set(visitas.map((v) => v.nroSolicitud));
  const base: ResultadoCargaVisitas = {
    ok: false,
    visitasRecibidas: visitas.length,
    visitasValidas: validas.length,
    visitasFueraDeZona: validas.filter((v) => !v.enZona).length,
    visitasInvalidas: visitas.length - validas.length,
    visitasUltimas: visitas.filter((v) => v.esUltima).length,
    solicitudesConVisita: conVisita.size,
    solicitudesEnHistorico: 0,
    etapasRecibidas: etapas.length,
    etapasEnHistorico: 0,
    lineasIlegibles: ilegibles,
  };
  const problema =
    !fin
      ? "El archivo no termina en la línea FIN (puede estar incompleto)"
      : ilegibles > 0
        ? `El archivo tiene ${ilegibles} líneas que no son de datos`
        : fin.visitas !== visitas.length || fin.etapas !== etapas.length
          ? `Las cantidades no cuadran con la línea FIN (visitas ${visitas.length}/${fin.visitas}, etapas ${etapas.length}/${fin.etapas})`
          : visitas.length === 0 || etapas.length === 0
            ? "El archivo no trae visitas o etapas"
            : null;
  if (problema) return { ...base, error: `${problema}; no se cambió nada.` };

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
  const filas = [...etapasUnicas.values()].map((e) => ({ ...e, cargadoEn: ahora }));
  operaciones.push(db.sincaEtapa.deleteMany({}));
  for (let i = 0; i < filas.length; i += LOTE) operaciones.push(db.sincaEtapa.createMany({ data: filas.slice(i, i + LOTE) }));
  await db.$transaction(operaciones);
  return { ...base, ok: true };
}
