import { db } from "@/lib/db";
import { escaparHtml, parametros, urlBasePlataforma } from "@/lib/avisos-correo";
import { correosAlertasSistema } from "@/lib/avisos-sistema";
import { enviarCorreo, plantillaCorreo } from "@/lib/correo-microsoft";
import { revisarRepetidas } from "@/lib/red-monitoreo-calidad";
import { parametrosRepetidos, type SerieRepetida } from "@/lib/red-monitoreo-repetidas";
import { CONTAMINANTES_AIRE, diasEntre, esApoyoNivel, HORAS_MINIMAS, parametroDe, sumarDias, type Rango } from "@/lib/red-monitoreo";
import type { SerieDisponible } from "@/lib/red-monitoreo-datos";
import { MESES } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";

/** Días de atraso frente al último dato de la red para decir que un equipo dejó de reportar. */
export const DIAS_SIN_REPORTE = 30;
/** Pasado este tiempo sin datos, la serie se considera histórica y no una falla. */
export const DIAS_HISTORICA = 365;
/** Días sin ningún dato nuevo de toda la red. Los datos llegan validados, con uno o dos meses de atraso. */
export const DIAS_RED_DETENIDA = 90;
const MAX_MESES = 24;

export type Detenida = { estacionId: string; parametro: string; ultimo: string; atraso: number };

/** Series del aire que estaban activas y se quedaron atrás del último dato de la red. */
export function seriesDetenidas(series: SerieDisponible[]): { ultimo: string | null; activas: number; /** Estaciones con una medición que reporta, o más. */ reportan: number; detenidas: Detenida[] } {
  // Los máximos de 1 y 8 horas y los datos de los niveles salen de las mismas mediciones: contarlos repetiría cada aviso.
  const aire = series.filter((s) => s.estacionId.startsWith("AIRE:") && !parametroDe("AIRE", s.parametro)?.exposicion && !esApoyoNivel(s.parametro));
  if (aire.length === 0) return { ultimo: null, activas: 0, reportan: 0, detenidas: [] };
  const ultimo = aire.reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
  const atraso = (s: SerieDisponible) => diasEntre(s.hasta, ultimo) - 1;
  const activas = aire.filter((s) => atraso(s) <= DIAS_SIN_REPORTE);
  return {
    ultimo,
    activas: activas.length,
    reportan: new Set(activas.map((s) => s.estacionId)).size,
    detenidas: aire
      .filter((s) => atraso(s) > DIAS_SIN_REPORTE && atraso(s) <= DIAS_HISTORICA)
      .map((s) => ({ estacionId: s.estacionId, parametro: s.parametro, ultimo: s.hasta, atraso: atraso(s) }))
      .sort((a, b) => a.ultimo.localeCompare(b.ultimo) || a.estacionId.localeCompare(b.estacionId)),
  };
}

export type Tramo = Rango & { etiqueta: string; dias: number };

/** Columnas de la tabla: meses hasta dos años de periodo; años si es más largo. Los extremos cuentan solo los días consultados. */
export function tramosDe({ desde, hasta }: Rango): Tramo[] {
  const meses = (Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 + Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7)) + 1;
  const largo = meses <= MAX_MESES ? 7 : 4;
  const salida: Tramo[] = [];
  for (let inicio = desde; inicio <= hasta; ) {
    const [a, m] = [Number(inicio.slice(0, 4)), Number(inicio.slice(5, 7))];
    const cierre = new Date(largo === 7 ? Date.UTC(a, m, 0) : Date.UTC(a, 12, 0)).toISOString().slice(0, 10);
    const fin = cierre < hasta ? cierre : hasta;
    salida.push({ desde: inicio, hasta: fin, etiqueta: largo === 7 ? `${MESES[m - 1].slice(0, 3)} ${inicio.slice(2, 4)}` : String(a), dias: diasEntre(inicio, fin) });
    inicio = sumarDias(fin, 1);
  }
  return salida;
}

export type FilaEstado = { estacionId: string; total: number; tramos: (number | null)[] };

/** Fracción de días válidos por estación y tramo. Null antes del primer dato de la estación: todavía no operaba. */
export async function capturaDatos(parametro: string, series: SerieDisponible[], rango: Rango): Promise<{ tramos: Tramo[]; filas: FilaEstado[] }> {
  const tramos = tramosDe(rango);
  const ids = series.map((s) => s.estacionId);
  const largo = tramos[0]?.etiqueta.length === 4 ? 4 : 7;
  const conteos = await db.$queryRaw<{ estacionId: string; tramo: string; n: number }[]>`
    SELECT "estacionId", left(to_char("fecha", 'YYYY-MM-DD'), ${largo}::int) AS tramo, count(*)::int AS n FROM "MonitoreoDato"
    WHERE "parametro" = ${parametro} AND "estacionId" = ANY(${ids}::text[])
      AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
    GROUP BY 1, 2`;
  const n = new Map(conteos.map((c) => [`${c.estacionId}|${c.tramo}`, c.n]));
  const filas = series
    .filter((s) => s.desde <= rango.hasta && s.hasta >= rango.desde)
    .map((s) => {
      const validos = tramos.map((t) => n.get(`${s.estacionId}|${t.desde.slice(0, largo)}`) ?? 0);
      const inicio = s.desde > rango.desde ? s.desde : rango.desde;
      return {
        estacionId: s.estacionId,
        total: validos.reduce((x, y) => x + y, 0) / diasEntre(inicio, rango.hasta),
        tramos: tramos.map((t, i) => (t.hasta < s.desde ? null : validos[i] / diasEntre(t.desde > s.desde ? t.desde : s.desde, t.hasta))),
      };
    });
  return { tramos, filas };
}

/** Marca que la revisión anterior ya incluía las series repetidas: la primera vez queda como línea base y no se avisa. */
const CON_REPETIDAS = "REPETIDAS";
const claveRepetida = (r: SerieRepetida) => `REP|${r.a}|${r.b}|${r.desde}`;
const PROCESO = "red-monitoreo-estado";
const claveDe = (d: Pick<Detenida, "estacionId" | "parametro">) => `${d.estacionId}|${d.parametro}`;

/** Lo que falta avisar: solo novedades frente a la revisión anterior. La primera revisión no avisa, deja la línea base. */
export function novedades(actuales: string[], anteriores: string[] | null): string[] {
  if (anteriores === null) return [];
  const vistas = new Set(anteriores);
  return actuales.filter((c) => !vistas.has(c));
}

function leerAnteriores(resumen: string | null | undefined): string[] | null {
  try {
    const v: unknown = JSON.parse(resumen ?? "");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
}

/** Se ejecuta al terminar cada sincronización. Un solo correo con las series que dejaron de reportar desde la vez anterior. */
export async function revisarEstadoRed(ahora = new Date()): Promise<number> {
  const [grupos, previa] = await Promise.all([
    db.monitoreoDato.groupBy({ by: ["estacionId", "parametro"], where: { estacionId: { startsWith: "AIRE:" } }, _max: { fecha: true }, _min: { fecha: true }, _count: { _all: true } }),
    db.ejecucionProceso.findFirst({ where: { proceso: PROCESO, ok: true }, orderBy: { inicio: "desc" }, select: { resumen: true } }),
  ]);
  const dia = (d: Date) => d.toISOString().slice(0, 10);
  const { ultimo, detenidas } = seriesDetenidas(grupos.map((g) => ({ estacionId: g.estacionId, parametro: g.parametro, desde: dia(g._min.fecha!), hasta: dia(g._max.fecha!), registros: g._count._all })));
  if (!ultimo) return 0;
  const parada = diasEntre(ultimo, dia(ahora)) - 1 > DIAS_RED_DETENIDA ? [`RED|${ultimo}`] : [];
  // Solo las de contaminantes: son las que cambian un resultado frente a la norma.
  const repetidas = (await revisarRepetidas()).filter((r) => r.parametros.some((x) => CONTAMINANTES_AIRE.includes(x)));
  const anteriores = leerAnteriores(previa?.resumen);
  const actuales = [CON_REPETIDAS, ...parada, ...detenidas.map(claveDe), ...repetidas.map(claveRepetida)];
  const base = anteriores && !anteriores.includes(CON_REPETIDAS) ? [...anteriores, CON_REPETIDAS, ...repetidas.map(claveRepetida)] : anteriores;
  const nuevas = new Set(novedades(actuales, base));
  if (nuevas.size > 0) await avisar(ultimo, parada.some((c) => nuevas.has(c)), detenidas.filter((d) => nuevas.has(claveDe(d))), repetidas.filter((r) => nuevas.has(claveRepetida(r))));
  await db.ejecucionProceso.create({ data: { proceso: PROCESO, inicio: ahora, fin: new Date(), ok: true, resumen: JSON.stringify(actuales) } });
  return nuevas.size;
}

/** Va solo a los administradores y al correo de alertas: la sincronización corre antes de la jornada. */
async function avisar(ultimo: string, redDetenida: boolean, detenidas: Detenida[], repetidas: SerieRepetida[]) {
  const [admins, alertas, p, estaciones] = await Promise.all([
    db.usuario.findMany({ where: { activo: true, rol: "ADMIN" }, select: { email: true, correoNotificacion: true } }),
    correosAlertasSistema(),
    parametros(),
    db.monitoreoEstacion.findMany({ where: { id: { in: [...detenidas.map((d) => d.estacionId), ...repetidas.flatMap((r) => [r.a, r.b])] } }, select: { id: true, nombre: true } }),
  ]);
  const para = [...new Set([...alertas, ...admins.map((a) => (a.correoNotificacion || a.email).trim().toLowerCase())])].filter((c) => c.includes("@"));
  if (para.length === 0) throw new Error("No hay destinatarios para el aviso del estado de la red.");
  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  const filas = detenidas.map((d) => `<li>${escaparHtml(nombres.get(d.estacionId) ?? d.estacionId)}: ${escaparHtml(parametroDe("AIRE", d.parametro)?.nombre ?? d.parametro)}, último dato el ${fechaTexto(d.ultimo)}.</li>`).join("");
  const cuerpo = [
    redDetenida ? `<p>La red de calidad del aire no recibe datos nuevos desde el ${fechaTexto(ultimo)}.</p>` : "",
    filas ? `<p>Estaciones con reporte interrumpido, frente al último dato de la red (${fechaTexto(ultimo)}):</p><ul>${filas}</ul>` : "",
    repetidas.length ? `<p>Estaciones con los mismos valores en las mismas fechas. Se debe verificar en la base institucional a cuál corresponden:</p><ul>${repetidas.map((r) => `<li>${escaparHtml(nombres.get(r.a) ?? r.a)} y ${escaparHtml(nombres.get(r.b) ?? r.b)}: ${intervalo(r.desde, r.hasta)}, ${escaparHtml(parametrosRepetidos(r))}.</li>`).join("")}</ul>` : "",
  ].join("");
  const base = urlBasePlataforma(p.urlPlataforma);
  const r = await enviarCorreo({
    para,
    asunto: `${p.nombrePlataforma ?? "Plataforma"} — Red de monitoreo: ${redDetenida ? "sin datos nuevos" : detenidas.length ? "estaciones que dejaron de reportar" : "series repetidas entre estaciones"}`,
    html: plantillaCorreo("Estado de la red de monitoreo", cuerpo, base ? { texto: "Ver el estado de la red", url: `${base}/red-monitoreo/estado` } : undefined),
  });
  if (!r.ok) throw new Error(r.mensaje);
}
