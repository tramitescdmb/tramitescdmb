import { Prisma, type AccionAuditoriaDoc, type TipoPQRSD } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";
import { SIN_GECON } from "@/lib/archivo-central";
import { ETIQUETA_TIPO_PQRSD } from "@/lib/pqrsd";
import { ETIQUETA_ACCION_BITACORA } from "@/lib/correspondencia-bitacora";
import { conCachePanel } from "@/lib/cache-panel";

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

export const TRAMOS_RESPUESTA = ["≤ 5", "6–10", "11–15", "16–30", "> 30"] as const;
const tramoRespuesta = (dias: number) => (dias <= 5 ? 0 : dias <= 10 ? 1 : dias <= 15 ? 2 : dias <= 30 ? 3 : 4);

export const SERIES_OPORTUNIDAD = ["A tiempo", "Fuera de término", "Sin término"] as const;

/** Gráficas de la pestaña Resumen (últimos 12 meses). */
export async function graficasResumenSgdea(acceso: Prisma.ComunicacionWhereInput | null) {
  const meses = ultimosMeses(12);
  const desde = inicioPrimerMes(meses);

  const [radicados, respondidas] = await Promise.all([
    db.comunicacion.findMany({
      where: filtroBase(acceso, [{ fechaRadicacion: { gte: desde } }]),
      select: { tipo: true, tipoPqrsd: true, fechaRadicacion: true },
    }),
    // Recibidas con respuesta registrada en los últimos 12 meses (fecha de la respuesta).
    db.comunicacion.findMany({
      where: filtroBase(acceso, [{ tipo: "RECIBIDA", respuestaEn: { gte: desde } }]),
      select: { fechaRadicacion: true, respuestaEn: true, fechaVencimiento: true },
    }),
  ]);

  const indice = new Map(meses.map((m, i) => [m.clave, i]));

  // Recibidas y enviadas por mes de radicación.
  const porMes = meses.map(() => [0, 0]);
  // PQRSD por mes y tipo.
  const tiposPqrsd = new Map<TipoPQRSD, number>();
  const pqrsdPorMes = meses.map(() => new Map<TipoPQRSD, number>());
  for (const c of radicados) {
    const i = indice.get(claveMes(c.fechaRadicacion));
    if (i === undefined) continue;
    porMes[i][c.tipo === "RECIBIDA" ? 0 : 1] += 1;
    if (c.tipo === "RECIBIDA" && c.tipoPqrsd) {
      pqrsdPorMes[i].set(c.tipoPqrsd, (pqrsdPorMes[i].get(c.tipoPqrsd) ?? 0) + 1);
      tiposPqrsd.set(c.tipoPqrsd, (tiposPqrsd.get(c.tipoPqrsd) ?? 0) + 1);
    }
  }
  const ordenTipos = [...tiposPqrsd.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);

  // Oportunidad de la respuesta (por mes de la respuesta) y días corridos hasta responder.
  const oportunidad = meses.map(() => [0, 0, 0]);
  const tramos = TRAMOS_RESPUESTA.map(() => 0);
  for (const c of respondidas) {
    if (!c.respuestaEn) continue;
    const i = indice.get(claveMes(c.respuestaEn));
    if (i !== undefined) {
      const serie = !c.fechaVencimiento ? 2 : c.respuestaEn <= c.fechaVencimiento ? 0 : 1;
      oportunidad[i][serie] += 1;
    }
    const dias = Math.max(0, Math.round((c.respuestaEn.getTime() - c.fechaRadicacion.getTime()) / DIA_MS));
    tramos[tramoRespuesta(dias)] += 1;
  }

  return {
    meses,
    radicadosPorMes: meses.map((m, i) => ({ ...m, valores: porMes[i] })),
    pqrsd: {
      tipos: ordenTipos.map((t) => ({ clave: t, nombre: ETIQUETA_TIPO_PQRSD[t] })),
      porMes: meses.map((m, i) => ({ ...m, valores: ordenTipos.map((t) => pqrsdPorMes[i].get(t) ?? 0) })),
    },
    oportunidadPorMes: meses.map((m, i) => ({ ...m, valores: oportunidad[i] })),
    tiempoRespuesta: TRAMOS_RESPUESTA.map((t, i) => ({ etiqueta: t, valor: tramos[i] })),
  };
}

/** Radicados del mes en curso, día por día (pestaña Radicación). */
export async function radicadosDelMesPorDia(acceso: Prisma.ComunicacionWhereInput | null) {
  const [mes] = ultimosMeses(1);
  const desde = new Date(`${mes.desde}T05:00:00Z`);
  const filas = await db.comunicacion.findMany({
    where: filtroBase(acceso, [{ fechaRadicacion: { gte: desde } }]),
    select: { tipo: true, fechaRadicacion: true },
  });
  const ultimoDia = Number(mes.hasta.slice(8));
  const dias = Array.from({ length: ultimoDia }, () => [0, 0]);
  for (const c of filas) {
    const clave = claveDia(c.fechaRadicacion);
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
    const [porDependenciaRaw, porSerieRaw, documentos, aperturas] = await Promise.all([
      db.expedienteDocumental.groupBy({ by: ["dependenciaId"], where: SIN_GECON, _count: { _all: true } }),
      db.expedienteDocumental.groupBy({ by: ["serieId"], where: { ...SIN_GECON, serieId: { not: null } }, _count: { _all: true } }),
      db.$queryRaw<{ mes: string; c: bigint }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ZONA}, 'YYYY-MM') mes, COUNT(*) c
        FROM "DocumentoArchivo" WHERE "retiradoEn" IS NULL AND "createdAt" >= ${desde} GROUP BY 1`,
      db.expedienteDocumental.findMany({ where: { ...SIN_GECON, fechaApertura: { gte: desde } }, select: { fechaApertura: true } }),
    ]);

    const topDep = porDependenciaRaw.sort((a, b) => b._count._all - a._count._all).slice(0, 8);
    const topSerie = porSerieRaw.sort((a, b) => b._count._all - a._count._all).slice(0, 8);
    const [deps, series] = await Promise.all([
      db.dependencia.findMany({ where: { id: { in: topDep.map((d) => d.dependenciaId) } }, select: { id: true, nombre: true } }),
      db.serieDocumental.findMany({ where: { id: { in: topSerie.map((s) => s.serieId!).filter(Boolean) } }, select: { id: true, codigo: true, nombre: true } }),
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
      porDependencia: topDep.map((d) => ({ id: d.dependenciaId, etiqueta: deps.find((x) => x.id === d.dependenciaId)?.nombre ?? "—", valor: d._count._all })),
      porSerie: topSerie.map((s) => {
        const serie = series.find((x) => x.id === s.serieId);
        return { id: s.serieId!, etiqueta: serie ? `${serie.codigo} ${serie.nombre}` : "—", valor: s._count._all };
      }),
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
          WHERE "createdAt" >= ${desde} GROUP BY 1, 2`,
      ]);
      const indice = new Map(dias.map((d, i) => [d, i]));
      const incidencias = dias.map(() => [0, 0, 0]);
      const actividad = dias.map(() => [0]);
      const porAccion = new Map<AccionAuditoriaDoc, number>();
      for (const l of logins) {
        const i = indice.get(l.dia);
        if (i !== undefined) incidencias[i][0] += Number(l.c);
      }
      for (const e of eventos) {
        const i = indice.get(e.dia);
        if (i === undefined) continue;
        const n = Number(e.c);
        actividad[i][0] += n;
        porAccion.set(e.accion, (porAccion.get(e.accion) ?? 0) + n);
        if (e.accion === "CARGA_FALLIDA") incidencias[i][1] += n;
        else if (e.accion === "ERROR_EJECUCION") incidencias[i][2] += n;
      }
      const rotulo = (d: string) => {
        const [, mm, dd] = d.split("-").map(Number);
        return { etiqueta: `${dd} ${MESES_CORTOS[mm - 1]}`, detalle: `${dd} de ${MESES_LARGOS[mm - 1]}`, dia: d };
      };
      return {
        desde: dias[0],
        hasta: dias[dias.length - 1],
        incidenciasPorDia: dias.map((d, i) => ({ ...rotulo(d), valores: incidencias[i] })),
        actividadPorDia: dias.map((d, i) => ({ ...rotulo(d), valores: actividad[i] })),
        porAccion: [...porAccion.entries()]
          .map(([accion, valor]) => ({ accion, etiqueta: ETIQUETA_ACCION_BITACORA[accion] ?? accion, valor }))
          .sort((a, b) => b.valor - a.valor)
          .slice(0, 8),
      };
    },
    60_000,
  );
}
