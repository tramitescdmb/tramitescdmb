import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";
import { almacenLocal } from "@/lib/almacen";
import { enviarCorreo, plantillaCorreo } from "@/lib/correo-microsoft";
import { escaparHtml, parametros } from "@/lib/avisos-correo";
import { correosAlertasSistema } from "@/lib/avisos-sistema";

/**
 * Espacio de almacenamiento (SGDEA → Administración → Almacenamiento). Cada unidad vigilada es una ruta del
 * servidor: el disco del sistema, el almacenamiento de documentos o cualquier otra que se agregue en pantalla.
 * Solo se consulta el sistema de archivos (statfs): no se leen ni se escriben archivos en la ruta.
 */

export type Nivel = "OK" | "AVISO" | "CRITICO" | "SIN_LECTURA";

export type Lectura = {
  ok: boolean;
  totalBytes: number;
  usadosBytes: number;
  libresBytes: number;
  usoPct: number;
  /** La ruta queda sobre el mismo disco que la raíz del servidor (útil para detectar un montaje caído). */
  mismoDiscoQueServidor: boolean | null;
  error?: string;
};

const RANGO: Record<Nivel, number> = { OK: 0, AVISO: 1, CRITICO: 2, SIN_LECTURA: 2 };
const REPETIR_MS: Record<Nivel, number> = { OK: 0, AVISO: 7 * 86_400_000, CRITICO: 86_400_000, SIN_LECTURA: 86_400_000 };

export const NOMBRE_NIVEL: Record<Nivel, string> = {
  OK: "Normal",
  AVISO: "Advertencia",
  CRITICO: "Crítico",
  SIN_LECTURA: "Sin lectura",
};

export async function leerEspacio(ruta: string): Promise<Lectura> {
  try {
    const s = await fs.statfs(ruta);
    const total = Number(s.blocks) * Number(s.bsize);
    const libres = Number(s.bavail) * Number(s.bsize);
    const usados = (Number(s.blocks) - Number(s.bfree)) * Number(s.bsize);
    // Igual que df: el porcentaje se calcula sobre lo usable (usado + disponible), sin la reserva del sistema.
    const base = usados + libres;
    let mismo: boolean | null = null;
    if (path.resolve(ruta) !== "/") {
      const [a, b] = await Promise.all([fs.stat(ruta).catch(() => null), fs.stat("/").catch(() => null)]);
      mismo = a && b ? a.dev === b.dev : null;
    }
    return { ok: true, totalBytes: total, usadosBytes: usados, libresBytes: libres, usoPct: base > 0 ? (usados / base) * 100 : 0, mismoDiscoQueServidor: mismo };
  } catch (e) {
    const codigo = (e as NodeJS.ErrnoException)?.code;
    const error = codigo === "ENOENT" ? "La ruta no existe." : codigo === "EACCES" ? "La plataforma no tiene permiso para leer la ruta." : "No se pudo leer la ruta.";
    return { ok: false, totalBytes: 0, usadosBytes: 0, libresBytes: 0, usoPct: 0, mismoDiscoQueServidor: null, error };
  }
}

export function nivelDe(lectura: Lectura, v: { umbralAvisoPct: number; umbralCriticoPct: number; discoAparte: boolean }): Nivel {
  if (!lectura.ok) return "SIN_LECTURA";
  if (v.discoAparte && lectura.mismoDiscoQueServidor === true) return "SIN_LECTURA";
  if (lectura.usoPct >= v.umbralCriticoPct) return "CRITICO";
  if (lectura.usoPct >= v.umbralAvisoPct) return "AVISO";
  return "OK";
}

/** Qué correo corresponde según el nivel actual y el último aviso enviado. */
export function decidirAviso(
  nivel: Nivel,
  ultimo: { nivel: string | null; en: Date | null },
  ahora: Date
): "ALERTA" | "NORMALIZADO" | null {
  const previo = (ultimo.nivel as Nivel | null) ?? null;
  if (nivel === "OK") return previo && previo !== "OK" ? "NORMALIZADO" : null;
  if (!previo || previo === "OK" || !ultimo.en) return "ALERTA";
  if (RANGO[nivel] > RANGO[previo]) return "ALERTA";
  if (nivel === previo && ahora.getTime() - ultimo.en.getTime() >= REPETIR_MS[nivel]) return "ALERTA";
  return null;
}

export type DatosVolumen = { nombre: string; ruta: string; discoAparte: boolean; umbralAvisoPct: number; umbralCriticoPct: number };

export function validarVolumen(d: { nombre: string; ruta: string; discoAparte: boolean; umbralAvisoPct: string | number; umbralCriticoPct: string | number }): DatosVolumen {
  const nombre = d.nombre.trim().slice(0, 120);
  const ruta = d.ruta.trim();
  if (!nombre) throw new Error("Escriba un nombre para la unidad.");
  if (!ruta.startsWith("/") || ruta.includes("\0") || ruta.length > 500) throw new Error("La ruta debe ser absoluta (empieza por /).");
  const aviso = Math.round(Number(d.umbralAvisoPct));
  const critico = Math.round(Number(d.umbralCriticoPct));
  if (!Number.isFinite(aviso) || !Number.isFinite(critico) || aviso < 1 || critico > 99 || aviso >= critico) {
    throw new Error("Los umbrales van de 1 a 99 % y el de advertencia debe ser menor que el crítico.");
  }
  return { nombre, ruta: path.posix.normalize(ruta), discoAparte: d.discoAparte, umbralAvisoPct: aviso, umbralCriticoPct: critico };
}

/** La primera vez deja configurados el disco del servidor y el almacenamiento de documentos. */
export async function asegurarVolumenesIniciales() {
  if ((await db.volumenAlmacenamiento.count()) > 0) return;
  const docs = almacenLocal();
  await db.volumenAlmacenamiento.createMany({
    data: [
      { nombre: "Servidor (disco del sistema)", ruta: "/", discoAparte: false, orden: 1 },
      ...(docs ? [{ nombre: "NAS (almacenamiento de documentos)", ruta: docs, discoAparte: true, umbralAvisoPct: 85, umbralCriticoPct: 95, orden: 2 }] : []),
    ],
  });
}

export function formatoBytes(b: number): string {
  const u = ["B", "KB", "MB", "GB", "TB", "PB"];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("es-CO", { maximumFractionDigits: i >= 3 ? 2 : 0 })} ${u[i]}`;
}

async function destinatarios(): Promise<string[]> {
  const admins = await db.usuario.findMany({ where: { activo: true, rol: "ADMIN" }, select: { email: true, correoNotificacion: true } }).catch(() => []);
  return [...new Set([...(await correosAlertasSistema()), ...admins.map((a) => (a.correoNotificacion || a.email).trim().toLowerCase())])].filter((c) => c.includes("@"));
}

export type ResultadoRevision = { ok: boolean; unidades: number; alertas: number; correos: number; motivo?: string };

/** Lee todas las unidades activas, guarda la lectura y envía los avisos que correspondan. */
export async function revisarEspacio(ahora = new Date()): Promise<ResultadoRevision> {
  await asegurarVolumenesIniciales();
  const volumenes = await db.volumenAlmacenamiento.findMany({ where: { activo: true }, orderBy: [{ orden: "asc" }, { creadoEn: "asc" }] });
  const avisos: { titulo: string; html: string; id: string; nivel: Nivel }[] = [];
  for (const v of volumenes) {
    const l = await leerEspacio(v.ruta);
    const nivel = nivelDe(l, v);
    await db.volumenAlmacenamiento.update({
      where: { id: v.id },
      data: { ultimoNivel: nivel, ultimoUsoPct: l.ok ? Math.round(l.usoPct * 10) / 10 : null, ultimaRevisionEn: ahora },
    });
    const decision = decidirAviso(nivel, { nivel: v.ultimoAvisoNivel, en: v.ultimoAvisoEn }, ahora);
    if (!decision) continue;
    const nombre = escaparHtml(v.nombre);
    const ruta = escaparHtml(v.ruta);
    const cifras = l.ok
      ? `Uso: <strong>${l.usoPct.toFixed(1)} %</strong> · libre ${formatoBytes(l.libresBytes)} de ${formatoBytes(l.totalBytes)}.`
      : "";
    let cuerpo: string;
    let titulo: string;
    if (decision === "NORMALIZADO") {
      titulo = `Almacenamiento normal · ${v.nombre}`;
      cuerpo = `<p>La unidad <strong>${nombre}</strong> (<code>${ruta}</code>) volvió a estar por debajo de los umbrales. ${cifras}</p>`;
    } else if (nivel === "SIN_LECTURA") {
      titulo = `Almacenamiento sin lectura · ${v.nombre}`;
      const motivo = l.ok ? "La ruta quedó sobre el mismo disco del servidor: el disco aparte no está montado." : l.error ?? "No se pudo leer la ruta.";
      cuerpo = `<p>No fue posible leer el espacio de la unidad <strong>${nombre}</strong> (<code>${ruta}</code>). ${escaparHtml(motivo)}</p>`;
    } else {
      titulo = `Almacenamiento ${nivel === "CRITICO" ? "crítico" : "en advertencia"} · ${v.nombre}`;
      cuerpo = `<p>La unidad <strong>${nombre}</strong> (<code>${ruta}</code>) superó el umbral ${nivel === "CRITICO" ? `crítico de ${v.umbralCriticoPct} %` : `de advertencia de ${v.umbralAvisoPct} %`}. ${cifras}</p>`;
    }
    avisos.push({ titulo, html: cuerpo, id: v.id, nivel });
  }
  if (avisos.length === 0) return { ok: true, unidades: volumenes.length, alertas: 0, correos: 0 };

  const para = await destinatarios();
  if (para.length === 0) return { ok: false, unidades: volumenes.length, alertas: avisos.length, correos: 0, motivo: "No hay destinatarios para los avisos de almacenamiento." };
  const nombrePlataforma = (await parametros().catch(() => null))?.nombrePlataforma || "Plataforma";
  const base = process.env.URL_PLATAFORMA?.trim().replace(/\/$/, "");
  const enlace = base ? `<p><a href="${escaparHtml(base)}/correspondencia/almacenamiento">Abrir Almacenamiento en la plataforma</a></p>` : "";
  const cuando = ahora.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short" });
  const asunto = avisos.length === 1 ? `${nombrePlataforma} — ${avisos[0]!.titulo}` : `${nombrePlataforma} — Almacenamiento: ${avisos.length} novedades`;
  const html = plantillaCorreo("Espacio de almacenamiento", `${avisos.map((a) => a.html).join("")}<p style="color:#555">Revisión del ${escaparHtml(cuando)}.</p>${enlace}`);
  const r = await enviarCorreo({ para, asunto, html });
  if (!r.ok) return { ok: false, unidades: volumenes.length, alertas: avisos.length, correos: 0, motivo: r.mensaje };
  for (const a of avisos) {
    await db.volumenAlmacenamiento.update({
      where: { id: a.id },
      data: a.nivel === "OK" ? { ultimoAvisoNivel: null, ultimoAvisoEn: null } : { ultimoAvisoNivel: a.nivel, ultimoAvisoEn: ahora },
    });
  }
  return { ok: true, unidades: volumenes.length, alertas: avisos.length, correos: para.length };
}
