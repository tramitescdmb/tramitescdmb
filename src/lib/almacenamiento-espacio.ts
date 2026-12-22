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

export type DatosCapacidad = { cuotaBytes: bigint | number | null; usoCarpetaBytes: bigint | number | null };

export type Capacidad = {
  /** "cuota": sobre la capacidad asignada y lo que ocupa la carpeta; "disco": sobre todo el disco. */
  base: "cuota" | "disco";
  totalBytes: number;
  usadosBytes: number;
  libresBytes: number;
  usoPct: number;
  /** Hay capacidad asignada pero la carpeta aún no se ha medido. */
  sinMedir: boolean;
};

/**
 * Con capacidad asignada, el uso es lo que ocupa la carpeta frente a esa capacidad; lo libre nunca pasa de lo que
 * de verdad queda en el disco compartido. Sin capacidad asignada, cuenta el disco completo.
 */
export function capacidad(l: Lectura, v: DatosCapacidad): Capacidad {
  const cuota = v.cuotaBytes != null ? Number(v.cuotaBytes) : 0;
  if (cuota > 0) {
    if (v.usoCarpetaBytes == null) {
      return { base: "cuota", totalBytes: cuota, usadosBytes: 0, libresBytes: Math.min(cuota, l.libresBytes), usoPct: 0, sinMedir: true };
    }
    const usado = Number(v.usoCarpetaBytes);
    const libres = Math.max(0, Math.min(cuota - usado, l.ok ? l.libresBytes : cuota - usado));
    // Si el disco compartido se llena antes que la cuota, el uso efectivo es lo que ya no se puede escribir.
    const pct = Math.max((usado / cuota) * 100, ((cuota - libres) / cuota) * 100);
    return { base: "cuota", totalBytes: cuota, usadosBytes: usado, libresBytes: libres, usoPct: Math.min(100, pct), sinMedir: false };
  }
  return { base: "disco", totalBytes: l.totalBytes, usadosBytes: l.usadosBytes, libresBytes: l.libresBytes, usoPct: l.usoPct, sinMedir: false };
}

const GB = 1024 ** 3;

/** Espacio libre por debajo del cual avisa un disco compartido sin capacidad asignada. */
export const LIBRE_MINIMO_COMPARTIDO: Record<"AVISO" | "CRITICO", number> = { AVISO: 200 * GB, CRITICO: 50 * GB };

/**
 * Disco compartido con otros sistemas y sin capacidad asignada: su porcentaje de uso no depende de la plataforma, así
 * que no basta para avisar; además tiene que quedar poco espacio libre.
 */
export function esCompartido(v: { discoAparte: boolean; medirCarpeta?: boolean; cuotaBytes?: bigint | number | null }): boolean {
  return v.discoAparte && Boolean(v.medirCarpeta) && !(v.cuotaBytes != null && Number(v.cuotaBytes) > 0);
}

export function nivelDe(
  lectura: Lectura,
  v: { umbralAvisoPct: number; umbralCriticoPct: number; discoAparte: boolean; medirCarpeta?: boolean } & Partial<DatosCapacidad>
): Nivel {
  if (!lectura.ok) return "SIN_LECTURA";
  if (v.discoAparte && lectura.mismoDiscoQueServidor === true) return "SIN_LECTURA";
  const c = capacidad(lectura, { cuotaBytes: v.cuotaBytes ?? null, usoCarpetaBytes: v.usoCarpetaBytes ?? null });
  const pocoLibre = (n: "AVISO" | "CRITICO") => !esCompartido(v) || c.libresBytes < LIBRE_MINIMO_COMPARTIDO[n];
  if (c.usoPct >= v.umbralCriticoPct && pocoLibre("CRITICO")) return "CRITICO";
  if (c.usoPct >= v.umbralAvisoPct && pocoLibre("AVISO")) return "AVISO";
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

export type DatosVolumen = {
  nombre: string;
  ruta: string;
  discoAparte: boolean;
  umbralAvisoPct: number;
  umbralCriticoPct: number;
  cuotaBytes: bigint | null;
  medirCarpeta: boolean;
};

export function validarVolumen(d: {
  nombre: string;
  ruta: string;
  discoAparte: boolean;
  umbralAvisoPct: string | number;
  umbralCriticoPct: string | number;
  cuotaGb?: string | number | null;
  medirCarpeta?: boolean;
}): DatosVolumen {
  const nombre = d.nombre.trim().slice(0, 120);
  const ruta = d.ruta.trim();
  if (!nombre) throw new Error("Escriba un nombre para la unidad.");
  if (!ruta.startsWith("/") || ruta.includes("\0") || ruta.length > 500) throw new Error("La ruta debe ser absoluta (empieza por /).");
  const aviso = Math.round(Number(d.umbralAvisoPct));
  const critico = Math.round(Number(d.umbralCriticoPct));
  if (!Number.isFinite(aviso) || !Number.isFinite(critico) || aviso < 1 || critico > 99 || aviso >= critico) {
    throw new Error("Los umbrales van de 1 a 99 % y el de advertencia debe ser menor que el crítico.");
  }
  const textoCuota = String(d.cuotaGb ?? "").trim().replace(",", ".");
  let cuotaBytes: bigint | null = null;
  if (textoCuota) {
    const gb = Number(textoCuota);
    if (!Number.isFinite(gb) || gb <= 0 || gb > 10_000_000) throw new Error("La capacidad asignada debe ser un número de GB mayor que cero.");
    cuotaBytes = BigInt(Math.round(gb * GB));
  }
  return {
    nombre,
    ruta: path.posix.normalize(ruta),
    discoAparte: d.discoAparte,
    umbralAvisoPct: aviso,
    umbralCriticoPct: critico,
    cuotaBytes,
    // Con capacidad asignada hay que medir la carpeta: si no, no hay con qué comparar.
    medirCarpeta: cuotaBytes != null || Boolean(d.medirCarpeta),
  };
}

/** Sube por la ruta hasta el punto de montaje (donde cambia el dispositivo). */
export async function puntoDeMontaje(ruta: string): Promise<string> {
  let actual = path.resolve(ruta);
  const dev = (await fs.stat(actual)).dev;
  while (actual !== "/") {
    const padre = path.dirname(actual);
    const st = await fs.stat(padre).catch(() => null);
    if (!st || st.dev !== dev) break;
    actual = padre;
  }
  return actual;
}

/** Cada cuánto se vuelve a medir una carpeta (du recorre todos los archivos). */
export const MEDIR_CADA_MS = 3600_000;

export function debeMedirse(v: { activo: boolean; medirCarpeta: boolean; usoCarpetaEn: Date | null }, ahora: Date): boolean {
  return v.activo && v.medirCarpeta && (!v.usoCarpetaEn || ahora.getTime() - v.usoCarpetaEn.getTime() >= MEDIR_CADA_MS - 120_000);
}

/** La primera vez deja configurados el disco del servidor y el almacenamiento de documentos. */
export async function asegurarVolumenesIniciales() {
  if ((await db.volumenAlmacenamiento.count()) > 0) return;
  const docs = almacenLocal();
  // El NAS es compartido con otros sistemas: se mide lo que ocupa la carpeta montada de la plataforma. No se inventa
  // una capacidad: el límite real es el espacio libre del disco compartido, salvo que se asigne una en pantalla
  // (o en ALMACEN_CUOTA_GB).
  const montaje = docs ? await puntoDeMontaje(docs).catch(() => docs) : null;
  const cuotaGb = Number(process.env.ALMACEN_CUOTA_GB ?? "") || 0;
  await db.volumenAlmacenamiento.createMany({
    data: [
      { nombre: "Servidor (disco del sistema)", ruta: "/", discoAparte: false, orden: 1 },
      ...(montaje
        ? [
            {
              nombre: "NAS (carpeta de la plataforma)",
              ruta: montaje,
              discoAparte: true,
              cuotaBytes: cuotaGb > 0 ? BigInt(Math.round(cuotaGb * GB)) : null,
              medirCarpeta: true,
              umbralAvisoPct: cuotaGb > 0 ? 80 : 92,
              umbralCriticoPct: cuotaGb > 0 ? 90 : 97,
              orden: 2,
            },
          ]
        : []),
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
      data: { ultimoNivel: nivel, ultimoUsoPct: l.ok && !esCompartido(v) ? Math.round(capacidad(l, v).usoPct * 10) / 10 : null, ultimaRevisionEn: ahora },
    });
    const decision = decidirAviso(nivel, { nivel: v.ultimoAvisoNivel, en: v.ultimoAvisoEn }, ahora);
    if (!decision) continue;
    const nombre = escaparHtml(v.nombre);
    const ruta = escaparHtml(v.ruta);
    const c = capacidad(l, v);
    const cifras = !l.ok
      ? ""
      : esCompartido(v)
        ? `Libre para escribir: <strong>${formatoBytes(c.libresBytes)}</strong> (disco compartido)${v.usoCarpetaBytes != null ? `; la plataforma ocupa ${formatoBytes(Number(v.usoCarpetaBytes))}` : ""}.`
        : `Uso: <strong>${c.usoPct.toFixed(1)} %</strong> · libre ${formatoBytes(c.libresBytes)} de ${formatoBytes(c.totalBytes)}${c.base === "cuota" ? " asignados" : ""}.`;
    let cuerpo: string;
    let titulo: string;
    if (decision === "NORMALIZADO") {
      titulo = `Almacenamiento normal · ${v.nombre}`;
      cuerpo = `<p>La unidad <strong>${nombre}</strong> (<code>${ruta}</code>) está en nivel normal. ${cifras}</p>`;
    } else if (nivel === "SIN_LECTURA") {
      titulo = `Almacenamiento sin lectura · ${v.nombre}`;
      const motivo = l.ok ? "La ruta quedó sobre el mismo disco del servidor: el disco aparte no está montado." : l.error ?? "No se pudo leer la ruta.";
      cuerpo = `<p>No fue posible leer el espacio de la unidad <strong>${nombre}</strong> (<code>${ruta}</code>). ${escaparHtml(motivo)}</p>`;
    } else {
      titulo = `Almacenamiento ${nivel === "CRITICO" ? "crítico" : "en advertencia"} · ${v.nombre}`;
      cuerpo = `<p>La unidad <strong>${nombre}</strong> (<code>${ruta}</code>) ${
        esCompartido(v)
          ? `tiene menos de ${formatoBytes(LIBRE_MINIMO_COMPARTIDO[nivel === "CRITICO" ? "CRITICO" : "AVISO"])} libres para escribir`
          : `superó el umbral ${nivel === "CRITICO" ? `crítico de ${v.umbralCriticoPct} %` : `de advertencia de ${v.umbralAvisoPct} %`}`
      }. ${cifras}</p>`;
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

/** Capacidad asignada de la unidad vigilada que contiene la ruta (la de ruta más larga), si tiene cuota y ya se midió. */
export async function capacidadAsignadaDe(ruta: string): Promise<Capacidad | null> {
  const abs = path.resolve(ruta);
  const vols = await db.volumenAlmacenamiento.findMany({ where: { activo: true, cuotaBytes: { not: null } } });
  const v = vols
    .filter((x) => abs === x.ruta || abs.startsWith(x.ruta.endsWith("/") ? x.ruta : `${x.ruta}/`))
    .sort((a, b) => b.ruta.length - a.ruta.length)[0];
  if (!v || v.usoCarpetaBytes == null) return null;
  return capacidad(await leerEspacio(v.ruta), v);
}
