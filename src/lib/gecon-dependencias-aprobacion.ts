import { db } from "@/lib/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { REGLA_MANUAL_APROBACION } from "@/lib/gecon-alcance";

// GECON: qué jefe aprueba los contratos de cada oficina o subdirección (y de la Dirección General).
// Sin fila, cada dependencia aprueba los suyos. Los grupos van con su oficina o subdirección.

export type FilaAprobacion = {
  id: string;
  codigo: string;
  nombre: string;
  /** Dependencia que aprueba hoy (null = la misma). */
  apruebaId: string | null;
  /** Lo que propone el Manual cuando todavía no se ha guardado nada (null = la misma). */
  propuestaManual: string | null;
};

const NIVEL_MAXIMO = 1;

export async function listarAprobacionesContrato(): Promise<{ filas: FilaAprobacion[]; sinConfigurar: boolean }> {
  const [dependencias, guardadas] = await Promise.all([
    db.dependencia.findMany({
      where: { activo: true, nivel: { lte: NIVEL_MAXIMO } },
      orderBy: [{ nivel: "asc" }, { orden: "asc" }, { nombre: "asc" }],
      select: { id: true, codigo: true, nombre: true },
    }),
    db.dependenciaAprobacionContrato.findMany({ select: { dependenciaId: true, apruebaId: true } }),
  ]);
  const porCodigo = new Map(dependencias.map((d) => [d.codigo, d.id]));
  const saf = porCodigo.get(REGLA_MANUAL_APROBACION.aprueba) ?? null;
  const delManual = new Set<string>(REGLA_MANUAL_APROBACION.dependencias);
  const guardada = new Map(guardadas.map((g) => [g.dependenciaId, g.apruebaId]));
  return {
    sinConfigurar: guardadas.length === 0,
    filas: dependencias.map((d) => ({
      ...d,
      apruebaId: guardada.get(d.id) ?? null,
      propuestaManual: saf && delManual.has(d.codigo) && d.id !== saf ? saf : null,
    })),
  };
}

/**
 * Guarda qué dependencia aprueba los contratos de cada una. `null` o la misma dependencia = aprueba los suyos.
 * Solo oficinas, subdirecciones y la Dirección General (los grupos van con la suya).
 */
export async function guardarAprobacionesContrato(cambios: Record<string, string | null>, usuarioId: string): Promise<number> {
  const ids = Object.keys(cambios);
  const validas = await db.dependencia.findMany({
    where: { activo: true, nivel: { lte: NIVEL_MAXIMO } },
    select: { id: true, nombre: true },
  });
  const nombre = new Map(validas.map((d) => [d.id, d.nombre]));
  for (const id of ids) {
    const aprueba = cambios[id];
    if (!nombre.has(id)) throw new Error("Solo se configuran oficinas, subdirecciones y la Dirección General.");
    if (aprueba && !nombre.has(aprueba)) throw new Error("La dependencia que aprueba debe ser una oficina, subdirección o la Dirección General.");
  }
  const actuales = new Map(
    (await db.dependenciaAprobacionContrato.findMany({ where: { dependenciaId: { in: ids } }, select: { dependenciaId: true, apruebaId: true } })).map((a) => [
      a.dependenciaId,
      a.apruebaId,
    ])
  );
  const detalle: string[] = [];
  const operaciones = [];
  for (const id of ids) {
    const nueva = cambios[id] && cambios[id] !== id ? cambios[id]! : null;
    const antes = actuales.get(id) ?? null;
    if (nueva === antes) continue;
    detalle.push(`${nombre.get(id)}: ${antes ? nombre.get(antes) : "la misma"} → ${nueva ? nombre.get(nueva) : "la misma"}`);
    operaciones.push(
      nueva
        ? db.dependenciaAprobacionContrato.upsert({
            where: { dependenciaId: id },
            create: { dependenciaId: id, apruebaId: nueva, actualizadoPorId: usuarioId },
            update: { apruebaId: nueva, actualizadoPorId: usuarioId },
          })
        : db.dependenciaAprobacionContrato.deleteMany({ where: { dependenciaId: id } })
    );
  }
  if (operaciones.length === 0) return 0;
  await db.$transaction(operaciones);
  await registrarAuditoria({
    tipo: "CONFIGURACION_ACTUALIZADA",
    descripcion: `GECON — dependencias que aprueban contratos: ${detalle.join("; ")}.`,
    usuarioId,
  });
  return operaciones.length;
}
