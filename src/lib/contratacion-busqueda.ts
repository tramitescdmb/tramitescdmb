import { db } from "@/lib/db";
import { filtroContratistasVisibles, puedeAccederContratacion, type PermisosUsuario } from "@/lib/permisos";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";
import { clavesPorTextoSinTildes, POR_GRUPO, type GrupoBusqueda } from "@/lib/busqueda-global";

/**
 * Búsqueda de contratos y contratistas de GECON para el asistente de ayuda, solo cuando la persona está
 * dentro de GECON. GECON es aparte: el buscador general del SIC y los demás módulos no llaman esta función.
 */

// Columnas de GECON donde se busca sin tildes ni puntos (lista cerrada: nunca viene del usuario).
// El contratista también se encuentra por la cédula de su usuario y por su representante legal.
const CONTRATISTA = {
  desde: `"Contratista" t LEFT JOIN "Usuario" u ON u."id" = t."usuarioId" LEFT JOIN "RepresentanteLegal" r ON r."contratistaId" = t."id"`,
  clave: `t."id"`,
  campos: [`t."nombreORazonSocial"`, `t."nombres"`, `t."apellidos"`, `t."identificacion"`, `u."cedulaONit"`, `u."nombre"`, `r."identificacion"`, `r."nombres"`, `r."apellidos"`],
} as const;
// Contratos por el documento del supervisor o del proveedor que trae SECOP (contratos aún sin contratista vinculado).
const CONTRATO = {
  desde: `"ExpedienteContractual" t LEFT JOIN "SecopContratoEspejo" s ON s."expedienteId" = t."id"`,
  clave: `t."id"`,
  campos: [`t."supervisorSecopDocumento"`, `t."supervisorSecopNombre"`, `s."datos"::text`],
} as const;

export async function buscarEnGecon(q: string, permisos: PermisosUsuario, grupos: Set<string>): Promise<GrupoBusqueda[]> {
  if (!puedeAccederContratacion(permisos)) return [];
  const qs = encodeURIComponent(q);
  const tareas: Promise<GrupoBusqueda | null>[] = [];

  if (grupos.has("GECON")) {
    tareas.push(
      Promise.all([clavesPorTextoSinTildes(CONTRATISTA, q), clavesPorTextoSinTildes(CONTRATO, q)])
        .then(([ids, idsContrato]) =>
          db.expedienteContractual.findMany({
            where: {
              OR: [
                construirWhereExpedienteContractual({ q }, permisos),
                ...(ids.length || idsContrato.length
                  ? [
                      {
                        AND: [
                          construirWhereExpedienteContractual({}, permisos),
                          { OR: [{ contratistaId: { in: ids as string[] } }, { id: { in: idsContrato as string[] } }] },
                        ],
                      },
                    ]
                  : []),
              ],
            },
            orderBy: { createdAt: "desc" },
            take: POR_GRUPO,
            select: { id: true, numero: true, numeroContrato: true, objeto: true, contratista: { select: { nombreORazonSocial: true } } },
          })
        )
        .then((filas) => ({
          modulo: "GECON",
          titulo: "Contratos (GECON)",
          verTodos: `/contratacion/expedientes?q=${qs}`,
          resultados: filas.map((c) => ({
            href: `/contratacion/expedientes/${c.id}`,
            titulo: c.numeroContrato ? `${c.numero} · Contrato ${c.numeroContrato}` : c.numero,
            detalle: [c.contratista?.nombreORazonSocial, c.objeto].filter(Boolean).join(" · "),
          })),
        }))
    );
  }

  if (grupos.has("CONTRATISTAS")) {
    // Contratistas que la persona puede consultar (todos para quien los gestiona; si no, los de sus expedientes).
    tareas.push(
      clavesPorTextoSinTildes(CONTRATISTA, q).then((ids) =>
        ids.length === 0
          ? null
          : db.contratista
              .findMany({
                where: { AND: [filtroContratistasVisibles(permisos), { id: { in: ids as string[] } }] },
                orderBy: { nombreORazonSocial: "asc" },
                take: POR_GRUPO,
                select: { id: true, nombreORazonSocial: true, identificacion: true },
              })
              .then((filas) => ({
                modulo: "CONTRATISTAS",
                titulo: "Contratistas",
                verTodos: `/contratacion/contratistas?q=${qs}`,
                resultados: filas.map((c) => ({ href: `/contratacion/contratistas/${c.id}`, titulo: c.nombreORazonSocial, detalle: c.identificacion })),
              }))
      )
    );
  }

  const resultados = await Promise.all(tareas.map((t) => t.catch(() => null)));
  return resultados.filter((g): g is GrupoBusqueda => g !== null && g.resultados.length > 0);
}
