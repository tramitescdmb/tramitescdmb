import { NextRequest, NextResponse } from "next/server";
import { accesosVigentesDeOferente, buscarCuentaDeOferente, RUTA_MIS_DOCUMENTOS } from "@/lib/gecon-oferente-acceso";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { registrarAuditoria } from "@/lib/auditoria";
import { avisarCuentaBloqueada } from "@/lib/avisos-sistema";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import {
  autenticarDirectorioActivo,
  directorioActivoConfigurado,
  guardarTokenDirectorioActivo,
  type PerfilDirectorio,
} from "@/lib/directorio-activo";
import { nombreInicialDesdeUsuarioRed } from "@/lib/nombre-usuario-red";
import { destinoTrasIngreso } from "@/lib/destino-login";
import { mismoDocumento } from "@/lib/datos-persona";

type UsuarioConCargos = Prisma.UsuarioGetPayload<{ include: { cargoAsignaciones: { include: { cargo: true } } } }>;

function nombresCargos(usuario: UsuarioConCargos): string[] {
  return usuario.cargoAsignaciones.map((uc) => uc.cargo.nombre);
}

function nombresCargosEncargo(usuario: UsuarioConCargos): string[] {
  return usuario.cargoAsignaciones.filter((uc) => uc.encargo).map((uc) => uc.cargo.nombre);
}

/**
 * Busca, entre las dependencias activas, una cuyo nombre coincida (sin mayúsculas/tildes ni
 * espacios de más) con lo que entregó el directorio activo. Solo se usa para RELLENAR un campo
 * vacío — nunca crea una dependencia nueva ni reemplaza la que ya tenga asignada el usuario, para
 * no inventar registros a partir de un nombre mal escrito o abreviado distinto en el directorio.
 */
async function resolverDependenciaIdPorNombre(nombre: string): Promise<string | null> {
  const normalizado = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
  if (!normalizado) return null;
  const candidatas = await db.dependencia.findMany({ where: { activo: true }, select: { id: true, nombre: true } });
  const coincidencias = candidatas.filter(
    (d) =>
      d.nombre
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .trim()
        .toLowerCase() === normalizado
  );
  return coincidencias.length === 1 ? coincidencias[0]!.id : null;
}

async function completarDesdeDirectorio(usuario: UsuarioConCargos, perfil: PerfilDirectorio): Promise<UsuarioConCargos> {
  const datos: Record<string, string> = {};
  const sinNombre = !usuario.nombres?.trim() && !usuario.apellidos?.trim() && !usuario.razonSocial?.trim();
  if (sinNombre && perfil.nombres && perfil.apellidos) {
    datos.nombres = perfil.nombres;
    datos.apellidos = perfil.apellidos;
    datos.nombre = `${perfil.nombres} ${perfil.apellidos}`;
  }
  if (!usuario.correoNotificacion && perfil.email) datos.correoNotificacion = perfil.email.toLowerCase();
  if (!usuario.celular && perfil.celular) datos.celular = perfil.celular;
  if (!usuario.telefono && perfil.telefono) datos.telefono = perfil.telefono;
  if (!usuario.cedulaONit && perfil.documento) datos.cedulaONit = perfil.documento;
  if (!usuario.direccion && perfil.direccion) datos.direccion = perfil.direccion;
  let dependenciaId: string | undefined;
  if (!usuario.dependenciaId && perfil.dependencia) {
    dependenciaId = (await resolverDependenciaIdPorNombre(perfil.dependencia)) ?? undefined;
  }
  if (Object.keys(datos).length === 0 && !dependenciaId) return usuario;
  const actualizado = await db.usuario.update({
    where: { id: usuario.id },
    data: { ...datos, ...(dependenciaId ? { dependenciaId } : {}) },
    include: { cargoAsignaciones: { include: { cargo: true } } },
  });
  return actualizado;
}

export function GET(req: NextRequest) {
  const url = new URL("/login", req.url);
  const next = destinoTrasIngreso(req.nextUrl.searchParams.get("next"));
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url, { status: 303 });
}

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const identidad = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  const next = destinoTrasIngreso(String(form.get("next") || "/"));
  const modoEscrito = String(form.get("modo") || "institucional");
  const modo = modoEscrito === "directorio-activo" ? "directorio-activo" : modoEscrito === "oferente" ? "oferente" : "institucional";

  const fail = (message: string) => {
    const url = new URL("/login", req.url);
    url.searchParams.set("error", message);
    url.searchParams.set("modo", modo);
    if (next && next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url, { status: 303 });
  };

  if (!identidad || !password) {
    return fail(
      modo === "directorio-activo"
        ? "Usuario y contraseña son obligatorios."
        : "Correo y contraseña son obligatorios."
    );
  }

  const configSeguridad = await getConfiguracionSitio();
  const ventanaMinutos = configSeguridad.loginVentanaMinutos;
  const maxIntentosFallidos = configSeguridad.loginMaxIntentos;
  const intentosFallidosRecientes = await db.registroAuditoria.count({
    where: {
      tipo: "LOGIN_FALLIDO",
      emailIntento: identidad,
      createdAt: { gte: new Date(Date.now() - ventanaMinutos * 60 * 1000) },
    },
  });
  if (intentosFallidosRecientes >= maxIntentosFallidos) {
    return fail(`Demasiados intentos fallidos. Espere ${ventanaMinutos} minutos antes de volver a intentar.`);
  }

  const redirectTo = next;

  if (modo === "directorio-activo") {
    return ingresarPorDirectorioActivo(req, identidad, password, redirectTo, fail);
  }
  if (modo === "oferente") {
    return ingresarComoOferente(req, identidad, password, { ventanaMinutos, maxIntentosFallidos, intentosFallidosRecientes }, fail);
  }

  const usuario = await db.usuario.findUnique({ where: { email: identidad }, include: { cargoAsignaciones: { include: { cargo: true } } } });

  if (usuario && usuario.directorioActivo) {
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `"${identidad}" intentó el ingreso con contraseña, pero su cuenta es de directorio activo.`,
      usuarioId: usuario.id,
      emailIntento: identidad,
    });
    return fail('Esta cuenta ingresa por directorio activo CDMB. Elija "Directorio activo CDMB" en el tipo de conexión.');
  }

  if (!usuario || !usuario.activo) {
    const motivo = !usuario
      ? "no existe"
      : usuario.estadoCuenta === "BLOQUEADA"
        ? "bloqueada por intentos fallidos"
        : usuario.estadoCuenta === "SUSPENDIDA"
          ? "suspendida"
          : "inactiva";
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `Intento de inicio de sesión con correo "${identidad}" (${motivo}).`,
      usuarioId: usuario?.id,
      emailIntento: identidad,
    });
    return fail("Credenciales inválidas.");
  }

  if (usuario.rol !== "ADMIN" || usuario.cuentaTemporal) {
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `"${identidad}" intentó el ingreso con correo y contraseña; ese ingreso es solo para el administrador.`,
      usuarioId: usuario.id,
      emailIntento: identidad,
    });
    return fail(
      usuario.cuentaTemporal
        ? "Su cuenta aún no tiene usuario en el dominio CDMB. Podrá ingresar por directorio activo cuando sistemas cree sus credenciales de red."
        : 'El ingreso con correo y contraseña es solo para el administrador. Elija "Directorio activo CDMB" e ingrese con su usuario de red.'
    );
  }

  const valido = await verifyPassword(password, usuario.passwordHash);
  if (!valido) {
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `Contraseña incorrecta para "${identidad}".`,
      usuarioId: usuario.id,
      emailIntento: identidad,
    });
    if (intentosFallidosRecientes + 1 >= maxIntentosFallidos) {
      // Bloqueo temporal: la cuenta no se desactiva. Durante la ventana configurada se rechazan los
      // intentos (ver el conteo al inicio) y luego vuelve a permitir el ingreso. Antes la cuenta quedaba
      // inactiva, y como este ingreso es solo del administrador, cualquiera podía dejarlo por fuera.
      await registrarAuditoria({
        tipo: "USUARIO_BLOQUEADO",
        descripcion: `Ingreso de "${identidad}" bloqueado ${ventanaMinutos} minutos tras ${intentosFallidosRecientes + 1} intentos fallidos.`,
        usuarioId: usuario.id,
        emailIntento: identidad,
      });
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
      avisarCuentaBloqueada({ cuenta: identidad, intentos: intentosFallidosRecientes + 1, minutos: ventanaMinutos, ip });
    }
    return fail("Credenciales inválidas.");
  }

  await createSessionCookie({
    userId: usuario.id,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    cargos: nombresCargos(usuario),
    cargosEncargo: nombresCargosEncargo(usuario),
  });

  await registrarAuditoria({
    tipo: "LOGIN_EXITOSO",
    descripcion: `${usuario.nombre} inició sesión.`,
    usuarioId: usuario.id,
    emailIntento: identidad,
  });

  return NextResponse.redirect(new URL(redirectTo, req.url), { status: 303 });
}

/**
 * Oferente invitado por la Unidad Gestora (23-dic-2026): entra con su correo personal (o su número de documento) y la
 * contraseña que definió con el enlace, solo mientras tenga el acceso vigente, y va directo a «Mis documentos».
 */
const SIN_CONTRASENA = "directorio-activo:sin-contrasena-local";

async function ingresarComoOferente(
  req: NextRequest,
  identidad: string,
  password: string,
  limite: { ventanaMinutos: number; maxIntentosFallidos: number; intentosFallidosRecientes: number },
  fail: (mensaje: string) => NextResponse
) {
  const usuario = await buscarCuentaDeOferente(identidad);
  const vigentes = usuario?.activo ? await accesosVigentesDeOferente(usuario.id) : [];
  const valido = usuario?.activo && usuario.passwordHash !== SIN_CONTRASENA ? await verifyPassword(password, usuario.passwordHash) : false;
  if (!usuario || !valido) {
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `Ingreso de oferente fallido con "${identidad}"${usuario ? " (contraseña incorrecta o sin definir)" : " (no hay invitación)"}.`,
      usuarioId: usuario?.id,
      emailIntento: identidad,
    });
    if (usuario && limite.intentosFallidosRecientes + 1 >= limite.maxIntentosFallidos) {
      await registrarAuditoria({
        tipo: "USUARIO_BLOQUEADO",
        descripcion: `Ingreso del oferente "${identidad}" bloqueado ${limite.ventanaMinutos} minutos tras ${limite.intentosFallidosRecientes + 1} intentos fallidos.`,
        usuarioId: usuario.id,
        emailIntento: identidad,
      });
    }
    return fail("Credenciales inválidas. Si aún no definió su contraseña, use el enlace del correo de invitación.");
  }
  if (vigentes.length === 0) {
    await registrarAuditoria({ tipo: "LOGIN_FALLIDO", descripcion: `El oferente "${identidad}" intentó entrar con el acceso vencido.`, usuarioId: usuario.id, emailIntento: identidad });
    return fail("Su acceso para cargar documentos venció o se cerró. Si lo necesita, pida a la Unidad Gestora que lo invite de nuevo.");
  }
  await createSessionCookie({
    userId: usuario.id,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    cargos: nombresCargos(usuario),
    cargosEncargo: nombresCargosEncargo(usuario),
  });
  await registrarAuditoria({ tipo: "LOGIN_EXITOSO", descripcion: `${usuario.nombre} (oferente) inició sesión.`, usuarioId: usuario.id, emailIntento: identidad });
  return NextResponse.redirect(new URL(RUTA_MIS_DOCUMENTOS, req.url), { status: 303 });
}

async function ingresarPorDirectorioActivo(
  req: NextRequest,
  usuarioRed: string,
  password: string,
  redirectTo: string,
  fail: (mensaje: string) => NextResponse
) {
  if (!directorioActivoConfigurado()) {
    return fail("La conexión por directorio activo no está habilitada en este servidor.");
  }

  const resultado = await autenticarDirectorioActivo(usuarioRed, password);
  if (!resultado.ok) {
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `Intento de inicio de sesión por directorio activo con usuario "${usuarioRed}": ${resultado.mensaje}`,
      emailIntento: usuarioRed,
    });
    return fail(resultado.mensaje);
  }

  const existente = await db.usuario.findUnique({ where: { email: usuarioRed }, include: { cargoAsignaciones: { include: { cargo: true } } } });

  if (existente && !existente.activo) {
    await registrarAuditoria({
      tipo: "LOGIN_FALLIDO",
      descripcion: `Directorio activo validó a "${usuarioRed}", pero la cuenta está inactiva en la aplicación.`,
      usuarioId: existente.id,
      emailIntento: usuarioRed,
    });
    return fail("Su cuenta está inactiva en la aplicación. Comuníquese con un administrador.");
  }

  const perfil = resultado.perfil;
  let usuario = existente;
  const documento = perfil.documento?.replace(/\D/g, "");
  if (!usuario && documento) {
    const temporal = (
      await db.usuario.findMany({ where: { cuentaTemporal: true, cedulaONit: { not: null } }, select: { id: true, email: true, activo: true, cedulaONit: true } })
    ).find((t) => mismoDocumento(t.cedulaONit, documento));
    if (temporal?.activo) {
      usuario = await db.usuario.update({
        where: { id: temporal.id },
        data: { email: usuarioRed, directorioActivo: true, cuentaTemporal: false, passwordHash: "directorio-activo:sin-contrasena-local", passwordCambiadaEn: null, sincronizadoDirectorioEn: new Date() },
        include: { cargoAsignaciones: { include: { cargo: true } } },
      });
      await registrarAuditoria({
        tipo: "USUARIO_ACTUALIZADO",
        descripcion: `La cuenta temporal de ${usuario.nombre} (${temporal.email}) pasó al directorio activo al ingresar con el usuario de red ${usuarioRed}.`,
        usuarioId: usuario.id,
        emailIntento: usuarioRed,
      });
    }
  }
  if (!usuario) {
    const nombreInicial =
      [perfil.nombres, perfil.apellidos].filter(Boolean).join(" ") || perfil.nombreCompleto || nombreInicialDesdeUsuarioRed(usuarioRed);

    usuario = await db.usuario.create({
      data: {
        email: usuarioRed,
        nombre: nombreInicial,
        passwordHash: "directorio-activo:sin-contrasena-local",
        rol: "FUNCIONARIO",
        directorioActivo: true,
      },
      include: { cargoAsignaciones: { include: { cargo: true } } },
    });

    await registrarAuditoria({
      tipo: "USUARIO_CREADO",
      descripcion: `Alta automática de "${usuario.nombre}" (${usuario.email}) por conexión de directorio activo, rol FUNCIONARIO.`,
      usuarioId: usuario.id,
      emailIntento: usuarioRed,
    });
  }

  usuario = await completarDesdeDirectorio(usuario, perfil);
  // GECON es una plataforma aparte: el ingreso no toca sus contratistas ni supervisores. GECON
  // vincula a las personas con su registro en su sincronización diaria (sincronizarSecopTodos).
  usuario = (await db.usuario.findUnique({ where: { id: usuario.id }, include: { cargoAsignaciones: { include: { cargo: true } } } })) ?? usuario;

  await createSessionCookie({
    userId: usuario.id,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    cargos: nombresCargos(usuario),
    cargosEncargo: nombresCargosEncargo(usuario),
  });
  await guardarTokenDirectorioActivo(resultado.token);

  await registrarAuditoria({
    tipo: "LOGIN_EXITOSO",
    descripcion: `${usuario.nombre} inició sesión por conexión de directorio activo CDMB.`,
    usuarioId: usuario.id,
    emailIntento: usuarioRed,
  });

  return NextResponse.redirect(new URL(redirectTo, req.url), { status: 303 });
}
