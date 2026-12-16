import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ETIQUETA_MODALIDAD } from "@/lib/contratacion-etiquetas";
import type { PermisosUsuario } from "@/lib/permisos";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";
import { conCachePanel } from "@/lib/cache-panel";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function ultimosMeses(cantidad: number) {
  const hoy = new Date();
  const meses: { clave: string; etiqueta: string }[] = [];
  for (let i = cantidad - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    meses.push({ clave: `${d.getFullYear()}-${d.getMonth()}`, etiqueta: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });
  }
  return meses;
}

const claveMes = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

export async function tableroTramites(permisos: PermisosUsuario) {
  const filtro = permisos.esAdmin ? {} : { tramiteTipoId: { in: Array.from(permisos.tramites.keys()) } };
  const meses = ultimosMeses(12);
  const hoy = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1);

  const [porEstado, porTramite, recientes] = await Promise.all([
    db.expediente.groupBy({ by: ["estado"], where: filtro, _count: { _all: true } }),
    db.expediente.groupBy({ by: ["tramiteTipoId"], where: filtro, _count: { _all: true }, orderBy: { _count: { tramiteTipoId: "desc" } }, take: 6 }),
    db.expediente.findMany({
      where: { ...filtro, OR: [{ fechaRadicacion: { gte: desde } }, { fechaCierre: { gte: desde } }] },
      select: { fechaRadicacion: true, fechaCierre: true },
    }),
  ]);

  const radicados = new Map<string, number>();
  const cerrados = new Map<string, number>();
  for (const e of recientes) {
    if (e.fechaRadicacion >= desde) radicados.set(claveMes(e.fechaRadicacion), (radicados.get(claveMes(e.fechaRadicacion)) ?? 0) + 1);
    if (e.fechaCierre && e.fechaCierre >= desde) cerrados.set(claveMes(e.fechaCierre), (cerrados.get(claveMes(e.fechaCierre)) ?? 0) + 1);
  }

  const nombres = await db.tramiteTipo.findMany({
    where: { id: { in: porTramite.map((t) => t.tramiteTipoId) } },
    select: { id: true, nombre: true },
  });
  const nombre = new Map(nombres.map((n) => [n.id, n.nombre]));

  const cuenta = (estados: string[]) => porEstado.filter((e) => estados.includes(e.estado)).reduce((s, e) => s + e._count._all, 0);

  return {
    enCurso: cuenta(["RADICADO", "EN_TRAMITE"]),
    informacion: cuenta(["INFORMACION_ADICIONAL_REQUERIDA", "SUSPENDIDO"]),
    resueltos: cuenta(["APROBADO", "NEGADO"]),
    total: porEstado.reduce((s, e) => s + e._count._all, 0),
    evolucion: meses.map((m) => ({ etiqueta: m.etiqueta, valores: [radicados.get(m.clave) ?? 0, cerrados.get(m.clave) ?? 0] })),
    porEstado: porEstado.map((e) => ({ clave: e.estado as string, valor: e._count._all })).sort((a, b) => b.valor - a.valor),
    porTramite: porTramite.map((t) => ({ label: nombre.get(t.tramiteTipoId) ?? "Trámite", value: t._count._all })),
  };
}

export async function tableroCorrespondencia() {
  return conCachePanel("tablero-sgdea", calcularTableroCorrespondencia);
}

async function calcularTableroCorrespondencia() {
  const meses = ultimosMeses(12);
  const hoy = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1);
  // Los memorandos tienen su propio módulo: el tablero del SGDEA no los cuenta.
  const vigentes = { ...SIN_MEMORANDOS, estado: { not: "ANULADA" as const } };
  const [porEstado, porTipo, porDependencia, recientes] = await Promise.all([
    db.comunicacion.groupBy({ by: ["estado"], where: { ...vigentes, tipo: { in: ["RECIBIDA", "ENVIADA"] } }, _count: { _all: true } }),
    db.comunicacion.groupBy({ by: ["tipo"], where: vigentes, _count: { _all: true } }),
    db.comunicacion.groupBy({
      by: ["dependenciaDestinoId"],
      where: { ...vigentes, dependenciaDestinoId: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { dependenciaDestinoId: "desc" } },
      take: 8,
    }),
    // El conteo por mes lo hace la base (una fila por mes); no se traen los radicados a la aplicación.
    db.$queryRaw<{ anio: number; mes: number; total: bigint }[]>`
      SELECT EXTRACT(YEAR FROM "fechaRadicacion")::int AS anio, EXTRACT(MONTH FROM "fechaRadicacion")::int AS mes, COUNT(*)::bigint AS total
      FROM "Comunicacion"
      WHERE tipo <> 'INTERNA' AND estado <> 'ANULADA' AND "fechaRadicacion" >= ${desde}
      GROUP BY 1, 2
    `,
  ]);
  const dependencias = await db.dependencia.findMany({
    where: { id: { in: porDependencia.map((d) => d.dependenciaDestinoId!) } },
    select: { id: true, nombre: true },
  });
  const nombreDependencia = new Map(dependencias.map((d) => [d.id, d.nombre]));
  const conteo = new Map<string, number>();
  for (const c of recientes) conteo.set(`${c.anio}-${c.mes - 1}`, Number(c.total));
  const ETIQUETA_TIPO: Record<string, string> = { RECIBIDA: "Recibidas", ENVIADA: "Enviadas", INTERNA: "Memorandos" };
  return {
    porEstado: porEstado.map((e) => ({ clave: e.estado as string, valor: e._count._all })).sort((a, b) => b.valor - a.valor),
    porTipo: porTipo.map((t) => ({ label: ETIQUETA_TIPO[t.tipo] ?? t.tipo, value: t._count._all })).sort((a, b) => b.value - a.value),
    porDependencia: porDependencia.map((d) => ({ id: d.dependenciaDestinoId!, label: nombreDependencia.get(d.dependenciaDestinoId!) ?? "—", value: d._count._all })),
    mensual: meses.map((m) => ({ label: m.etiqueta, value: conteo.get(m.clave) ?? 0 })),
  };
}

export async function tableroGecon(where: Prisma.ExpedienteContractualWhereInput) {
  const meses = ultimosMeses(12);
  const hoy = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1);
  const [porEtapa, porModalidad, porDependencia, recientes] = await Promise.all([
    db.expedienteContractual.groupBy({ by: ["etapaActual"], where, _count: { _all: true } }),
    db.expedienteContractual.groupBy({ by: ["modalidadSeleccion"], where, _count: { _all: true } }),
    db.expedienteContractual.groupBy({
      by: ["dependenciaSolicitanteId"],
      where,
      _count: { _all: true },
      orderBy: { _count: { dependenciaSolicitanteId: "desc" } },
      take: 8,
    }),
    db.expedienteContractual.findMany({ where: { AND: [where, { createdAt: { gte: desde } }] }, select: { createdAt: true } }),
  ]);
  const dependencias = await db.dependencia.findMany({
    where: { id: { in: porDependencia.map((d) => d.dependenciaSolicitanteId) } },
    select: { id: true, nombre: true },
  });
  const nombreDependencia = new Map(dependencias.map((d) => [d.id, d.nombre]));
  const conteo = new Map<string, number>();
  for (const c of recientes) conteo.set(claveMes(c.createdAt), (conteo.get(claveMes(c.createdAt)) ?? 0) + 1);
  return {
    porEtapa: porEtapa.map((e) => ({ clave: e.etapaActual as string, valor: e._count._all })),
    porModalidad: porModalidad
      .map((m) => ({ label: ETIQUETA_MODALIDAD[m.modalidadSeleccion] ?? m.modalidadSeleccion, value: m._count._all }))
      .sort((a, b) => b.value - a.value),
    porDependencia: porDependencia.map((d) => ({ label: nombreDependencia.get(d.dependenciaSolicitanteId) ?? "—", value: d._count._all })),
    mensual: meses.map((m) => ({ label: m.etiqueta, value: conteo.get(m.clave) ?? 0 })),
  };
}
