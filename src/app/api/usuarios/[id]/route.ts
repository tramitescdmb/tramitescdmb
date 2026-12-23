import { NextRequest, NextResponse } from "next/server";
import type { NivelAccesoTramite, SeccionSoloLectura, RolCorrespondencia, RolContratacion, EstadoCuenta, ModuloAplicativo } from "@/generated/prisma/client";
import { IDS_MODULOS_USUARIO } from "@/lib/modulos-usuario";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { hashPassword } from "@/lib/password";
import { validarPoliticaPassword, passwordEnHistorial, registrarHistorialPassword } from "@/lib/password-policy";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { registrarAuditoria } from "@/lib/auditoria";
import { esClaveDenominacion, esSexo, admiteEncargo } from "@/lib/denominacion-empleo";
import { leerDatosPersona, TIPOS_IDENTIFICACION_USUARIO } from "@/lib/datos-persona";
import { normalizarActoAdministrativo } from "@/lib/acto-administrativo";
import { dataUsuarioDesdePersona, errorPersonaUsuario } from "@/lib/usuarios-persona";
import { auditarCargoDesdeFicha, errorCargoUnico, errorCargoUnicoEnFicha } from "@/lib/cargos-asignacion";
import { esCargoUnico } from "@/lib/cargos-unicos";
import { quitarRolContratistaSiEsDePlanta, sincronizarRolFirmas } from "@/lib/perfiles-usuario";

const NIVELES_VALIDOS: NivelAccesoTramite[] = ["VER", "EDITAR"];
const SECCIONES_VALIDAS: SeccionSoloLectura[] = ["VITAL_BASE", "VITAL_DASHBOARD", "SINCA_BASE", "SINCA_DASHBOARD", "SINCA_MINERIA"];
const ROLES_CORRESPONDENCIA_VALIDOS: RolCorrespondencia[] = [
  "OPERADOR_VENTANILLA",
  "FUNCIONARIO_DEPENDENCIA",
  "JEFE_DEPENDENCIA",
  "ADMIN_ARCHIVO",
];
const ROLES_CONTRATACION_VALIDOS: RolContratacion[] = [
  "ADMINISTRADOR_CONTRATACION",
  "JEFE_CONTRATACION",
  "FUNCIONARIO_CONTRATACION",
  "JEFE_DEPENDENCIA",
  "SUPERVISOR_INTERVENTOR",
  "CONTRATISTA",
  "UNIDAD_GESTORA",
  "SERVIDOR_DESIGNADO",
  "TALENTO_HUMANO",
  "BANCO_PROYECTOS",
  "PRESUPUESTO",
  "CONSULTA",
  "TESORERIA",
  "OFERENTE",
];
const ESTADOS_CUENTA_VALIDOS: EstadoCuenta[] = ["HABILITADA", "DESHABILITADA", "BLOQUEADA", "SUSPENDIDA"];

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session || session.rol !== "ADMIN") {
    return NextResponse.json({ error: "Solo un administrador puede hacer esto." }, { status: 403 });
  }

  const usuario = await db.usuario.findUnique({ where: { id } });
  if (!usuario) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });

  const rol = body.rol === "ADMIN" || body.rol === "FUNCIONARIO" ? body.rol : usuario.rol;
  const persona = body.persona ? leerDatosPersona(body.persona, TIPOS_IDENTIFICACION_USUARIO) : null;
  if (persona) {
    const errorPersona = errorPersonaUsuario(persona);
    if (errorPersona) return NextResponse.json({ error: errorPersona }, { status: 400 });
  }
  const denominacionEmpleo: string | null | undefined = "denominacionEmpleo" in body
    ? (esClaveDenominacion(body.denominacionEmpleo) ? body.denominacionEmpleo : null)
    : undefined;
  const denominacionComplemento: string | null | undefined = "denominacionComplemento" in body
    ? (typeof body.denominacionComplemento === "string" && body.denominacionComplemento.trim()
        ? body.denominacionComplemento.trim().slice(0, 120)
        : null)
    : undefined;
  const denominacionEncargo: boolean | undefined = "denominacionEncargo" in body ? Boolean(body.denominacionEncargo) : undefined;
  const acto = "actoAdministrativoCargo" in body ? normalizarActoAdministrativo(body.actoAdministrativoCargo) : null;
  if (acto?.error) return NextResponse.json({ error: acto.error }, { status: 400 });
  const actoAdministrativoCargo: string | null | undefined = acto ? acto.valor : undefined;
  const sexo: string | null | undefined = "sexo" in body
    ? (esSexo(body.sexo) ? body.sexo : null)
    : undefined;
  const accesoFirma: boolean | undefined = "accesoFirma" in body ? Boolean(body.accesoFirma) : undefined;
  const cargoIds: string[] | undefined = Array.isArray(body.cargoIds)
    ? body.cargoIds.filter((v: unknown): v is string => typeof v === "string")
    : undefined;
  const cargoEncargoIds = new Set<string>(
    Array.isArray(body.cargoEncargoIds) ? body.cargoEncargoIds.filter((v: unknown): v is string => typeof v === "string") : []
  );
  const accesoTramites: { tramiteTipoId: string; nivel: NivelAccesoTramite }[] | undefined = Array.isArray(body.accesoTramites)
    ? body.accesoTramites.filter(
        (a: unknown): a is { tramiteTipoId: string; nivel: NivelAccesoTramite } =>
          typeof a === "object" &&
          a !== null &&
          typeof (a as { tramiteTipoId?: unknown }).tramiteTipoId === "string" &&
          NIVELES_VALIDOS.includes((a as { nivel?: unknown }).nivel as NivelAccesoTramite)
      )
    : undefined;
  const secciones: SeccionSoloLectura[] | undefined = Array.isArray(body.secciones)
    ? body.secciones.filter((s: unknown): s is SeccionSoloLectura => SECCIONES_VALIDAS.includes(s as SeccionSoloLectura))
    : undefined;
  const password = typeof body.password === "string" && body.password ? body.password : undefined;
  const estadoCuenta: EstadoCuenta | undefined = ESTADOS_CUENTA_VALIDOS.includes(body.estadoCuenta)
    ? body.estadoCuenta
    : undefined;

  const dependenciaId: string | null | undefined = "dependenciaId" in body
    ? (typeof body.dependenciaId === "string" && body.dependenciaId ? body.dependenciaId : null)
    : undefined;
  const rolCorrespondencia: RolCorrespondencia | null | undefined = "rolCorrespondencia" in body
    ? (ROLES_CORRESPONDENCIA_VALIDOS.includes(body.rolCorrespondencia) ? body.rolCorrespondencia : null)
    : undefined;
  const rolCorrespondenciaVigenteHasta: Date | null | undefined = "rolCorrespondenciaVigenteHasta" in body
    ? (typeof body.rolCorrespondenciaVigenteHasta === "string" && body.rolCorrespondenciaVigenteHasta ? new Date(body.rolCorrespondenciaVigenteHasta) : null)
    : undefined;

  const rolesContratacion: RolContratacion[] | undefined = Array.isArray(body.rolesContratacion)
    ? [...new Set<RolContratacion>(body.rolesContratacion.filter((r: unknown): r is RolContratacion => ROLES_CONTRATACION_VALIDOS.includes(r as RolContratacion)))]
    : undefined;
  const modulosAcceso: ModuloAplicativo[] | undefined = Array.isArray(body.modulosAcceso)
    ? IDS_MODULOS_USUARIO.filter((m) => body.modulosAcceso.includes(m))
    : undefined;
  const rolContratacionVigenteHasta: Date | null | undefined = "rolContratacionVigenteHasta" in body
    ? (typeof body.rolContratacionVigenteHasta === "string" && body.rolContratacionVigenteHasta ? new Date(body.rolContratacionVigenteHasta) : null)
    : undefined;

  if (dependenciaId) {
    const dep = await db.dependencia.findUnique({ where: { id: dependenciaId }, select: { id: true } });
    if (!dep) return NextResponse.json({ error: "La dependencia seleccionada no existe." }, { status: 400 });
  }

  const config = await getConfiguracionSitio();
  if (password) {
    const errorPassword = validarPoliticaPassword(password, config);
    if (errorPassword) return NextResponse.json({ error: errorPassword }, { status: 400 });
    if (usuario.directorioActivo) {
      return NextResponse.json(
        { error: "Este usuario ingresa por Directorio Activo; no tiene contraseña local que cambiar." },
        { status: 400 }
      );
    }
    if (await passwordEnHistorial(usuario.id, usuario.passwordHash, password, config.passwordHistorialCantidad)) {
      return NextResponse.json(
        { error: `Ya usó esa contraseña antes. Elija una distinta a las últimas ${config.passwordHistorialCantidad}.` },
        { status: 400 }
      );
    }
  }

  if (cargoIds && cargoIds.length > 0) {
    const encontrados = await db.cargo.count({ where: { id: { in: cargoIds } } });
    if (encontrados !== cargoIds.length) {
      return NextResponse.json({ error: "Alguno de los cargos seleccionados no existe." }, { status: 400 });
    }
  }

  const passwordHash = password ? await hashPassword(password) : undefined;
  if (passwordHash) {
    await registrarHistorialPassword(usuario.id, usuario.passwordHash, config.passwordHistorialCantidad);
  }

  // La denominación efectiva tras este PATCH (puede venir solo una de las dos partes) decide si
  // el encargo (E) sigue teniendo sentido — nunca lo dejamos en true para una denominación que no
  // lo admite (p. ej. si el cliente cambia a CONTRATISTA sin tocar denominacionEncargo).
  const denominacionEmpleoEfectiva = denominacionEmpleo !== undefined ? denominacionEmpleo : usuario.denominacionEmpleo;
  const quedaActivo = estadoCuenta ? estadoCuenta === "HABILITADA" : usuario.activo;
  // Cargos únicos (Director General y Secretario General en la entidad; Subdirector, Jefe de Oficina y Coordinador de Grupo
  // por dependencia): desde la ficha se asignan si nadie más tiene ese cargo en esa dependencia y con el acto escrito; si
  // ya lo tiene otra persona, el cambio va por Usuarios → Cargos y encargos. Quitar la denominación (retiro) sí se puede.
  // Al reactivar la cuenta, que no haya otra persona con el mismo cargo.
  const dependenciaEfectiva = dependenciaId !== undefined ? dependenciaId : usuario.dependenciaId;
  let cargoUnicoAsignado = false;
  if (esCargoUnico(denominacionEmpleoEfectiva)) {
    const tocaCargo =
      denominacionEmpleoEfectiva !== usuario.denominacionEmpleo ||
      dependenciaEfectiva !== usuario.dependenciaId ||
      (denominacionEncargo !== undefined && denominacionEncargo !== usuario.denominacionEncargo);
    const errorCargo = tocaCargo
      ? await errorCargoUnicoEnFicha({
          denominacion: denominacionEmpleoEfectiva,
          dependenciaId: dependenciaEfectiva,
          usuarioId: usuario.id,
          acto: actoAdministrativoCargo !== undefined ? actoAdministrativoCargo : usuario.actoAdministrativoCargo,
        })
      : quedaActivo && !usuario.activo
        ? await errorCargoUnico(denominacionEmpleoEfectiva, dependenciaEfectiva, usuario.id)
        : null;
    if (errorCargo) return NextResponse.json({ error: errorCargo }, { status: 400 });
    cargoUnicoAsignado = tocaCargo;
  }
  const denominacionEncargoFinal: boolean | undefined =
    denominacionEmpleo !== undefined || denominacionEncargo !== undefined
      ? admiteEncargo(denominacionEmpleoEfectiva) && (denominacionEncargo ?? usuario.denominacionEncargo)
      : undefined;

  const huboCambioDeCargo =
    (denominacionEmpleo !== undefined && denominacionEmpleo !== usuario.denominacionEmpleo) ||
    (denominacionComplemento !== undefined && denominacionComplemento !== usuario.denominacionComplemento) ||
    (denominacionEncargoFinal !== undefined && denominacionEncargoFinal !== usuario.denominacionEncargo) ||
    (actoAdministrativoCargo !== undefined && actoAdministrativoCargo !== usuario.actoAdministrativoCargo);
  if (huboCambioDeCargo) {
    // Guarda el cargo que regía HASTA este momento (igual que registrarHistorialPassword con la
    // contraseña anterior) — las firmas ya hechas no dependen de esto, cada una congeló su propio
    // cargoAlFirmar; esta tabla es solo para consulta/auditoría del historial laboral.
    await db.historialCargo.create({
      data: {
        usuarioId: usuario.id,
        denominacionEmpleo: usuario.denominacionEmpleo,
        denominacionComplemento: usuario.denominacionComplemento,
        denominacionEncargo: usuario.denominacionEncargo,
        actoAdministrativoCargo: usuario.actoAdministrativoCargo,
        cambiadoPorId: session.userId,
      },
    });
  }

  await db.$transaction([
    db.usuario.update({
      where: { id },
      data: {
        rol,
        ...(persona ? dataUsuarioDesdePersona(persona) : {}),
        ...(denominacionEmpleo !== undefined ? { denominacionEmpleo } : {}),
        ...(denominacionComplemento !== undefined ? { denominacionComplemento } : {}),
        ...(denominacionEncargoFinal !== undefined ? { denominacionEncargo: denominacionEncargoFinal } : {}),
        ...(actoAdministrativoCargo !== undefined ? { actoAdministrativoCargo } : {}),
        ...(sexo !== undefined ? { sexo } : {}),
        ...(accesoFirma !== undefined ? { accesoFirma } : {}),
        ...(passwordHash ? { passwordHash, passwordCambiadaEn: new Date() } : {}),
        ...(dependenciaId !== undefined ? { dependenciaId } : {}),
        ...(rolCorrespondencia !== undefined ? { rolCorrespondencia } : {}),
        ...(rolCorrespondenciaVigenteHasta !== undefined ? { rolCorrespondenciaVigenteHasta } : {}),
        ...(rolesContratacion !== undefined ? { rolesContratacion } : {}),
        ...(rolContratacionVigenteHasta !== undefined ? { rolContratacionVigenteHasta } : {}),
        ...(modulosAcceso !== undefined ? { modulosAcceso } : {}),
        ...(estadoCuenta ? { estadoCuenta, activo: estadoCuenta === "HABILITADA" } : {}),
      },
    }),
    ...(accesoTramites
      ? [
          db.usuarioTramiteAcceso.deleteMany({ where: { usuarioId: id } }),
          db.usuarioTramiteAcceso.createMany({
            data: accesoTramites.map((a) => ({ usuarioId: id, tramiteTipoId: a.tramiteTipoId, nivel: a.nivel })),
          }),
        ]
      : []),
    ...(secciones
      ? [
          db.usuarioSeccionAcceso.deleteMany({ where: { usuarioId: id } }),
          db.usuarioSeccionAcceso.createMany({ data: secciones.map((seccion) => ({ usuarioId: id, seccion })) }),
        ]
      : []),
    ...(cargoIds
      ? [
          db.usuarioCargo.deleteMany({ where: { usuarioId: id } }),
          db.usuarioCargo.createMany({
            data: cargoIds.map((cargoId) => ({ usuarioId: id, cargoId, encargo: cargoEncargoIds.has(cargoId) })),
          }),
        ]
      : []),
  ]);

  // Cargo de planta en la ficha → deja de ser contratista (memorandos, GECON). Corrige también
  // cuentas que quedaron con el rol pegado: basta con guardar su ficha.
  const dejoDeSerContratista = await quitarRolContratistaSiEsDePlanta(id);
  // La casilla «Acceso a firma» y el rol «Firmas» van juntos.
  if (accesoFirma !== undefined && accesoFirma !== usuario.accesoFirma) await sincronizarRolFirmas(id, accesoFirma);

  if (cargoUnicoAsignado && denominacionEmpleoEfectiva) {
    await auditarCargoDesdeFicha({
      actorId: session.userId,
      actorNombre: session.nombre,
      usuarioNombre: usuario.nombre,
      denominacion: denominacionEmpleoEfectiva,
      encargo: Boolean(denominacionEncargoFinal ?? usuario.denominacionEncargo),
      dependenciaId: dependenciaEfectiva,
      acto: actoAdministrativoCargo !== undefined ? actoAdministrativoCargo : usuario.actoAdministrativoCargo,
    });
  }

  await registrarAuditoria({
    tipo: "USUARIO_ACTUALIZADO",
    descripcion: `${session.nombre} actualizó a "${usuario.nombre}" (${usuario.email}): rol ${rol}${
      estadoCuenta ? `, estado ${estadoCuenta}` : ""
    }${accesoTramites ? `, ${accesoTramites.length} trámite(s) con acceso` : ""}${
      secciones ? `, ${secciones.length} sección(es) de VITAL/SINCA` : ""
    }${modulosAcceso ? `, módulos: ${modulosAcceso.join(", ") || "ninguno"}` : ""}${passwordHash ? ", contraseña restablecida" : ""}${dejoDeSerContratista ? ", se quitó el rol Contratista de GECON por tener cargo de planta" : ""}.`,
    usuarioId: session.userId,
  });

  return NextResponse.json({ ok: true });
}
