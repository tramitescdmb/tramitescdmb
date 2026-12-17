import { Prisma, type AccionAuditoriaDoc, type TipoPQRSD } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { asegurarFechaPresentacion } from "@/lib/sgdea-fecha-presentacion";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";
import { SIN_GECON } from "@/lib/archivo-central";
import { ETIQUETA_TIPO_PQRSD } from "@/lib/pqrsd";
import { conCachePanel } from "@/lib/cache-panel";
import type { RangoPeriodo } from "@/lib/periodo-dashboard";

/**
 * Series para las gráficas del Panel de control del SGDEA. Siguen el criterio de conteo de
 * sgdea-indicadores.ts: sin memorandos ni anuladas, y con el mismo filtro de acceso de la bandeja.
 * Las fechas se agrupan en hora de Colombia.
 */

const ZONA = "America/Bogota";
const DIA_MS = 24 * 60 * 60 * 1000;
const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
/** AAAA-MM-DD en hora de Colombia. */
const claveDia = (d: Date) => fmtDia.format(d);
/** AAAA-MM en hora de Colombia. */
const claveMes = (d: Date) => claveDia(d).slice(0, 7);

export type MesSerie = { clave: string; etiqueta: string; detalle: string; desde: string; hasta: string };

/** Los últimos `n` meses (el actual incluido), del más antiguo al más reciente. */
export function ultimosMeses(n = 12, hoy = new Date()): MesSerie[] {
  const [a, m] = claveDia(hoy).split("-").map(Number);
  const meses: MesSerie[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const fecha = new Date(Date.UTC(a, m - 1 - i, 1));
    const anio = fecha.getUTCFullYear();
    const mes = fecha.getUTCMonth();
    const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
    const mm = String(mes + 1).padStart(2, "0");
    meses.push({
      clave: `${anio}-${mm}`,
      etiqueta: `${MESES_CORTOS[mes]} ${String(anio).slice(2)}`,
      detalle: `${MESES_LARGOS[mes]} de ${anio}`,
      desde: `${anio}-${mm}-01`,
      hasta: `${anio}-${mm}-${String(ultimo).padStart(2, "0")}`,
    });
  }
  return meses;
}

function inicioPrimerMes(meses: MesSerie[]): Date {
  // Medianoche de Colombia (UTC−5) del primer día del primer mes.
  return new Date(`${meses[0].desde}T05:00:00Z`);
}

function filtroBase(acceso: Prisma.ComunicacionWhereInput | null, extra: Prisma.ComunicacionWhereInput[]): Prisma.ComunicacionWhereInput {
  return { AND: [SIN_MEMORANDOS, { estado: { not: "ANULADA" } }, ...(acceso ? [acceso] : []), ...extra] };
}

export type Escala = "dia" | "mes" | "anio";
export type Tramo = { clave: string; etiqueta: string; detalle: string; desde?: string; hasta?: string };

const isoDia = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Tramos de tiempo de las gráficas del Resumen. Sin período: los últimos 12 meses (hora de Colombia).
 * Con período (fechas en UTC, igual que el filtro de la bandeja): días si abarca hasta 62 días,
 * meses hasta 36 meses y años si es más largo. Los tramos de mes o año llevan su rango para el enlace.
 */
export function tramosPeriodo(rango: RangoPeriodo) {
  if (!rango) {
    const meses = ultimosMeses(12);
    return { escala: "mes" as Escala, tramos: meses as Tramo[], inicio: inicioPrimerMes(meses), fin: null as Date | null, claveDe: claveMes };
  }
  const dias = Math.round((rango.hasta.getTime() - rango.desde.getTime()) / DIA_MS);
  const tramos: Tramo[] = [];
  if (dias <= 62) {
    for (let t = rango.desde.getTime(); t < rango.hasta.getTime(); t += DIA_MS) {
      const d = new Date(t);
      const dd = d.getUTCDate();
      const mes = d.getUTCMonth();
      tramos.push({ clave: isoDia(d), etiqueta: `${dd} ${MESES_CORTOS[mes]}`, detalle: `${dd} de ${MESES_LARGOS[mes]}` });
    }
    return { escala: "dia" as Escala, tramos, inicio: rango.desde, fin: rango.hasta, claveDe: isoDia };
  }
  const a0 = rango.desde.getUTCFullYear();
  const m0 = rango.desde.getUTCMonth();
  const ultimo = new Date(rango.hasta.getTime() - DIA_MS);
  const meses = (ultimo.getUTCFullYear() - a0) * 12 + ultimo.getUTCMonth() - m0 + 1;
  if (meses <= 36) {
    for (let i = 0; i < meses; i++) {
      const f = new Date(Date.UTC(a0, m0 + i, 1));
      const anio = f.getUTCFullYear();
      const mes = f.getUTCMonth();
      tramos.push({
        clave: `${anio}-${String(mes + 1).padStart(2, "0")}`,
        etiqueta: `${MESES_CORTOS[mes]} ${String(anio).slice(2)}`,
        detalle: `${MESES_LARGOS[mes]} de ${anio}`,
        desde: isoDia(f),
        hasta: isoDia(new Date(Date.UTC(anio, mes + 1, 0))),
      });
    }
    return { escala: "mes" as Escala, tramos, inicio: rango.desde, fin: rango.hasta, claveDe: (d: Date) => isoDia(d).slice(0, 7) };
  }
  for (let anio = a0; anio <= ultimo.getUTCFullYear(); anio++) {
    tramos.push({ clave: String(anio), etiqueta: String(anio), detalle: String(anio), desde: `${anio}-01-01`, hasta: `${anio}-12-31` });
  }
  return { escala: "anio" as Escala, tramos, inicio: rango.desde, fin: rango.hasta, claveDe: (d: Date) => isoDia(d).slice(0, 4) };
}

export const SERIES_OPORTUNIDAD = ["A tiempo", "Fuera de término", "Sin término"] as const;

/** Gráficas de la pestaña Resumen (últimos 12 meses). */
export async function graficasResumenSgdea(acceso: Prisma.ComunicacionWhereInput | null, rango: RangoPeriodo = null) {
  await asegurarFechaPresentacion();
  const { escala, tramos: meses, inicio: desde, fin, claveDe } = tramosPeriodo(rango);
  const hasta = fin ? { lt: fin } : {};

  const [radicados, respondidas] = await Promise.all([
    db.comunicacion.findMany({
      where: filtroBase(acceso, [{ fechaPresentacion: { gte: desde, ...hasta } }]),
      select: { tipo: true, tipoPqrsd: true, fechaPresentacion: true },
    }),
    // Recibidas con respuesta registrada en el período (fecha de la respuesta).
    db.comunicacion.findMany({
      where: filtroBase(acceso, [{ tipo: "RECIBIDA", respuestaEn: { gte: desde, ...hasta } }]),
      select: { respuestaEn: true, fechaVencimiento: true },
    }),
  ]);

  const indice = new Map(meses.map((m, i) => [m.clave, i]));

  // Recibidas y enviadas por mes de radicación.
  const porMes = meses.map(() => [0, 0]);
  // PQRSD por mes y tipo.
  const tiposPqrsd = new Map<TipoPQRSD, number>();
  const pqrsdPorMes = meses.map(() => new Map<TipoPQRSD, number>());
  for (const c of radicados) {
    const i = indice.get(claveDe(c.fechaPresentacion));
    if (i === undefined) continue;
    porMes[i][c.tipo === "RECIBIDA" ? 0 : 1] += 1;
    if (c.tipo === "RECIBIDA" && c.tipoPqrsd) {
      pqrsdPorMes[i].set(c.tipoPqrsd, (pqrsdPorMes[i].get(c.tipoPqrsd) ?? 0) + 1);
      tiposPqrsd.set(c.tipoPqrsd, (tiposPqrsd.get(c.tipoPqrsd) ?? 0) + 1);
    }
  }
  const ordenTipos = [...tiposPqrsd.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);

  // Oportunidad de la respuesta, por mes de la respuesta.
  const oportunidad = meses.map(() => [0, 0, 0]);
  for (const c of respondidas) {
    if (!c.respuestaEn) continue;
    const i = indice.get(claveDe(c.respuestaEn));
    if (i === undefined) continue;
    const serie = !c.fechaVencimiento ? 2 : c.respuestaEn <= c.fechaVencimiento ? 0 : 1;
    oportunidad[i][serie] += 1;
  }

  return {
    escala,
    meses,
    radicadosPorMes: meses.map((m, i) => ({ ...m, valores: porMes[i] })),
    pqrsd: {
      tipos: ordenTipos.map((t) => ({ clave: t, nombre: ETIQUETA_TIPO_PQRSD[t] })),
      porMes: meses.map((m, i) => ({ ...m, valores: ordenTipos.map((t) => pqrsdPorMes[i].get(t) ?? 0) })),
    },
    oportunidadPorMes: meses.map((m, i) => ({ ...m, valores: oportunidad[i] })),
  };
}

/** Radicados del mes en curso, día por día (pestaña Radicación). */
export async function radicadosDelMesPorDia(acceso: Prisma.ComunicacionWhereInput | null) {
  await asegurarFechaPresentacion();
  const [mes] = ultimosMeses(1);
  const desde = new Date(`${mes.desde}T05:00:00Z`);
  const filas = await db.comunicacion.findMany({
    where: filtroBase(acceso, [{ fechaPresentacion: { gte: desde } }]),
    select: { tipo: true, fechaPresentacion: true },
  });
  const ultimoDia = Number(mes.hasta.slice(8));
  const dias = Array.from({ length: ultimoDia }, () => [0, 0]);
  for (const c of filas) {
    const clave = claveDia(c.fechaPresentacion);
    if (!clave.startsWith(mes.clave)) continue;
    dias[Number(clave.slice(8)) - 1][c.tipo === "RECIBIDA" ? 0 : 1] += 1;
  }
  const nombreMes = mes.detalle.split(" de ")[0];
  return dias.map((valores, i) => ({ etiqueta: String(i + 1), detalle: `${i + 1} de ${nombreMes}`, valores }));
}

/** Gráficas de la pestaña Archivo (expedientes del SGDEA, sin GECON). */
export async function graficasArchivoSgdea() {
  return conCachePanel("panel-archivo-graficas", async () => {
    const meses = ultimosMeses(12);
    const desde = inicioPrimerMes(meses);
    const [documentos, aperturas] = await Promise.all([
      db.$queryRaw<{ mes: string; c: bigint }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ZONA}, 'YYYY-MM') mes, COUNT(*) c
        FROM "DocumentoArchivo" WHERE "retiradoEn" IS NULL AND "createdAt" >= ${desde} GROUP BY 1`,
      db.expedienteDocumental.findMany({ where: { ...SIN_GECON, fechaApertura: { gte: desde } }, select: { fechaApertura: true } }),
    ]);

    const indice = new Map(meses.map((m, i) => [m.clave, i]));
    const porMes = meses.map(() => [0, 0]);
    for (const e of aperturas) {
      const i = indice.get(claveMes(e.fechaApertura));
      if (i !== undefined) porMes[i][0] += 1;
    }
    for (const d of documentos) {
      const i = indice.get(d.mes);
      if (i !== undefined) porMes[i][1] += Number(d.c);
    }

    return {
      expedientesPorMes: meses.map((m, i) => ({ ...m, valores: [porMes[i][0]] })),
      documentosPorMes: meses.map((m, i) => ({ ...m, valores: [porMes[i][1]] })),
    };
  });
}

export const SERIES_INCIDENCIAS = ["Accesos fallidos", "Cargues rechazados", "Errores de ejecución"] as const;

/** Gráficas de la pestaña Sistema (últimos 30 días). */
export async function graficasSistemaSgdea() {
  return conCachePanel(
    "panel-sistema-graficas",
    async () => {
      const hoy = new Date();
      const dias = Array.from({ length: 30 }, (_, i) => claveDia(new Date(hoy.getTime() - (29 - i) * DIA_MS)));
      const desde = new Date(`${dias[0]}T05:00:00Z`);
      const diaSql = (col: string) => Prisma.sql`to_char((${Prisma.raw(`"${col}"`)} AT TIME ZONE 'UTC') AT TIME ZONE ${ZONA}, 'YYYY-MM-DD')`;
      const [logins, eventos] = await Promise.all([
        db.$queryRaw<{ dia: string; c: bigint }[]>`
          SELECT ${diaSql("createdAt")} dia, COUNT(*) c FROM "RegistroAuditoria"
          WHERE tipo = 'LOGIN_FALLIDO' AND "createdAt" >= ${desde} GROUP BY 1`,
        db.$queryRaw<{ dia: string; accion: AccionAuditoriaDoc; c: bigint }[]>`
          SELECT ${diaSql("createdAt")} dia, accion, COUNT(*) c FROM "AuditoriaDoc"
          WHERE accion IN ('CARGA_FALLIDA', 'ERROR_EJECUCION') AND "createdAt" >= ${desde} GROUP BY 1, 2`,
      ]);
      const indice = new Map(dias.map((d, i) => [d, i]));
      const incidencias = dias.map(() => [0, 0, 0]);
      for (const l of logins) {
        const i = indice.get(l.dia);
        if (i !== undefined) incidencias[i][0] += Number(l.c);
      }
      for (const e of eventos) {
        const i = indice.get(e.dia);
        if (i === undefined) continue;
        const n = Number(e.c);
        if (e.accion === "CARGA_FALLIDA") incidencias[i][1] += n;
        else if (e.accion === "ERROR_EJECUCION") incidencias[i][2] += n;
      }
      const rotulo = (d: string) => {
        const [, mm, dd] = d.split("-").map(Number);
        return { etiqueta: `${dd} ${MESES_CORTOS[mm - 1]}`, detalle: `${dd} de ${MESES_LARGOS[mm - 1]}`, dia: d };
      };
      return {
        incidenciasPorDia: dias.map((d, i) => ({ ...rotulo(d), valores: incidencias[i] })),
      };
    },
    60_000,
  );
}

/** Dependencias que más reciben, con los filtros del panel (destino de la recibida o la enviada). */
export async function porDependenciaSgdea(where: Prisma.ComunicacionWhereInput, rango: RangoPeriodo = null) {
  const filas = await db.comunicacion.groupBy({
    by: ["dependenciaDestinoId"],
    where: filtroBase(where, [{ dependenciaDestinoId: { not: null } }, ...(rango ? [{ fechaPresentacion: { gte: rango.desde, lt: rango.hasta } }] : [])]),
    _count: { _all: true },
    orderBy: { _count: { dependenciaDestinoId: "desc" } },
    take: 8,
  });
  const nombres = await db.dependencia.findMany({ where: { id: { in: filas.map((f) => f.dependenciaDestinoId!) } }, select: { id: true, nombre: true } });
  return filas.map((f) => ({ id: f.dependenciaDestinoId!, etiqueta: nombres.find((n) => n.id === f.dependenciaDestinoId)?.nombre ?? "—", valor: f._count._all }));
}
