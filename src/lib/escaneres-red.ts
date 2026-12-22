import { randomInt } from "node:crypto";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { cifrarSecreto, descifrarSecreto } from "@/lib/cifrado-config";
import { puntoDeMontaje } from "@/lib/almacenamiento-espacio";

/**
 * Recursos compartidos en la red para los escáneres, administrados desde el SGDEA (Administración › Escáneres).
 *
 * El administrador da nombre, responsable e IP del equipo; el SIC arma la carpeta dentro del almacenamiento de
 * documentos (NAS), el nombre del recurso, un usuario propio y su contraseña. Un servicio del servidor
 * (deploy/bin/escaneres-red.mjs, como root, cada minuto) lee esta configuración y la aplica: crea la carpeta,
 * publica el recurso SMB (Samba) sobre ella, crea o actualiza el usuario y abre el puerto solo para esos equipos.
 * Los archivos quedan siempre en el NAS; el servidor solo los publica en la red.
 */

export const PREFIJO_RECURSO = "escaner-";
/** Si el servicio del servidor no aplica un cambio en este tiempo, se avisa que no está instalado o no responde. */
export const ESPERA_SERVICIO_MS = 5 * 60_000;

/** Hay un cambio de equipo pendiente hace más de ESPERA_SERVICIO_MS: el servicio del servidor no lo aplicó. */
export function cambiosSinAplicar(
  carpetas: { activo: boolean; recurso: string | null; estadoRed: string | null; actualizadoEn: Date }[],
  ahora = Date.now(),
): boolean {
  return carpetas.some((c) => c.activo && !!c.recurso && c.estadoRed === "PENDIENTE" && ahora - c.actualizadoEn.getTime() > ESPERA_SERVICIO_MS);
}
const LETRAS_CLAVE = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20)
    .replace(/-+$/g, "");
}

/** Contraseña para el escáner: 16 letras y números sin caracteres confusos (se escribe en el panel del equipo). */
export function generarClave(largo = 16): string {
  let clave = "";
  for (let i = 0; i < largo; i++) clave += LETRAS_CLAVE[randomInt(LETRAS_CLAVE.length)];
  return clave;
}

const OCTETO = "(25[0-5]|2[0-4]\\d|1?\\d?\\d)";
const IPV4 = new RegExp(`^${OCTETO}(\\.${OCTETO}){3}(/(3[0-2]|[12]?\\d))?$`);

/** IP o redes del escáner («192.168.7.50», «192.168.7.0/24»), separadas por coma o espacio. Vacío: red local. */
export function normalizarIps(texto: string): string {
  const partes = texto
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const p of partes) if (!IPV4.test(p)) throw new Error(`«${p}» no es una dirección IP válida (ejemplo: 192.168.7.50).`);
  return [...new Set(partes)].join(" ");
}

/** Redes privadas: cuando no se indica la IP del escáner, el recurso solo se atiende dentro de la red local. */
export const REDES_LOCALES = "10.0.0.0/8 172.16.0.0/12 192.168.0.0/16";

/** Carpeta raíz de los escáneres dentro del almacenamiento de documentos. */
export async function raizEscaneres(): Promise<string> {
  const definida = process.env.ESCANER_DIR?.trim();
  if (definida) return definida.replace(/\/+$/, "");
  const almacen = process.env.ALMACEN_LOCAL_DIR?.trim();
  if (!almacen) throw new Error("El almacenamiento de documentos no está configurado.");
  const montaje = await puntoDeMontaje(almacen).catch(() => path.dirname(almacen));
  return path.join(montaje, "escaner");
}

/** Dirección del servidor en la red local, para la ruta que se escribe en el escáner. */
export function ipServidor(): string {
  const definida = process.env.ESCANER_IP_SERVIDOR?.trim();
  if (definida) return definida;
  for (const lista of Object.values(networkInterfaces())) {
    for (const i of lista ?? []) {
      if (i.family === "IPv4" && !i.internal && /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(i.address)) return i.address;
    }
  }
  return "IP-DEL-SERVIDOR";
}

export function rutaRed(ip: string, recurso: string): string {
  return `\\\\${ip}\\${recurso}`;
}

/** Nombre del recurso y del usuario, únicos: «escaner-ventanilla», «escaner-ventanilla-2»… */
export async function recursoLibre(nombre: string, excluirId?: string): Promise<string> {
  const base = `${PREFIJO_RECURSO}${slug(nombre) || "equipo"}`;
  for (let n = 1; n < 100; n++) {
    const candidato = n === 1 ? base : `${base}-${n}`;
    const otro = await db.carpetaDigitalizacion.findFirst({ where: { recurso: candidato, ...(excluirId ? { id: { not: excluirId } } : {}) }, select: { id: true } });
    if (!otro) return candidato;
  }
  throw new Error("No se encontró un nombre libre para el recurso compartido.");
}

export function validarEquipo(entrada: { nombre: string; responsableId: string; ipEscaner: string }) {
  const nombre = entrada.nombre.trim();
  if (nombre.length < 2) throw new Error("Escriba un nombre para el escáner (por ejemplo, «Ventanilla» o «Archivo central»).");
  if (!entrada.responsableId) throw new Error("Elija el responsable a cuyo nombre quedan los documentos.");
  return { nombre, responsableId: entrada.responsableId, ipEscaner: normalizarIps(entrada.ipEscaner) || null };
}

/** Datos nuevos de un equipo: carpeta en el NAS, recurso, usuario y contraseña. */
export async function prepararEquipo(nombre: string) {
  const recurso = await recursoLibre(nombre);
  const raiz = await raizEscaneres();
  return {
    recurso,
    usuarioRed: recurso,
    ruta: path.join(raiz, recurso.slice(PREFIJO_RECURSO.length)),
    claveRedCifrada: cifrarSecreto(generarClave()),
    estadoRed: "PENDIENTE",
    redError: null,
  };
}

export function claveDe(carpeta: { claveRedCifrada: string | null }): string | null {
  if (!carpeta.claveRedCifrada) return null;
  try {
    return descifrarSecreto(carpeta.claveRedCifrada);
  } catch {
    return null;
  }
}

export type RecursoRed = { id: string; recurso: string; ruta: string; usuario: string; clave: string; hosts: string };

/** Lo que el servicio del servidor necesita para aplicar los recursos (solo en el servidor, con CRON_SECRET). */
export async function configuracionParaServidor() {
  const raiz = await raizEscaneres();
  const carpetas = await db.carpetaDigitalizacion.findMany({ where: { activo: true, recurso: { not: null } }, orderBy: { creadoEn: "asc" } });
  const recursos: RecursoRed[] = [];
  for (const c of carpetas) {
    const clave = claveDe(c);
    if (!c.recurso || !c.usuarioRed || !clave) continue;
    recursos.push({ id: c.id, recurso: c.recurso, ruta: c.ruta, usuario: c.usuarioRed, clave, hosts: c.ipEscaner || REDES_LOCALES });
  }
  return { raiz, usuarioPlataforma: process.env.ESCANER_USUARIO_PLATAFORMA?.trim() || "tramites", recursos };
}

/** Resultado que informa el servicio del servidor después de aplicar. */
export async function registrarAplicacion(resultados: { id: string; ok: boolean; error?: string | null }[]) {
  const ahora = new Date();
  for (const r of resultados) {
    await db.carpetaDigitalizacion
      .update({
        where: { id: r.id },
        data: r.ok ? { estadoRed: "APLICADO", redAplicadaEn: ahora, redError: null } : { estadoRed: "ERROR", redError: (r.error ?? "Error desconocido").slice(0, 1000) },
      })
      .catch(() => {});
  }
}
