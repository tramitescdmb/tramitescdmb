import type { EstadoComunicacion, MedioComunicacion, Prisma, TipoPQRSD } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { asegurarFechaPresentacion } from "@/lib/sgdea-fecha-presentacion";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";
import { ESTADOS_ABIERTOS_TERMINO } from "@/lib/correspondencia-data";
import { ETIQUETA_TIPO_PQRSD } from "@/lib/pqrsd";
import type { RangoPeriodo } from "@/lib/periodo-dashboard";

/**
 * Indicadores de radicación del Panel de control del SGDEA.
 *
 * Criterio único (el mismo de la bandeja y de sus filtros):
 * - Radicados = recibidas + enviadas. Los memorandos tienen su propio módulo y no cuentan.
 * - Las anuladas no cuentan en ninguna cifra; se informan aparte.
 * - PQRSD = recibidas clasificadas con un tipo de petición, queja, reclamo, sugerencia o denuncia (parte de las recibidas).
 * - En gestión = radicados sin respuesta ni cierre (radicada, en reparto, asignada, en trámite o con información requerida).
 * - Radicados = en gestión + respondidas + archivadas + trasladadas a trámite (cuadre exacto).
 *
 * Se cuentan con el mismo filtro de acceso que usa la bandeja, para que cada cifra coincida con la lista que abre.
 */

export const ETIQUETA_MEDIO: Record<MedioComunicacion, string> = {
  FISICO: "Físico",
  CORREO_ELECTRONICO: "Correo electrónico",
  WEB: "Portal web",
  FAX: "Fax",
  PRESENCIAL: "Presencial",
  TELEFONICO: "Telefónico",
  OTRO: "Otro",
};

export type ResumenRadicados = {
  total: number;
  recibidas: number;
  enviadas: number;
  pqrsd: number;
  recibidasSinPqrsd: number;
  enGestion: number;
  respondidas: number;
  archivadas: number;
  trasladadas: number;
  anuladas: number;
  termino: { vencidas: number; porVencer: number; aTiempo: number; sinTermino: number };
  porTipoPqrsd: { clave: TipoPQRSD; etiqueta: string; valor: number }[];
  porMedio: { clave: MedioComunicacion | "sin_medio"; etiqueta: string; valor: number }[];
};

const ABIERTOS = new Set<EstadoComunicacion>(ESTADOS_ABIERTOS_TERMINO);
const TRES_DIAS_MS = 3 * 24 * 60 * 60 * 1000;

function base(acceso: Prisma.ComunicacionWhereInput | null, rango: RangoPeriodo): Prisma.ComunicacionWhereInput[] {
  const and: Prisma.ComunicacionWhereInput[] = [SIN_MEMORANDOS];
  if (acceso) and.push(acceso);
  if (rango) and.push({ fechaPresentacion: { gte: rango.desde, lt: rango.hasta } });
  return and;
}

export async function resumenRadicados(acceso: Prisma.ComunicacionWhereInput | null, rango: RangoPeriodo = null): Promise<ResumenRadicados> {
  await asegurarFechaPresentacion();
  const and = base(acceso, rango);
  const vigentes: Prisma.ComunicacionWhereInput = { AND: [...and, { estado: { not: "ANULADA" } }] };
  const abiertos: Prisma.ComunicacionWhereInput = { AND: [...and, { estado: { in: ESTADOS_ABIERTOS_TERMINO } }] };
  const ahora = new Date();
  const en3Dias = new Date(ahora.getTime() + TRES_DIAS_MS);

  const [porTipoEstado, porTipoPqrsdRaw, porMedioRaw, vencidas, porVencer, sinTermino] = await Promise.all([
    db.comunicacion.groupBy({ by: ["tipo", "estado"], where: { AND: and }, _count: { _all: true } }),
    db.comunicacion.groupBy({ by: ["tipoPqrsd"], where: { AND: [vigentes, { tipo: "RECIBIDA", tipoPqrsd: { not: null } }] }, _count: { _all: true } }),
    db.comunicacion.groupBy({ by: ["medio"], where: { AND: [vigentes, { tipo: "RECIBIDA" }] }, _count: { _all: true } }),
    db.comunicacion.count({ where: { AND: [abiertos, { fechaVencimiento: { lt: ahora } }] } }),
    db.comunicacion.count({ where: { AND: [abiertos, { fechaVencimiento: { gte: ahora, lt: en3Dias } }] } }),
    db.comunicacion.count({ where: { AND: [abiertos, { fechaVencimiento: null }] } }),
  ]);

  let recibidas = 0, enviadas = 0, enGestion = 0, respondidas = 0, archivadas = 0, trasladadas = 0, anuladas = 0;
  for (const fila of porTipoEstado) {
    const n = fila._count._all;
    if (fila.estado === "ANULADA") {
      anuladas += n;
      continue;
    }
    if (fila.tipo === "RECIBIDA") recibidas += n;
    else if (fila.tipo === "ENVIADA") enviadas += n;
    if (ABIERTOS.has(fila.estado)) enGestion += n;
    else if (fila.estado === "RESPONDIDA") respondidas += n;
    else if (fila.estado === "ARCHIVADA") archivadas += n;
    else if (fila.estado === "TRASLADADA_TRAMITE") trasladadas += n;
  }

  const porTipoPqrsd = porTipoPqrsdRaw
    .filter((f): f is typeof f & { tipoPqrsd: TipoPQRSD } => f.tipoPqrsd !== null)
    .map((f) => ({ clave: f.tipoPqrsd, etiqueta: ETIQUETA_TIPO_PQRSD[f.tipoPqrsd], valor: f._count._all }))
    .sort((a, b) => b.valor - a.valor);
  const pqrsd = porTipoPqrsd.reduce((t, f) => t + f.valor, 0);

  const porMedio = porMedioRaw
    .map((f) => ({
      clave: (f.medio ?? "sin_medio") as MedioComunicacion | "sin_medio",
      etiqueta: f.medio ? ETIQUETA_MEDIO[f.medio] : "Sin canal registrado",
      valor: f._count._all,
    }))
    .sort((a, b) => b.valor - a.valor);

  return {
    total: recibidas + enviadas,
    recibidas,
    enviadas,
    pqrsd,
    recibidasSinPqrsd: recibidas - pqrsd,
    enGestion,
    respondidas,
    archivadas,
    trasladadas,
    anuladas,
    termino: { vencidas, porVencer, aTiempo: Math.max(0, enGestion - vencidas - porVencer - sinTermino), sinTermino },
    porTipoPqrsd,
    porMedio,
  };
}

export type SerieRadicados = { escala: "dia" | "mes"; puntos: { label: string; value: number }[] };

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/**
 * Radicados en el tiempo. Si los radicados de los últimos 12 meses caen en menos de 3 meses distintos
 * (sistema recién puesto en marcha), la curva mensual sería una línea plana con un salto al final:
 * entonces se muestran los últimos 30 días, día por día.
 */
export async function serieRadicados(): Promise<SerieRadicados> {
  const hoy = new Date();
  const desdeMes = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1);
  const mensual = await db.$queryRaw<{ anio: number; mes: number; total: bigint }[]>`
    SELECT EXTRACT(YEAR FROM "fechaRadicacion" AT TIME ZONE 'America/Bogota')::int AS anio,
           EXTRACT(MONTH FROM "fechaRadicacion" AT TIME ZONE 'America/Bogota')::int AS mes,
           COUNT(*)::bigint AS total
    FROM "Comunicacion"
    WHERE tipo <> 'INTERNA' AND estado <> 'ANULADA' AND "fechaRadicacion" >= ${desdeMes}
    GROUP BY 1, 2
  `;
  if (mensual.filter((m) => Number(m.total) > 0).length >= 3) {
    const conteo = new Map(mensual.map((m) => [`${m.anio}-${m.mes}`, Number(m.total)]));
    const puntos = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      puntos.push({ label: `${MESES_CORTOS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, value: conteo.get(`${d.getFullYear()}-${d.getMonth() + 1}`) ?? 0 });
    }
    return { escala: "mes", puntos };
  }

  const desdeDia = new Date(hoy.getTime() - 29 * 24 * 60 * 60 * 1000);
  desdeDia.setHours(0, 0, 0, 0);
  const diario = await db.$queryRaw<{ dia: string; total: bigint }[]>`
    SELECT to_char("fechaRadicacion" AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD') AS dia, COUNT(*)::bigint AS total
    FROM "Comunicacion"
    WHERE tipo <> 'INTERNA' AND estado <> 'ANULADA' AND "fechaRadicacion" >= ${desdeDia}
    GROUP BY 1
  `;
  const conteo = new Map(diario.map((d) => [d.dia, Number(d.total)]));
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
  const puntos = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(hoy.getTime() - i * 24 * 60 * 60 * 1000);
    const clave = fmt.format(d);
    const [, mm, dd] = clave.split("-");
    puntos.push({ label: `${Number(dd)} ${MESES_CORTOS[Number(mm) - 1]}`, value: conteo.get(clave) ?? 0 });
  }
  return { escala: "dia", puntos };
}
