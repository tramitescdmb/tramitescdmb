import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ESTADOS_ACTIVOS } from "@/lib/correspondencia-panel";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { puedeGestionarArchivo, tienePermiso, type PermisosUsuario } from "@/lib/permisos";
import type { DenominacionEmpleoClave } from "@/lib/denominacion-empleo";
import { FIRMA_QUE_RETIENE, WHERE_MEMORANDO_ENTREGADO } from "@/lib/memorandos-envio";
import { formatearNumeroMemorando, leerDatosMemorando, siglaDependencia, type GrupoMasivoMemorando } from "@/lib/memorandos-formato";
import { esContratistaPersona, hoyParaVigencia, WHERE_ES_CONTRATISTA, WHERE_NO_ES_CONTRATISTA, whereUsuarioConContratoVigente } from "@/lib/contrato-vigente";

export const PLAZOS_RESPUESTA_MEMORANDO = [3, 5, 10, 15] as const;

export type VistaMemorandos = "por-firmar" | "mis-firmas" | "por-responder" | "sin-leer" | "recibidos" | "esperando" | "enviados";

export const VISTAS_MEMORANDOS: { id: VistaMemorandos; label: string }[] = [
  { id: "por-firmar", label: "Por firmar" },
  { id: "mis-firmas", label: "Mis firmas" },
  { id: "por-responder", label: "Por responder" },
  { id: "sin-leer", label: "Sin leer" },
  { id: "recibidos", label: "Recibidos" },
  { id: "esperando", label: "Esperando respuesta" },
  { id: "enviados", label: "Enviados" },
];

/**
 * Cargos que envían (firman) y reciben memorandos: Director(a) General, Secretario(a) General,
 * Subdirector(a), Jefe(a) de Oficina, Revisor(a) Fiscal y Coordinador(a) de Grupo, siempre que no sea
 * contratista. El administrador del sistema también puede enviarlos (pruebas).
 * Se toma de la denominación del empleo registrada en la ficha del usuario (la misma que sale en la firma).
 */
export const DENOMINACIONES_QUE_ENVIAN_MEMORANDOS: ReadonlySet<string> = new Set<DenominacionEmpleoClave>([
  "DIRECTOR_GENERAL",
  "SECRETARIO_GENERAL",
  "SUBDIRECTOR",
  "JEFE_OFICINA",
  "REVISOR_FISCAL",
  "COORDINADOR_GRUPO",
]);

type PersonaMemorandos = { id?: string; denominacionEmpleo: string | null | undefined; rolesContratacion?: readonly string[] | null };

/**
 * Cargo de los que envían y reciben memorandos, y no es contratista. El cargo de planta de la ficha
 * manda sobre un rol Contratista de GECON que haya quedado de antes (esContratistaPersona).
 */
export function tieneCargoDeMemorandos(u: PersonaMemorandos): boolean {
  if (esContratistaPersona(u)) return false;
  return DENOMINACIONES_QUE_ENVIAN_MEMORANDOS.has(u.denominacionEmpleo ?? "");
}

/** Permisos del rol «Memorandos» (perfiles): se suman a los que da el cargo de la ficha. */
export const PERMISO_ENVIAR_MEMORANDOS = { funcionalidad: "memorandos.enviar", accion: "CREAR" } as const;
export const PERMISO_RECIBIR_MEMORANDOS = { funcionalidad: "memorandos.destinatario", accion: "LEER" } as const;
/** Rol «Memorandos — solo borradores»: proyecta borradores y nunca envía, aunque su cargo u otro rol lo permitan. */
export const PERMISO_SOLO_BORRADORES = { funcionalidad: "memorandos.borradores", accion: "CREAR" } as const;

export function soloBorradoresMemorando(permisos: PermisosUsuario): boolean {
  return !permisos.esAdmin && tienePermiso(permisos, PERMISO_SOLO_BORRADORES.funcionalidad, PERMISO_SOLO_BORRADORES.accion);
}

/**
 * Personas a las que un perfil (o una excepción) da el permiso indicado del rol «Memorandos», sin las
 * que lo tienen quitado por excepción. Sirve para listar destinatarios sin calcular los permisos de
 * cada usuario.
 */
export async function idsConPermisoMemorandos(permiso: { funcionalidad: string; accion: string }): Promise<Set<string>> {
  const filas = await db.usuario.findMany({
    where: {
      activo: true,
      OR: [
        { perfiles: { some: { perfil: { activo: true, permisos: { some: { funcionalidad: permiso.funcionalidad, acciones: { has: permiso.accion } } } } } } },
        { excepcionesPermiso: { some: { tipo: "CONCEDER", funcionalidad: permiso.funcionalidad, acciones: { has: permiso.accion } } } },
      ],
      NOT: { excepcionesPermiso: { some: { tipo: "QUITAR", funcionalidad: permiso.funcionalidad, acciones: { has: permiso.accion } } } },
    },
    select: { id: true },
  });
  return new Set(filas.map((f) => f.id));
}

/**
 * Destinatario (PARA) de un memorando: quien tiene uno de los mismos cargos que envían, o a quien su
 * rol le da «Recibir como destinatario» (idsPorPerfil, de idsConPermisoMemorandos). Nunca un
 * contratista: a ellos les llega por asignación de su jefe o en los masivos.
 */
export function puedeRecibirMemorando(u: PersonaMemorandos, idsPorPerfil?: ReadonlySet<string> | null): boolean {
  if (tieneCargoDeMemorandos(u)) return true;
  return Boolean(u.id && idsPorPerfil?.has(u.id)) && !esContratistaPersona(u);
}

export const TEXTO_QUIEN_RECIBE =
  "El destinatario debe ser Director(a) General, Secretario(a) General, Subdirector(a), Jefe(a) de Oficina, Revisor(a) Fiscal o Coordinador(a) de Grupo según el cargo de su ficha, o tener en su rol el permiso «Memorandos: recibir como destinatario»; no puede ser contratista.";

export const TEXTO_QUIEN_ENVIA = "Los memorandos los envían la Dirección General, la Secretaría General, las subdirecciones, las jefaturas de oficina, la Revisoría Fiscal y las coordinaciones de grupo (según el cargo de la ficha del usuario), y quienes tengan en su rol el permiso «Memorandos: enviar». Hace falta tener oficina asignada. Los contratistas no envían memorandos: proyectan la respuesta cuando se les delega.";

/**
 * Entra al módulo: administradores siempre; los demás, si el módulo está visible y tienen dependencia
 * asignada o son contratistas (para leer los memorandos masivos dirigidos a los contratistas).
 */
export function accedeMemorandos(permisos: PermisosUsuario, moduloVisible: boolean): boolean {
  if (permisos.esAdmin) return true;
  return moduloVisible && (Boolean(permisos.dependenciaId) || Boolean(permisos.rolesContratacion?.has("CONTRATISTA")));
}

/**
 * A quién llega un memorando masivo. Planta: cuentas activas y habilitadas con dependencia asignada que
 * no son contratistas. Contratistas: cuentas activas y habilitadas de contratistas con contrato vigente
 * en GECON (quien aún no tiene contrato, p. ej. en la etapa precontractual, no recibe). Todos: las dos
 * cosas. Quien firma no se incluye.
 */
export function whereGrupoMasivo(grupo: GrupoMasivoMemorando, excluirId?: string | null, hoy: Date = hoyParaVigencia()): Prisma.UsuarioWhereInput {
  const planta: Prisma.UsuarioWhereInput = { AND: [{ dependenciaId: { not: null } }, WHERE_NO_ES_CONTRATISTA] };
  const contratistas: Prisma.UsuarioWhereInput = { AND: [WHERE_ES_CONTRATISTA, whereUsuarioConContratoVigente(hoy)] };
  const base: Prisma.UsuarioWhereInput = { activo: true, estadoCuenta: "HABILITADA", ...(excluirId ? { id: { not: excluirId } } : {}) };
  const grupoWhere = grupo === "PLANTA" ? planta : grupo === "CONTRATISTAS" ? contratistas : { OR: [planta, contratistas] };
  return { AND: [base, grupoWhere] };
}

export async function destinatariosMasivos(grupo: GrupoMasivoMemorando, excluirId?: string | null) {
  return db.usuario.findMany({ where: whereGrupoMasivo(grupo, excluirId), select: { id: true, dependenciaId: true }, orderBy: { nombre: "asc" } });
}

export async function contarDestinatariosMasivos(excluirId?: string | null): Promise<Record<GrupoMasivoMemorando, number>> {
  const [PLANTA, CONTRATISTAS, TODOS] = await Promise.all(
    (["PLANTA", "CONTRATISTAS", "TODOS"] as const).map((g) => db.usuario.count({ where: whereGrupoMasivo(g, excluirId) }))
  );
  return { PLANTA, CONTRATISTAS, TODOS };
}

export function puedeEnviarMemorando(permisos: PermisosUsuario, persona: PersonaMemorandos | null | undefined, moduloVisible: boolean): boolean {
  if (permisos.esAdmin) return true;
  if (!accedeMemorandos(permisos, moduloVisible) || !permisos.dependenciaId || !persona) return false;
  if (soloBorradoresMemorando(permisos)) return false;
  if (tieneCargoDeMemorandos(persona)) return true;
  return !esContratistaPersona(persona) && tienePermiso(permisos, PERMISO_ENVIAR_MEMORANDOS.funcionalidad, PERMISO_ENVIAR_MEMORANDOS.accion);
}

/** origenLibre: el administrador elige desde qué oficina firma (para pruebas); los demás, siempre desde la suya. */
export type ContextoMemorandos = { id: string; dependenciaId: string | null; firmante: boolean; acceso: boolean; archivo: boolean; origenLibre?: boolean };

/**
 * Oficina desde la que se firma el memorando (DE): siempre la del funcionario con cargo autorizado.
 * Solo el administrador elige otra (pruebas). Si alguien pide una oficina ajena, se rechaza.
 */
export function oficinaOrigenMemorando(ctx: Pick<ContextoMemorandos, "dependenciaId" | "origenLibre">, pedida: string | null | undefined): { id: string } | { error: string } {
  const solicitada = pedida ? String(pedida) : "";
  if (ctx.origenLibre) {
    const id = solicitada || ctx.dependenciaId;
    return id ? { id } : { error: "Indique la oficina desde la que firma el memorando." };
  }
  if (!ctx.dependenciaId) return { error: "Su usuario no tiene oficina asignada: no puede enviar memorandos." };
  if (solicitada && solicitada !== ctx.dependenciaId) return { error: "Solo puede enviar memorandos desde la oficina a la que pertenece." };
  return { id: ctx.dependenciaId };
}

export async function contextoMemorandos(usuarioId: string, permisos: PermisosUsuario): Promise<ContextoMemorandos> {
  const [u, config] = await Promise.all([
    db.usuario.findUnique({ where: { id: usuarioId }, select: { denominacionEmpleo: true, rolesContratacion: true, dependenciaId: true } }),
    getConfiguracionSitio(),
  ]);
  const visible = config.memorandosVisibleFuncionarios !== false;
  return {
    id: usuarioId,
    dependenciaId: u?.dependenciaId ?? null,
    firmante: puedeEnviarMemorando(permisos, u, visible),
    acceso: accedeMemorandos(permisos, visible),
    archivo: permisos.esAdmin || puedeGestionarArchivo(permisos),
    origenLibre: permisos.esAdmin,
  };
}

function directivoDeDestino(ctx: ContextoMemorandos): Prisma.ComunicacionWhereInput[] {
  return ctx.firmante && ctx.dependenciaId ? [{ dependenciaDestinoId: ctx.dependenciaId }] : [];
}

/** Recibidos: solo los ya entregados. Un memorando que espera firmas de proyectó / revisó aún no le llega a nadie. */
function recibidosPor(ctx: ContextoMemorandos): Prisma.ComunicacionWhereInput {
  return {
    tipo: "INTERNA",
    estado: { not: "ANULADA" },
    AND: [WHERE_MEMORANDO_ENTREGADO],
    OR: [{ distribuciones: { some: { usuarioId: ctx.id, activa: true } } }, ...directivoDeDestino(ctx)],
  };
}

const NADA: Prisma.ComunicacionWhereInput = { id: "" };

/** Firma pendiente de quien proyectó o revisó el memorando (se la pide quien lo envía). */
function porFirmarDe(usuarioId: string): Prisma.SolicitudFirmaWhereInput {
  return { usuarioAsignadoId: usuarioId, estado: "PENDIENTE", rol: "FIRMA" };
}

export function whereMemorandos(ctx: ContextoMemorandos, vista: VistaMemorandos): Prisma.ComunicacionWhereInput {
  if (!ctx.acceso) return NADA;
  // Por responder: todo memorando dirigido a una dependencia (con o sin plazo) mientras no se responda. Los
  // masivos (planta, contratistas, todos) no tienen dependencia de destino: son informativos.
  const pendiente: Prisma.ComunicacionWhereInput = { dependenciaDestinoId: { not: null }, estado: { in: ESTADOS_ACTIVOS }, AND: [WHERE_MEMORANDO_ENTREGADO, { respuestas: { none: { estado: { not: "ANULADA" } } } }] };
  switch (vista) {
    case "por-firmar":
      return { tipo: "INTERNA", estado: { not: "ANULADA" }, solicitudesFirma: { some: porFirmarDe(ctx.id) } };
    case "mis-firmas":
      // Memorandos que la persona ya firmó (como quien envía, proyectó o revisó).
      return { tipo: "INTERNA", firmas: { some: { usuarioId: ctx.id } } };
    case "por-responder":
      return {
        AND: [
          recibidosPor(ctx),
          pendiente,
          ctx.firmante ? {} : { respuestaTexto: null },
        ],
      };
    case "sin-leer":
      return { tipo: "INTERNA", estado: { not: "ANULADA" }, AND: [WHERE_MEMORANDO_ENTREGADO], distribuciones: { some: { usuarioId: ctx.id, activa: true, fechaAcuse: null } } };
    case "recibidos":
      return recibidosPor(ctx);
    case "esperando":
      return { tipo: "INTERNA", radicadoPorId: ctx.id, ...pendiente };
    case "enviados":
      return { tipo: "INTERNA", radicadoPorId: ctx.id };
  }
}

/**
 * Quién ve un memorando: quien lo firmó, a quien se le asignó (aunque ya no esté vigente), quien
 * proyectó su respuesta, a quien se le pidió firmarlo (proyectó / revisó), quien dirige la oficina de origen o de destino, y gestión documental o el
 * administrador.
 */
export function whereVerMemorando(ctx: ContextoMemorandos): Prisma.ComunicacionWhereInput {
  if (!ctx.acceso) return NADA;
  if (ctx.archivo) return { tipo: "INTERNA" };
  const directivo = ctx.firmante && Boolean(ctx.dependenciaId);
  return {
    tipo: "INTERNA",
    OR: [
      { radicadoPorId: ctx.id },
      { respuestaPorId: ctx.id },
      { solicitudesFirma: { some: { usuarioAsignadoId: ctx.id } } },
      ...(directivo ? [{ dependenciaOrigenId: ctx.dependenciaId }] : []),
      // Destinatarios: solo cuando ya se entregó (con todas las firmas de proyectó / revisó).
      {
        AND: [
          WHERE_MEMORANDO_ENTREGADO,
          { OR: [{ distribuciones: { some: { usuarioId: ctx.id } } }, ...(directivo ? [{ dependenciaDestinoId: ctx.dependenciaId }] : [])] },
        ],
      },
    ],
  };
}

export async function puedeVerMemorando(ctx: ContextoMemorandos, comunicacionId: string): Promise<boolean> {
  return (await db.comunicacion.count({ where: { id: comunicacionId, AND: [whereVerMemorando(ctx)] } })) > 0;
}

export async function contarMemorandos(ctx: ContextoMemorandos) {
  if (!ctx.acceso) return { porFirmar: 0, porResponder: 0, vencidos: 0, sinLeer: 0, esperando: 0 };
  const ahora = new Date();
  const [porFirmar, porResponder, vencidos, sinLeer, esperando] = await Promise.all([
    db.comunicacion.count({ where: whereMemorandos(ctx, "por-firmar") }),
    db.comunicacion.count({ where: whereMemorandos(ctx, "por-responder") }),
    db.comunicacion.count({ where: { AND: [whereMemorandos(ctx, "por-responder"), { fechaVencimiento: { lt: ahora } }] } }),
    db.comunicacion.count({ where: whereMemorandos(ctx, "sin-leer") }),
    db.comunicacion.count({ where: whereMemorandos(ctx, "esperando") }),
  ]);
  return { porFirmar, porResponder, vencidos, sinLeer, esperando };
}

export async function listarMemorandos(ctx: ContextoMemorandos, vista: VistaMemorandos) {
  return db.comunicacion.findMany({
    where: whereMemorandos(ctx, vista),
    orderBy: vista === "por-responder" || vista === "esperando" ? [{ fechaVencimiento: "asc" }] : [{ fechaRadicacion: "desc" }],
    take: 200,
    select: {
      id: true,
      radicado: true,
      asunto: true,
      estado: true,
      fechaRadicacion: true,
      fechaVencimiento: true,
      respuestaTexto: true,
      datosMemorando: true,
      anio: true,
      dependenciaOrigenId: true,
      respuestaPor: { select: { nombre: true } },
      dependenciaOrigen: { select: { nombre: true } },
      dependenciaDestino: { select: { nombre: true } },
      radicadoPor: { select: { nombre: true } },
      respondeA: { select: { id: true, radicado: true } },
      respuestas: { select: { id: true, radicado: true }, orderBy: { fechaRadicacion: "desc" }, take: 1 },
      // En los enviados se muestran algunos nombres (un masivo puede tener cientos); en los recibidos, solo la entrega propia.
      distribuciones:
        vista === "enviados" || vista === "esperando"
          ? { where: { activa: true }, take: 3, orderBy: { fechaAsignacion: "asc" }, select: { usuarioId: true, fechaAcuse: true, usuario: { select: { nombre: true } } } }
          : { where: { activa: true, usuarioId: ctx.id }, select: { usuarioId: true, fechaAcuse: true, usuario: { select: { nombre: true } } } },
      // Firmas de proyectó / revisó por resolver: si hay alguna, el memorando sigue retenido (no entregado).
      solicitudesFirma: { where: FIRMA_QUE_RETIENE, select: { estado: true } },
      _count: { select: { distribuciones: { where: { activa: true } } } },
    },
  });
}

export async function marcarMemorandoLeido(comunicacionId: string, usuarioId: string) {
  await db.distribucion.updateMany({ where: { comunicacionId, usuarioId, activa: true, fechaAcuse: null }, data: { fechaAcuse: new Date() } });
}

export async function memorandoPendienteDe(comunicacionId: string, ctx: ContextoMemorandos) {
  return db.comunicacion.findFirst({
    where: { id: comunicacionId, AND: [whereMemorandos(ctx, "por-responder")] },
    select: {
      id: true,
      radicado: true,
      asunto: true,
      dependenciaOrigenId: true,
      dependenciaDestinoId: true,
      radicadoPorId: true,
      respuestaTexto: true,
      respuestaPorId: true,
      respuestaPor: { select: { nombre: true } },
    },
  });
}

/**
 * Número del memorando («ADEI – 054 /2026»). Los firmados en el módulo nuevo lo traen guardado. A los
 * firmados antes en el SGDEA se les calcula por orden de radicación dentro de su oficina y año, sin
 * modificar el registro: así su firma (hash de radicado, asunto y contenido) queda intacta.
 */
export async function numeroDeMemorando(c: {
  id: string;
  anio: number;
  fechaRadicacion: Date;
  dependenciaOrigenId: string | null;
  datosMemorando: unknown;
}): Promise<string | null> {
  const guardado = leerDatosMemorando(c.datosMemorando);
  if (guardado) return guardado.numero;
  if (!c.dependenciaOrigenId) return null;
  const [dep, previos] = await Promise.all([
    db.dependencia.findUnique({ where: { id: c.dependenciaOrigenId }, select: { nombre: true, codigo: true, sigla: true } }),
    db.comunicacion.count({
      where: {
        tipo: "INTERNA",
        anio: c.anio,
        dependenciaOrigenId: c.dependenciaOrigenId,
        OR: [{ fechaRadicacion: { lt: c.fechaRadicacion } }, { fechaRadicacion: c.fechaRadicacion, id: { lte: c.id } }],
      },
    }),
  ]);
  return formatearNumeroMemorando(siglaDependencia(dep?.nombre, dep?.codigo, dep?.sigla), previos, c.anio);
}

type FilaNumero = { id: string; anio: number; fechaRadicacion: Date; dependenciaOrigenId: string | null; datosMemorando: unknown };

/** Igual que numeroDeMemorando, para una lista: una consulta por oficina y año en vez de una por fila. */
export async function numerosDeMemorandos(filas: FilaNumero[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const grupos = new Map<string, { dependenciaId: string; anio: number }>();
  for (const f of filas) {
    const guardado = leerDatosMemorando(f.datosMemorando);
    if (guardado) out.set(f.id, guardado.numero);
    else if (f.dependenciaOrigenId) grupos.set(`${f.dependenciaOrigenId}|${f.anio}`, { dependenciaId: f.dependenciaOrigenId, anio: f.anio });
  }
  await Promise.all(
    [...grupos.values()].map(async ({ dependenciaId, anio }) => {
      const [dep, todos] = await Promise.all([
        db.dependencia.findUnique({ where: { id: dependenciaId }, select: { nombre: true, codigo: true, sigla: true } }),
        db.comunicacion.findMany({
          where: { tipo: "INTERNA", anio, dependenciaOrigenId: dependenciaId },
          orderBy: [{ fechaRadicacion: "asc" }, { id: "asc" }],
          select: { id: true },
        }),
      ]);
      const sigla = siglaDependencia(dep?.nombre, dep?.codigo, dep?.sigla);
      todos.forEach((t, i) => {
        if (!out.has(t.id)) out.set(t.id, formatearNumeroMemorando(sigla, i + 1, anio));
      });
    })
  );
  return out;
}
