/**
 * Catálogo de educación del Ministerio de Educación Nacional (copia en data/educacion, de datos.gov.co): colegios (DUE),
 * instituciones y programas de educación superior (SNIES). Lo usa la educación formal del oferente en GECON para buscar
 * la institución y el programa según el nivel (23-dic-2026). La copia la actualiza scripts/catalogo-educacion.mjs, que
 * corre cada mes como tarea automática.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { NivelFormal } from "@/lib/gecon-registros-hv";

export type Colegio = { c: string; n: string; m: string; d: string };
/** a: 1 si está activa en el SNIES (las que ya cerraron siguen en la lista: hay quienes se graduaron allí). */
export type Institucion = { c: string; n: string; m: string; a: 0 | 1 };
/** Programa del SNIES por el título que otorga (n) y su núcleo básico de conocimiento (b). */
export type Programa = { i: string; n: string; v: Exclude<NivelFormal, "BACHILLER">; a: 0 | 1; b: string };

export type Opcion = { codigo: string; nombre: string; detalle: string };

const cache = new Map<string, unknown[]>();
function leer<T>(archivo: string): T[] {
  if (!cache.has(archivo)) {
    try {
      cache.set(archivo, JSON.parse(readFileSync(path.join(process.cwd(), "data", "educacion", archivo), "utf8")));
    } catch {
      // Sin la copia (p. ej. en desarrollo) el buscador no sugiere nada y se escribe a mano.
      cache.set(archivo, []);
    }
  }
  return cache.get(archivo) as T[];
}

const normal = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Coincide si cada palabra buscada está en el texto (en cualquier orden): «univ industrial santander» encuentra la UIS. */
function coincide(texto: string, palabras: readonly string[]): boolean {
  const t = ` ${normal(texto)} `;
  return palabras.every((p) => t.includes(` ${p}`));
}

/** Busca en una lista; primero lo que empieza por lo escrito, luego lo activo y por nombre. Máximo `limite`. */
export function buscarEn<T extends { n: string }>(lista: readonly T[], q: string, texto: (x: T) => string, limite = 20, peso: (x: T) => number = () => 0): T[] {
  const palabras = normal(q).split(" ").filter((p) => p.length > 0);
  if (palabras.length === 0) return [];
  const inicio = palabras.join(" ");
  return lista
    .filter((x) => coincide(texto(x), palabras))
    .map((x) => ({ x, empieza: normal(x.n).startsWith(inicio) ? 0 : 1, peso: peso(x) }))
    .sort((a, b) => a.empieza - b.empieza || a.peso - b.peso || a.x.n.localeCompare(b.x.n, "es"))
    .slice(0, limite)
    .map((r) => r.x);
}

/** Bachiller: colegios por nombre o municipio. Superior: instituciones del SNIES que tienen programas de ese nivel. */
export function buscarInstituciones(nivel: NivelFormal, q: string): Opcion[] {
  if (nivel === "BACHILLER") {
    // El DUE trae colegios con el mismo nombre en el mismo municipio (sedes, cambios de código): se muestra uno.
    const vistos = new Set<string>();
    return buscarEn(leer<Colegio>("colegios.json"), q, (c) => `${c.n} ${c.m} ${c.d}`, 60)
      .filter((c) => {
        const clave = `${normal(c.n)}|${normal(c.m)}`;
        if (vistos.has(clave)) return false;
        vistos.add(clave);
        return true;
      })
      .slice(0, 20)
      .map((c) => ({ codigo: c.c, nombre: c.n, detalle: `${c.m}, ${c.d}` }));
  }
  const conNivel = new Set(leer<Programa>("programas.json").filter((p) => p.v === nivel).map((p) => p.i));
  const lista = leer<Institucion>("instituciones.json").filter((i) => conNivel.has(i.c));
  return buscarEn(lista, q, (i) => `${i.n} ${i.m}`, 20, (i) => 1 - i.a).map((i) => ({ codigo: i.c, nombre: i.n, detalle: `${i.m}${i.a ? "" : " · ya no está activa"}` }));
}

/** Los títulos que otorga esa institución en ese nivel (activos primero); con `q`, los que lo contienen. */
export function buscarProgramas(nivel: NivelFormal, codigoInstitucion: string, q: string): Opcion[] {
  if (nivel === "BACHILLER" || !codigoInstitucion) return [];
  const lista = leer<Programa>("programas.json").filter((p) => p.i === codigoInstitucion && p.v === nivel);
  const encontrados = q.trim() ? buscarEn(lista, q, (p) => p.n, 30, (p) => 1 - p.a) : [...lista].sort((a, b) => b.a - a.a || a.n.localeCompare(b.n, "es")).slice(0, 30);
  // El SNIES no publica un código de programa confiable: queda el título como lo escribe el MEN, sin código.
  return encontrados.map((p) => ({ codigo: "", nombre: p.n, detalle: `${p.b ? `${p.b} · ` : ""}${p.a ? "programa activo" : "programa inactivo en el SNIES"}` }));
}

export function fechaDelCatalogo(): string | null {
  try {
    return (JSON.parse(readFileSync(path.join(process.cwd(), "data", "educacion", "fuente.json"), "utf8")) as { actualizado?: string }).actualizado ?? null;
  } catch {
    return null;
  }
}
