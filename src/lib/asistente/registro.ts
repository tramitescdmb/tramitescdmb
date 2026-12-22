/**
 * Registro anónimo de las preguntas que el asistente de ayuda no supo responder (o cuya respuesta no
 * le sirvió a la persona). Sirve solo para mejorar las guías.
 *
 * - No guarda quién preguntó (ni usuario, ni IP, ni navegador): solo la pregunta sin números largos ni
 *   correos, el módulo donde estaba la persona, el motivo y la fecha.
 * - Va a archivos JSONL por mes en el servidor (`ASISTENTE_REGISTRO_DIR`, por defecto `.asistente/`
 *   dentro de la aplicación). No usa la base de datos, así que no cambia el esquema.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { anonimizar, normalizar } from "@/lib/asistente/texto";
import type { ModuloAyuda } from "@/lib/asistente/guias";

export type MotivoRegistro = "sin-respuesta" | "no-sirvio";
export type EntradaRegistro = { fecha: string; pregunta: string; modulo: ModuloAyuda; motivo: MotivoRegistro; guia?: string };

const MAX_BYTES_MES = 5 * 1024 * 1024;

export function carpetaRegistro(): string {
  return process.env.ASISTENTE_REGISTRO_DIR?.trim() || path.join(process.cwd(), ".asistente");
}

function archivoDelMes(fecha: Date): string {
  const mes = `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`;
  return path.join(carpetaRegistro(), `preguntas-${mes}.jsonl`);
}

/** Prepara la entrada que se guarda (sin datos personales). Devuelve null si no queda nada útil. */
export function prepararEntrada(datos: { pregunta: unknown; modulo: unknown; motivo: unknown; guia?: unknown }, modulosValidos: readonly string[]): EntradaRegistro | null {
  if (typeof datos.pregunta !== "string") return null;
  const pregunta = anonimizar(datos.pregunta);
  if (normalizar(pregunta).length < 3) return null;
  const modulo = (typeof datos.modulo === "string" && modulosValidos.includes(datos.modulo) ? datos.modulo : "GENERAL") as ModuloAyuda;
  const motivo: MotivoRegistro = datos.motivo === "no-sirvio" ? "no-sirvio" : "sin-respuesta";
  const guia = typeof datos.guia === "string" && /^[a-z0-9-]{1,60}$/.test(datos.guia) ? datos.guia : undefined;
  return { fecha: new Date().toISOString(), pregunta, modulo, motivo, ...(guia ? { guia } : {}) };
}

export async function guardarEntrada(e: EntradaRegistro): Promise<void> {
  const archivo = archivoDelMes(new Date(e.fecha));
  await fs.mkdir(path.dirname(archivo), { recursive: true, mode: 0o700 });
  const tam = await fs.stat(archivo).then((s) => s.size).catch(() => 0);
  if (tam > MAX_BYTES_MES) return; // tope de seguridad: no llenar el disco
  await fs.appendFile(archivo, JSON.stringify(e) + "\n", { encoding: "utf8", mode: 0o600 });
}

export type PreguntaAgrupada = { pregunta: string; veces: number; ultima: string; modulos: ModuloAyuda[]; noSirvio: number; guias: string[] };

/** Agrupa las preguntas registradas en los últimos `meses` meses, de la más repetida a la menos. */
export async function leerAgrupadas(meses = 3): Promise<{ grupos: PreguntaAgrupada[]; total: number }> {
  const hoy = new Date();
  const grupos = new Map<string, PreguntaAgrupada>();
  let total = 0;
  for (let i = 0; i < meses; i++) {
    const f = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1));
    const contenido = await fs.readFile(archivoDelMes(f), "utf8").catch(() => "");
    for (const linea of contenido.split("\n")) {
      if (!linea.trim()) continue;
      let e: EntradaRegistro;
      try {
        e = JSON.parse(linea);
      } catch {
        continue;
      }
      total++;
      const clave = normalizar(e.pregunta);
      const g = grupos.get(clave) ?? { pregunta: e.pregunta, veces: 0, ultima: e.fecha, modulos: [], noSirvio: 0, guias: [] };
      g.veces++;
      if (e.fecha > g.ultima) g.ultima = e.fecha;
      if (!g.modulos.includes(e.modulo)) g.modulos.push(e.modulo);
      if (e.motivo === "no-sirvio") g.noSirvio++;
      if (e.guia && !g.guias.includes(e.guia)) g.guias.push(e.guia);
      grupos.set(clave, g);
    }
  }
  return { grupos: [...grupos.values()].sort((a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima)), total };
}
