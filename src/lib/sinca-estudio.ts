import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { SincaSolicitudApi } from "@/lib/sinca";
import { paginaSolicitudes, parseEntero, parseFecha, parseTipo, puntoDeSolicitud, recolectorCoordenadas } from "@/lib/sinca-sync";
import { parsePorPagina } from "@/lib/vista-lista";

/**
 * Solicitudes de SINCA 1.0 en estado «Estudio»: solo metadatos, para consultarlas en Trámites
 * antes de importar un trámite completo al SIC. No se tramita ni se cambia nada en SINCA.
 *
 * Categorías (según el último movimiento: fecha de la última etapa de Oracle o, si no hay, la de recibido):
 *  - «En gestión»: movimiento en los últimos 2 años.
 *  - «Sin movimiento»: 2 años o más sin movimiento, o sin fecha.
 */

export const ANIOS_EN_GESTION = 2;

/** Rangos de actividad según años desde el último movimiento: [desde, hasta). */
export const RANGOS_ACTIVIDAD = {
  u1: { etiqueta: "Gestionado el último año", corta: "Último año", desde: 0, hasta: 1 },
  "1a2": { etiqueta: "Gestionado hace 1 a 2 años", corta: "1 a 2 años", desde: 1, hasta: 2 },
  "2a5": { etiqueta: "Sin movimiento 2 a 5 años", corta: "2 a 5 años", desde: 2, hasta: 5 },
  "5a10": { etiqueta: "Sin movimiento 5 a 10 años", corta: "5 a 10 años", desde: 5, hasta: 10 },
  "10m": { etiqueta: "Sin movimiento 10 años o más", corta: "10 años o más", desde: 10, hasta: null },
} as const;

export type RangoActividad = keyof typeof RANGOS_ACTIVIDAD;
export const ORDEN_RANGOS = Object.keys(RANGOS_ACTIVIDAD) as RangoActividad[];

/** Grupos: «En gestión» = último año + 1 a 2 años; «Sin movimiento» = 2 años o más (o sin fecha). */
export const CATEGORIAS_ESTUDIO = {
  gestion: { etiqueta: "En gestión", detalle: `Con movimiento en los últimos ${ANIOS_EN_GESTION} años`, rangos: ["u1", "1a2"] as RangoActividad[] },
  rezago: { etiqueta: "Sin movimiento", detalle: `${ANIOS_EN_GESTION} años o más sin movimiento`, rangos: ["2a5", "5a10", "10m"] as RangoActividad[] },
} as const;

export type CategoriaEstudio = keyof typeof CATEGORIAS_ESTUDIO;

function haceAnios(anios: number, hoy: Date): Date {
  const d = new Date(hoy);
  d.setUTCFullYear(d.getUTCFullYear() - anios);
  return d;
}

/** Fecha desde la cual una solicitud cuenta como «En gestión». */
export function limiteEnGestion(hoy: Date = new Date()): Date {
  return haceAnios(ANIOS_EN_GESTION, hoy);
}

export function rangoActividad(ultimoMovimiento: Date | null, hoy: Date = new Date()): RangoActividad {
  if (!ultimoMovimiento) return "10m";
  for (const r of ORDEN_RANGOS) {
    const { desde, hasta } = RANGOS_ACTIVIDAD[r];
    if (ultimoMovimiento <= haceAnios(desde, hoy) && (hasta === null || ultimoMovimiento > haceAnios(hasta, hoy))) return r;
  }
  return "u1"; // fecha futura
}

export function categoriaEstudio(ultimoMovimiento: Date | null, hoy: Date = new Date()): CategoriaEstudio {
  return ultimoMovimiento && ultimoMovimiento > limiteEnGestion(hoy) ? "gestion" : "rezago";
}

/** Antigüedad legible del último movimiento (p. ej. «3 meses», «12 años»). */
export function antiguedad(ultimoMovimiento: Date | null, hoy: Date = new Date()): string {
  if (!ultimoMovimiento) return "Sin fecha";
  const dias = Math.max(0, Math.floor((hoy.getTime() - ultimoMovimiento.getTime()) / 86_400_000));
  if (dias < 31) return dias === 1 ? "1 día" : `${dias} días`;
  const meses = Math.floor(dias / 30.44);
  if (meses < 12) return meses === 1 ? "1 mes" : `${meses} meses`;
  const anios = Math.floor(dias / 365.25);
  return anios === 1 ? "1 año" : `${anios} años`;
}

function texto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") {
    const o = v as { label?: unknown; value?: unknown };
    return texto(o.label ?? o.value ?? null);
  }
  const s = String(v).trim();
  return s ? s : null;
}

export function esEstudio(row: SincaSolicitudApi): boolean {
  return (texto(row.estado_sol) ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase() === "ESTUDIO";
}

type EtapaCargada = { etapa: string; fecha: Date | null };

/** Convierte una fila de /presinca/solicitud en la fila guardada. No guarda correo, teléfono ni dirección. */
export function filaEstudio(row: SincaSolicitudApi, etapa?: EtapaCargada | null): Prisma.SincaSolicitudEstudioCreateManyInput | null {
  const nro = Number(row.nrosolicitud_sol);
  if (!Number.isInteger(nro) || nro <= 0) return null;
  const tipo = texto(row.tipo_solicitud);
  const { codigo, nombre } = parseTipo(tipo);
  const fechaRecibido = parseFecha(texto(row.fecharecibido_sol));
  const punto = puntoDeSolicitud(row);
  const fechaEtapa = etapa?.fecha ?? null;
  return {
    nroSolicitud: nro,
    fechaRecibido,
    tipoSolicitud: tipo,
    tipoSolicitudCodigo: codigo,
    tipoSolicitudNombre: nombre,
    indTipoSolicitud: texto(row.indtiposol_sol),
    origen: texto(row.origen_sol),
    nroOrigen: texto(row.nroorigen_sol),
    expediente: texto(row.expediente_sol),
    proyecto: texto(row.proyecto_sol) ?? "",
    tipoProyecto: texto(row.tipoproyecto_sol),
    departamento: texto(row.departamento),
    municipio: texto(row.municipio),
    vereda: texto(row.correg_cor),
    barrio: texto(row.barrio),
    representanteLegal: texto(row.replegal_sol),
    idRepresentante: texto(row.idreplegal_sol),
    cantidadInteresados: parseEntero(texto(row.cantidad_interesado)),
    lat: punto?.lat ?? null,
    lon: punto?.lon ?? null,
    ultimaEtapa: etapa?.etapa ?? null,
    fechaUltimaEtapa: fechaEtapa,
    ultimoMovimiento: fechaEtapa ?? fechaRecibido,
  };
}

export interface ResultadoCargaEstudio {
  ok: boolean;
  error?: string;
  totalApi: number | null;
  leidas: number;
  omitidas: number;
  enEstudio: number;
  conEtapa: number;
  enGestion: number;
  sinMovimiento: number;
}

/**
 * Lee todas las solicitudes del API de SINCA (solo GET), toma las que están en «Estudio» y
 * reemplaza la tabla en una sola transacción. Si la lectura queda incompleta no toca nada.
 */
export async function cargarSolicitudesEstudio(
  progreso: (pagina: number, ultima: number) => void = () => {},
  alLeer: (filas: SincaSolicitudApi[]) => void = () => {}
): Promise<ResultadoCargaEstudio> {
  const POR_PAGINA = 500;
  const porNro = new Map<number, SincaSolicitudApi>();
  let leidas = 0;
  let omitidas = 0;
  let totalApi: number | null = null;
  let ultima = 1;
  for (let page = 1; page <= ultima; page++) {
    const p = await paginaSolicitudes(page, POR_PAGINA, "ASC");
    if (p.ultima !== null) ultima = p.ultima;
    if (p.total !== undefined) totalApi = p.total;
    omitidas += p.omitidas;
    leidas += p.filas.length;
    alLeer(p.filas);
    for (const r of p.filas) if (esEstudio(r)) porNro.set(Number(r.nrosolicitud_sol), r);
    progreso(page, ultima);
  }

  const etapas = new Map(
    (await db.sincaEtapa.findMany({ select: { nroSolicitud: true, etapa: true, fecha: true } })).map((e) => [e.nroSolicitud, e])
  );
  const filas = [...porNro.values()]
    .map((r) => filaEstudio(r, etapas.get(Number(r.nrosolicitud_sol))))
    .filter((f): f is Prisma.SincaSolicitudEstudioCreateManyInput => f !== null);
  const hoy = new Date();
  const enGestion = filas.filter((f) => categoriaEstudio(f.ultimoMovimiento ? new Date(f.ultimoMovimiento) : null, hoy) === "gestion").length;
  const base: ResultadoCargaEstudio = {
    ok: false,
    totalApi,
    leidas,
    omitidas,
    enEstudio: filas.length,
    conEtapa: filas.filter((f) => f.ultimaEtapa).length,
    enGestion,
    sinMovimiento: filas.length - enGestion,
  };

  const problema =
    totalApi === null
      ? "El API de SINCA no informó el total de solicitudes"
      : leidas < totalApi * 0.9
        ? `Solo se leyeron ${leidas} de ${totalApi} solicitudes`
        : filas.length === 0
          ? "No llegó ninguna solicitud en Estudio"
          : null;
  if (problema) return { ...base, error: `${problema}; no se cambió nada.` };

  const ahora = new Date();
  const LOTE = 1000;
  const operaciones: Prisma.PrismaPromise<unknown>[] = [db.sincaSolicitudEstudio.deleteMany({})];
  for (let i = 0; i < filas.length; i += LOTE) {
    operaciones.push(db.sincaSolicitudEstudio.createMany({ data: filas.slice(i, i + LOTE).map((f) => ({ ...f, cargadoEn: ahora })) }));
  }
  await db.$transaction(operaciones);
  return { ...base, ok: true };
}

let cargaEnCurso: Promise<ResultadoCargaEstudio & { coordenadasCompletadas: number }> | null = null;

/**
 * Lo que sigue a la sincronización de resoluciones, en segundo plano: recarga las solicitudes en Estudio y, con la misma
 * lectura, completa las coordenadas de las resoluciones que no las tienen (aunque la lectura quede a medias).
 */
export function cargarEstudioYCoordenadas(): Promise<ResultadoCargaEstudio & { coordenadasCompletadas: number }> {
  cargaEnCurso ??= (async () => {
    const recolector = await recolectorCoordenadas();
    let coordenadasCompletadas = 0;
    let carga: ResultadoCargaEstudio;
    try {
      carga = await cargarSolicitudesEstudio(undefined, recolector.agregar);
    } finally {
      coordenadasCompletadas = await recolector.guardar();
    }
    return { ...carga, coordenadasCompletadas };
  })().finally(() => {
    cargaEnCurso = null;
  });
  return cargaEnCurso;
}

// ---------------------------------------------------------------- consultas

export type FiltrosEstudio = {
  q?: string;
  /** gestion (predeterminado) | rezago | todas | uno de RANGOS_ACTIVIDAD */
  actividad?: string;
  tipo?: string;
  municipio?: string;
  etapa?: string;
  anio?: string;
  page?: string;
  vista?: string;
};

export type FiltroActividad = CategoriaEstudio | RangoActividad | "todas";

export function actividadFiltro(valor: string | undefined): FiltroActividad {
  if (valor === "rezago" || valor === "todas") return valor;
  if (valor && valor in RANGOS_ACTIVIDAD) return valor as RangoActividad;
  return "gestion";
}

export function etiquetaActividad(a: FiltroActividad): string {
  if (a === "todas") return "Todas en estudio";
  if (a === "gestion" || a === "rezago") return CATEGORIAS_ESTUDIO[a].etiqueta;
  return RANGOS_ACTIVIDAD[a].etiqueta;
}

export function whereRango(r: RangoActividad, hoy: Date): Prisma.SincaSolicitudEstudioWhereInput {
  const { desde, hasta } = RANGOS_ACTIVIDAD[r];
  const fecha: Prisma.DateTimeNullableFilter = { lte: haceAnios(desde, hoy), ...(hasta === null ? {} : { gt: haceAnios(hasta, hoy) }) };
  if (r === "u1") delete fecha.lte; // incluye fechas futuras mal digitadas
  return hasta === null ? { OR: [{ ultimoMovimiento: fecha }, { ultimoMovimiento: null }] } : { ultimoMovimiento: fecha };
}

function whereActividad(a: FiltroActividad, hoy: Date): Prisma.SincaSolicitudEstudioWhereInput {
  if (a === "todas") return {};
  const rangos = a === "gestion" || a === "rezago" ? CATEGORIAS_ESTUDIO[a].rangos : [a];
  return { OR: rangos.map((r) => whereRango(r, hoy)) };
}

export function whereEstudio(f: FiltrosEstudio, hoy: Date = new Date()): Prisma.SincaSolicitudEstudioWhereInput {
  const y: Prisma.SincaSolicitudEstudioWhereInput[] = [whereActividad(actividadFiltro(f.actividad), hoy)];
  if (f.tipo) y.push(f.tipo === "-" ? { tipoSolicitudCodigo: null } : { tipoSolicitudCodigo: f.tipo });
  if (f.municipio) y.push({ municipio: f.municipio });
  if (f.etapa) y.push(f.etapa === "-" ? { ultimaEtapa: null } : { ultimaEtapa: f.etapa });
  if (f.anio === "-") y.push({ fechaRecibido: null });
  else if (f.anio && /^\d{4}$/.test(f.anio)) {
    const a = Number(f.anio);
    y.push({ fechaRecibido: { gte: new Date(Date.UTC(a, 0, 1)), lt: new Date(Date.UTC(a + 1, 0, 1)) } });
  }
  const q = f.q?.trim();
  if (q) {
    const o: Prisma.SincaSolicitudEstudioWhereInput[] = [
      { expediente: { contains: q, mode: "insensitive" } },
      { proyecto: { contains: q, mode: "insensitive" } },
      { representanteLegal: { contains: q, mode: "insensitive" } },
      { idRepresentante: { contains: q.replace(/[.\s]/g, "") } },
      { nroOrigen: { contains: q, mode: "insensitive" } },
    ];
    if (/^\d{1,9}$/.test(q)) o.push({ nroSolicitud: Number(q) });
    y.push({ OR: o });
  }
  return { AND: y };
}

export async function listarSolicitudesEstudio(f: FiltrosEstudio, hoy: Date = new Date()) {
  const { porPagina, vista } = parsePorPagina(f.vista);
  const where = whereEstudio(f, hoy);
  const total = await db.sincaSolicitudEstudio.count({ where });
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const page = Math.min(Math.max(1, Number(f.page) || 1), totalPaginas);
  const filas = await db.sincaSolicitudEstudio.findMany({
    where,
    orderBy: [{ ultimoMovimiento: { sort: "desc", nulls: "last" } }, { nroSolicitud: "desc" }],
    skip: (page - 1) * porPagina,
    take: porPagina,
    select: {
      nroSolicitud: true,
      fechaRecibido: true,
      tipoSolicitudCodigo: true,
      tipoSolicitudNombre: true,
      expediente: true,
      proyecto: true,
      municipio: true,
      ultimaEtapa: true,
      fechaUltimaEtapa: true,
      ultimoMovimiento: true,
    },
  });
  return { filas, total, page, totalPaginas, porPagina, vista };
}

export type ResumenTipoEstudio = { codigo: string | null; nombre: string; porRango: Record<RangoActividad, number>; gestion: number; total: number };

/**
 * Conteo cruzado tipo de trámite × rango de actividad, para filtrar en cualquier orden.
 * Respeta los demás filtros (búsqueda, municipio, etapa, año), pero no actividad ni tipo:
 * la tabla muestra todas las combinaciones y las tarjetas de actividad se ajustan al tipo elegido.
 */
export async function resumenSolicitudesEstudio(hoy: Date = new Date(), f: FiltrosEstudio = {}) {
  const base = whereEstudio({ ...f, actividad: "todas", tipo: undefined }, hoy);
  const [porRango, nombres, municipios, etapas, anios, ultimaCarga] = await Promise.all([
    Promise.all(
      ORDEN_RANGOS.map((r) =>
        db.sincaSolicitudEstudio.groupBy({ by: ["tipoSolicitudCodigo"], where: { AND: [base, whereRango(r, hoy)] }, _count: { _all: true } })
      )
    ),
    db.sincaSolicitudEstudio.groupBy({ by: ["tipoSolicitudCodigo", "tipoSolicitudNombre"], _count: { _all: true } }),
    db.sincaSolicitudEstudio.groupBy({ by: ["municipio"], _count: { _all: true }, orderBy: { municipio: "asc" } }),
    db.sincaSolicitudEstudio.groupBy({ by: ["ultimaEtapa"], where: { AND: [base, whereActividad("gestion", hoy)] }, _count: { _all: true } }),
    db.$queryRaw<{ anio: number | null; total: bigint }[]>`
      SELECT EXTRACT(YEAR FROM "fechaRecibido")::int AS anio, COUNT(*) AS total
      FROM "SincaSolicitudEstudio" GROUP BY 1 ORDER BY 1 DESC NULLS LAST`,
    db.sincaSolicitudEstudio.aggregate({ _max: { cargadoEn: true } }),
  ]);

  const vacio = () => Object.fromEntries(ORDEN_RANGOS.map((r) => [r, 0])) as Record<RangoActividad, number>;
  const tipos = new Map<string | null, ResumenTipoEstudio>();
  for (const n of nombres) {
    if (!tipos.has(n.tipoSolicitudCodigo)) {
      tipos.set(n.tipoSolicitudCodigo, {
        codigo: n.tipoSolicitudCodigo,
        nombre: n.tipoSolicitudNombre ?? n.tipoSolicitudCodigo ?? "Sin tipo",
        porRango: vacio(),
        gestion: 0,
        total: 0,
      });
    }
  }
  const tipoElegido = f.tipo ? (f.tipo === "-" ? null : f.tipo) : undefined;
  const totales = vacio();
  ORDEN_RANGOS.forEach((r, i) => {
    for (const g of porRango[i]) {
      const t = tipos.get(g.tipoSolicitudCodigo);
      if (!t) continue;
      t.porRango[r] += g._count._all;
      t.total += g._count._all;
      if (CATEGORIAS_ESTUDIO.gestion.rangos.includes(r)) t.gestion += g._count._all;
      if (tipoElegido === undefined || tipoElegido === g.tipoSolicitudCodigo) totales[r] += g._count._all;
    }
  });
  const lista = [...tipos.values()].filter((t) => t.total > 0 || t.codigo === tipoElegido).sort((a, b) => b.gestion - a.gestion || b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  const totalGestion = CATEGORIAS_ESTUDIO.gestion.rangos.reduce((s, r) => s + totales[r], 0);
  const total = ORDEN_RANGOS.reduce((s, r) => s + totales[r], 0);
  return {
    tipos: lista,
    totales,
    totalGestion,
    totalRezago: total - totalGestion,
    total,
    municipios: municipios.filter((m) => m.municipio).map((m) => ({ nombre: m.municipio!, total: m._count._all })),
    etapasEnGestion: etapas.map((e) => ({ nombre: e.ultimaEtapa, total: e._count._all })).sort((a, b) => b.total - a.total),
    anios: anios.map((a) => ({ anio: a.anio, total: Number(a.total) })),
    cargadoEn: ultimaCarga._max.cargadoEn,
  };
}
