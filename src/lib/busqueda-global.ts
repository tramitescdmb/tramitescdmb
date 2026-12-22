import { db } from "@/lib/db";
import {
  puedeAccederCorrespondencia,
  puedeAccederSolicitantes,
  puedeAccederTramite,
  type PermisosUsuario,
} from "@/lib/permisos";
import { construirWhereExpedientes } from "@/lib/expedientes";
import { acotarSiHayPocas, construirWhereCorrespondenciaRapido, ESTADO_TODAS } from "@/lib/correspondencia-data";
import { filtroNivelAccesoComunicacion } from "@/lib/correspondencia-acceso";
import { todosLosSuitNumeros } from "@/lib/tramite-categoria";
import { puedeAccederSeccion, puedeConsultarVital } from "@/lib/permisos";
import { contextoMemorandos, numerosDeMemorandos, whereVerMemorando } from "@/lib/memorandos";
import { construirWhereHistorico } from "@/lib/sinca-data";
import { sincaConfigurado } from "@/lib/sinca";
import { construirWhereVital } from "@/lib/vital-data";
import { construirWhereExpedienteDocumentalRapido } from "@/lib/expedientes-documentales";

/** Minúsculas y sin tildes: «arbol» encuentra «Árboles». */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Cada palabra buscada aparece en cualquier parte del texto (no solo al inicio). */
export function coincideTexto(texto: string, consulta: string): boolean {
  const t = normalizar(texto);
  return normalizar(consulta)
    .split(/\s+/)
    .every((palabra) => t.includes(palabra));
}

/** La consulta tal como se escribió y sin tildes (muchos registros importados vienen sin tildes). */
function variantes(q: string): string[] {
  return [...new Set([q, q.normalize("NFD").replace(/\p{M}/gu, "")])];
}

/** Columnas donde se busca sin importar tildes ni mayúsculas (lista cerrada: nunca viene del usuario). */
const CAMPOS_SIN_TILDES = {
  Solicitante: { desde: `"Solicitante" t`, clave: `t."id"`, campos: [`t."identificacion"`, `t."nombres"`, `t."apellidos"`, `t."razonSocial"`] },
  Expediente: { desde: `"Expediente" t`, clave: `t."id"`, campos: [`t."solicitanteNombre"`, `t."solicitanteIdentificacion"`] },
  SolicitudVital: { desde: `"SolicitudVital" t`, clave: `t."id"`, campos: [`t."solicitanteNombre"`, `t."solicitanteIdentificacion"`] },
  SincaResolucion: {
    desde: `"SincaResolucion" t`,
    clave: `t."nroSolicitud"`,
    campos: [`t."solicitanteNombre"`, `t."solicitanteNit"`, `t."representanteLegal"`, `t."idRepresentante"`, `t."proyecto"`],
  },
} as const;

/**
 * Claves de los registros cuyo texto contiene todas las palabras buscadas sin importar tildes,
 * mayúsculas, puntos ni guiones: «maria gomez» encuentra «María Gómez Rueda» y «1098765432» encuentra
 * «1.098.765.432». Solo amplía la búsqueda: los permisos se siguen aplicando con el filtro de cada módulo.
 * Cada módulo pasa sus propias tablas (GECON usa las suyas en src/lib/contratacion-busqueda.ts).
 */
export async function clavesPorTextoSinTildes(
  { desde, clave, campos }: { readonly desde: string; readonly clave: string; readonly campos: readonly string[] },
  q: string
): Promise<(string | number)[]> {
  const palabras = normalizar(q)
    .split(/\s+/)
    .map((p) => p.replace(/[%_\\.\-]/g, ""))
    .filter((p) => p.length >= 2)
    .slice(0, 6);
  if (palabras.length === 0) return [];
  // translate quita los puntos y guiones (no tienen reemplazo en la segunda lista).
  const texto = `translate(lower(concat_ws(' ', ${campos.join(", ")})), 'áéíóúüñàèìòù.-', 'aeiouunaeiou')`;
  const condiciones = palabras.map((_, i) => `${texto} LIKE $${i + 1}`).join(" AND ");
  const filas = await db.$queryRawUnsafe<{ k: string | number }[]>(
    `SELECT DISTINCT ${clave} AS k FROM ${desde} WHERE ${condiciones} LIMIT 200`,
    ...palabras.map((p) => `%${p}%`)
  );
  return filas.map((f) => f.k);
}

function clavesSinTildes(tabla: keyof typeof CAMPOS_SIN_TILDES, q: string): Promise<(string | number)[]> {
  return clavesPorTextoSinTildes(CAMPOS_SIN_TILDES[tabla], q);
}

export type ResultadoBusqueda = { href: string; titulo: string; detalle?: string };
export type GrupoBusqueda = { modulo: string; titulo: string; verTodos: string; resultados: ResultadoBusqueda[] };

export const POR_GRUPO = 5;

/**
 * soloModulos: limita la búsqueda a esos grupos (el asistente de ayuda busca solo en el módulo donde
 * está la persona). Los permisos de cada módulo se aplican igual.
 */
export async function buscarGlobal(
  consulta: string,
  permisos: PermisosUsuario,
  usuarioId: string,
  soloModulos?: ReadonlySet<string>
): Promise<GrupoBusqueda[]> {
  const q = consulta.trim();
  if (q.length < 2) return [];
  const quiere = (grupo: string) => !soloModulos || soloModulos.has(grupo);
  const qs = encodeURIComponent(q);

  const tareas: Promise<GrupoBusqueda | null>[] = [];

  if (quiere("TRAMITES") && permisos.modulos.has("TRAMITES")) {
    // Tipos de trámite del catálogo (son pocos): por nombre, código o número SUIT, en cualquier parte.
    tareas.push(
      db.tramiteTipo
        .findMany({
          where: { activo: true },
          orderBy: { nombre: "asc" },
          select: { id: true, slug: true, nombre: true, codigo: true, suitNumeros: true, flujos: { select: { suitNumero: true } } },
        })
        .then((tramites) => {
          const encontrados = tramites
            .filter((t) => puedeAccederTramite(permisos, t.id))
            .map((t) => ({ ...t, suits: todosLosSuitNumeros(t) }))
            .filter((t) => coincideTexto(`${t.nombre} ${t.codigo} ${t.suits.join(" ")}`, q));
          return {
            modulo: "TRAMITES",
            titulo: "Trámites del catálogo",
            verTodos: `/tramites?q=${qs}`,
            resultados: encontrados.slice(0, POR_GRUPO).map((t) => ({
              href: `/tramites/${t.slug}`,
              titulo: t.nombre,
              detalle: [t.codigo, ...t.suits.map((n) => `SUIT ${n}`)].join(" · "),
            })),
          };
        })
    );
  }

  if (quiere("TRAMITES") && permisos.modulos.has("TRAMITES")) {
    tareas.push(
      clavesSinTildes("Expediente", q).then((ids) => {
        const alcance = {
          tramiteIdsPermitidos: permisos.esAdmin ? null : Array.from(permisos.tramites.keys()),
          expedienteIdsAsignados: permisos.esAdmin ? undefined : Array.from(permisos.expedientesTramite ?? []),
          rango: null,
        };
        return db.expediente.findMany({
          where: {
            OR: [
              construirWhereExpedientes({ ...alcance, busqueda: q }),
              ...(ids.length ? [{ AND: [construirWhereExpedientes(alcance), { id: { in: ids as string[] } }] }] : []),
            ],
          },
          orderBy: { fechaUltimoMovimiento: "desc" },
          take: POR_GRUPO,
          select: { id: true, numero: true, solicitanteNombre: true, tramiteTipo: { select: { nombre: true } } },
        });
      })
        .then((filas) => ({
          modulo: "TRAMITES",
          titulo: "Expedientes de trámite",
          verTodos: `/expedientes?q=${qs}`,
          resultados: filas.map((e) => ({ href: `/expedientes/${e.id}`, titulo: e.numero, detalle: [e.solicitanteNombre, e.tramiteTipo.nombre].filter(Boolean).join(" · ") })),
        }))
    );
  }

  if (quiere("SOLICITANTES") && puedeAccederSolicitantes(permisos)) {
    tareas.push(
      clavesSinTildes("Solicitante", q).then((ids) => db.solicitante
        .findMany({
          // Cada palabra en cualquiera de los campos: «maría gómez» encuentra nombres «María» y apellidos «Gómez Rueda».
          where: {
            OR: [{ id: { in: ids as string[] } }, { AND: q
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 6)
              .map((palabra) => ({
                OR: variantes(palabra).flatMap((v) => [
                  { identificacion: { contains: v, mode: "insensitive" as const } },
                  { nombres: { contains: v, mode: "insensitive" as const } },
                  { apellidos: { contains: v, mode: "insensitive" as const } },
                  { razonSocial: { contains: v, mode: "insensitive" as const } },
                ]),
              })) }],
          },
          take: POR_GRUPO,
          select: { id: true, identificacion: true, nombres: true, apellidos: true, razonSocial: true },
        }))
        .then((filas) => ({
          modulo: "SOLICITANTES",
          titulo: "Solicitantes",
          verTodos: `/solicitantes?q=${qs}`,
          resultados: filas.map((s) => ({
            href: `/solicitantes/${s.id}`,
            titulo: s.razonSocial || [s.nombres, s.apellidos].filter(Boolean).join(" ") || s.identificacion,
            detalle: s.identificacion,
          })),
        }))
    );
  }

  // GECON es una plataforma aparte: sus contratos y contratistas se buscan dentro de GECON.

  if (quiere("SGDEA") && puedeAccederCorrespondencia(permisos)) {
    tareas.push(
      construirWhereCorrespondenciaRapido({ q, estado: ESTADO_TODAS }, null, filtroNivelAccesoComunicacion(permisos, usuarioId))
        .then(async (where) =>
          db.comunicacion.findMany({
            where: await acotarSiHayPocas(where),
            orderBy: { fechaRadicacion: "desc" },
            take: POR_GRUPO,
            select: { id: true, radicado: true, asunto: true, terceroNombre: true },
          })
        )
        .then((filas) => ({
          modulo: "SGDEA",
          titulo: "Radicados (SGDEA)",
          verTodos: `/correspondencia?q=${qs}`,
          resultados: filas.map((c) => ({ href: `/correspondencia/${c.id}`, titulo: c.radicado, detalle: [c.terceroNombre, c.asunto].filter(Boolean).join(" · ") })),
        }))
    );
    // Expedientes del archivo del SGDEA (sin los de GECON y con la misma restricción por nivel de acceso de su listado).
    tareas.push(
      construirWhereExpedienteDocumentalRapido({ q }, permisos)
        .then((where) =>
          db.expedienteDocumental.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: POR_GRUPO,
            select: { id: true, numero: true, asunto: true, estado: true, dependencia: { select: { nombre: true } } },
          })
        )
        .then((filas) => ({
          modulo: "SGDEA",
          titulo: "Expedientes de archivo (SGDEA)",
          verTodos: `/correspondencia/expedientes?q=${qs}`,
          resultados: filas.map((e) => ({
            href: `/correspondencia/expedientes/${e.id}`,
            titulo: e.numero,
            detalle: [e.asunto, e.dependencia.nombre, e.estado === "CERRADO" ? "Cerrado" : "Abierto"].filter(Boolean).join(" · "),
          })),
        }))
    );
  }

  // Memorandos: solo los que la persona puede abrir (los que firmó, recibió, le pidieron firmar o los de su oficina si la dirige).
  if (quiere("MEMORANDOS")) {
    tareas.push(
      contextoMemorandos(usuarioId, permisos).then(async (ctx) => {
        if (!ctx.acceso) return null;
        const filas = await db.comunicacion.findMany({
          where: {
            AND: [
              whereVerMemorando(ctx),
              {
                OR: [
                  { asunto: { contains: q, mode: "insensitive" } },
                  { radicado: { contains: q, mode: "insensitive" } },
                  { datosMemorando: { path: ["numero"], string_contains: q } },
                ],
              },
            ],
          },
          orderBy: { fechaRadicacion: "desc" },
          take: POR_GRUPO,
          select: { id: true, asunto: true, anio: true, fechaRadicacion: true, dependenciaOrigenId: true, datosMemorando: true },
        });
        const numeros = await numerosDeMemorandos(filas);
        return {
          modulo: "MEMORANDOS",
          titulo: "Memorandos",
          verTodos: "/memorandos",
          resultados: filas.map((m) => ({ href: `/memorandos/${m.id}`, titulo: numeros.get(m.id) ?? "Memorando", detalle: m.asunto })),
        };
      })
    );
  }

  if (quiere("SINCA") && sincaConfigurado() && puedeAccederSeccion(permisos, "SINCA_BASE")) {
    tareas.push(
      clavesSinTildes("SincaResolucion", q).then((nros) => db.sincaResolucion
        .findMany({
          where: {
            OR: [
              construirWhereHistorico({ q }),
              ...(nros.length ? [{ nroSolicitud: { in: nros.map(Number) } }] : []),
              { solicitanteNit: { contains: q.replace(/[^\dA-Za-z]/g, "") || q } },
              ...variantes(q).map((v) => ({ solicitanteNombre: { contains: v, mode: "insensitive" as const } })),
              ...variantes(q).map((v) => ({ representanteLegal: { contains: v, mode: "insensitive" as const } })),
            ],
          },
          orderBy: { nroSolicitud: "desc" },
          take: POR_GRUPO,
          select: { nroSolicitud: true, proyecto: true, solicitanteNombre: true, tipoSolicitudNombre: true, estado: true },
        }))
        .then((filas) => ({
          modulo: "SINCA",
          titulo: "Solicitudes de SINCA 1.0",
          verTodos: `/historico/solicitudes?q=${qs}`,
          resultados: filas.map((r) => ({
            href: `/historico/solicitudes/${r.nroSolicitud}`,
            titulo: `Solicitud ${r.nroSolicitud}`,
            detalle: [r.solicitanteNombre, r.tipoSolicitudNombre ?? r.proyecto].filter(Boolean).join(" · "),
          })),
        }))
    );
  }

  if (quiere("VITAL") && puedeConsultarVital(permisos)) {
    tareas.push(
      clavesSinTildes("SolicitudVital", q).then((ids) => db.solicitudVital
        .findMany({
          where: { OR: [...variantes(q).map((v) => construirWhereVital({ q: v })), ...(ids.length ? [{ id: { in: ids as string[] } }] : [])] },
          orderBy: { fechaRadicacion: "desc" },
          take: POR_GRUPO,
          select: { id: true, idVital: true, solicitanteNombre: true, nombreActividad: true },
        }))
        .then((filas) => ({
          modulo: "VITAL",
          titulo: "Solicitudes de VITAL",
          verTodos: `/vital?q=${qs}`,
          resultados: filas.map((v) => ({ href: `/vital/${v.id}`, titulo: `VITAL ${v.idVital}`, detalle: [v.solicitanteNombre, v.nombreActividad].filter(Boolean).join(" · ") })),
        }))
    );
  }

  const grupos = await Promise.all(tareas);
  return grupos.filter((g): g is GrupoBusqueda => g !== null && g.resultados.length > 0);
}
