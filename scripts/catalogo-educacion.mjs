#!/usr/bin/env node
/**
 * Actualiza la copia del SIC de los listados oficiales del Ministerio de Educación Nacional (datos.gov.co) que usa GECON
 * para buscar la institución y el programa de la educación formal del oferente (23-dic-2026):
 *
 *   - MEN_PROGRAMAS_DE_EDUCACIÓN_SUPERIOR (SNIES, upr9-nkiz): instituciones y programas, activos e inactivos. Del
 *     programa se toma el título que otorga (nombretituloobtenido) y su núcleo básico de conocimiento: en la versión
 *     publicada (14-ene-2025) la columna nombreprograma trae el departamento, no el nombre del programa.
 *   - MEN_INSTITUCIONES EDUCACIÓN SUPERIOR (SNIES, n5yy-8nav): municipio y carácter de las instituciones activas.
 *   - MEN_ESTABLECIMIENTOS_EDUCATIVOS_PREESCOLAR_BÁSICA_Y_MEDIA (DUE, cfw5-qzt5): colegios de todos los años.
 *
 * Escribe data/educacion/{instituciones,programas,colegios}.json y data/educacion/fuente.json. Lo corre cada mes la tarea
 * de GitHub Actions «Catálogo de educación (MEN)», que abre un PR si algo cambió; también se puede correr a mano:
 *
 *   node scripts/catalogo-educacion.mjs
 *
 * Solo lee datos abiertos; no usa credenciales.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://www.datos.gov.co/resource";
const DESTINO = path.join(process.cwd(), "data", "educacion");
const LIMITE = 50000;

async function consulta(id, soql) {
  const filas = [];
  for (let offset = 0; ; offset += LIMITE) {
    const url = `${BASE}/${id}.json?${new URLSearchParams({ ...soql, $limit: String(LIMITE), $offset: String(offset) })}`;
    let res;
    for (let intento = 1; ; intento++) {
      res = await fetch(url, { headers: { Accept: "application/json" } });
      if (res.ok || intento === 3) break;
      await new Promise((r) => setTimeout(r, 2000 * intento));
    }
    if (!res.ok) throw new Error(`${id}: HTTP ${res.status} ${await res.text().catch(() => "")}`);
    const lote = await res.json();
    for (const f of lote) filas.push(f); // sin «...»: 50.000 argumentos desbordan la pila
    if (lote.length < LIMITE) return filas;
  }
}

/** Nombres como los publica el MEN pero sin espacios de más. */
const limpio = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const titulo = (t) =>
  limpio(t)
    .toLowerCase()
    .replace(/(^|[\s(/.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/\b(De|Del|La|Las|Los|El|Y|E|En|Para|Por|A)\b/g, (p) => p.toLowerCase())
    .replace(/^./, (c) => c.toUpperCase());

const sinTildes = (t) => t.normalize("NFD").replace(/\p{M}/gu, "");
const tildes = (t) => t.normalize("NFD").length - sinTildes(t).length;

/** Nivel del SNIES → nivel de GECON (gecon-registros-hv.ts). */
const NIVEL = {
  "formación técnica profesional": "TECNICO",
  "tecnológica": "TECNOLOGO",
  universitaria: "PROFESIONAL",
  "especialización técnico profesional": "ESPECIALIZACION",
  "especialización tecnológica": "ESPECIALIZACION",
  "especialización universitaria": "ESPECIALIZACION",
  "especialización médico quirúrgica": "ESPECIALIZACION",
  maestría: "MAESTRIA",
  doctorado: "DOCTORADO",
};

async function main() {
  const [programas, ies, anios] = await Promise.all([
    consulta("upr9-nkiz", {
      $select: "codigoinstitucion,nombreinstitucion,nombremunicipioinstitucion,nombretituloobtenido,nombrenbc,nombrenivelformacion,nombreestadoprograma",
    }),
    consulta("n5yy-8nav", { $select: "c_digo_instituci_n,nombre_instituci_n,municipio_domicilio" }),
    consulta("cfw5-qzt5", { $select: "a_o", $group: "a_o" }),
  ]);
  // El DUE trae una fila por establecimiento y año (algunos años, repetida por sede): se pide año por año, sin repetidos,
  // del más reciente al más antiguo, y cada código DANE queda con su nombre más reciente.
  const colegios = [];
  for (const { a_o } of [...anios].sort((a, b) => Number(b.a_o) - Number(a.a_o))) {
    if (!a_o) continue;
    const filas = await consulta("cfw5-qzt5", {
      $select: "codigo_dane,nombre_establecimiento,municipio,departamento",
      $group: "codigo_dane,nombre_establecimiento,municipio,departamento",
      $where: `a_o = '${String(a_o).replace(/[^0-9]/g, "")}'`,
    });
    for (const f of filas) colegios.push({ ...f, anio: a_o });
  }

  // Instituciones: las del listado de activas y las que aparecen en los programas (también las que ya cerraron).
  const instituciones = new Map();
  for (const i of ies) {
    const codigo = limpio(i.c_digo_instituci_n);
    if (codigo) instituciones.set(codigo, { c: codigo, n: limpio(i.nombre_instituci_n), m: titulo(i.municipio_domicilio), a: 1 });
  }
  for (const p of programas) {
    const codigo = limpio(p.codigoinstitucion);
    if (codigo && !instituciones.has(codigo)) instituciones.set(codigo, { c: codigo, n: limpio(p.nombreinstitucion), m: titulo(p.nombremunicipioinstitucion), a: 0 });
  }

  // Programas: uno por institución, título y nivel (el SNIES repite el programa por municipio y metodología de oferta).
  const vistos = new Map();
  for (const p of programas) {
    const nivel = NIVEL[limpio(p.nombrenivelformacion).toLowerCase()];
    const nombre = limpio(p.nombretituloobtenido);
    const institucion = limpio(p.codigoinstitucion);
    if (!nivel || !nombre || nombre === "NA" || !institucion) continue;
    // El mismo título aparece con y sin tildes («ADMINISTRACION» / «ADMINISTRACIÓN»): uno solo, el que tiene tildes.
    const clave = `${institucion}|${nivel}|${sinTildes(nombre).toUpperCase()}`;
    const activo = limpio(p.nombreestadoprograma).toLowerCase() === "activo" ? 1 : 0;
    const previo = vistos.get(clave);
    if (!previo) vistos.set(clave, { i: institucion, n: nombre, v: nivel, a: activo, b: limpio(p.nombrenbc) });
    else {
      if (activo) previo.a = 1;
      if (tildes(nombre) > tildes(previo.n)) previo.n = nombre;
    }
  }

  // Colegios: uno por código DANE, con el nombre más reciente.
  const porDane = new Map();
  for (const c of colegios) {
    const codigo = limpio(c.codigo_dane);
    const nombre = limpio(c.nombre_establecimiento);
    if (!codigo || !nombre) continue;
    const anio = Number(c.anio) || 0;
    const previo = porDane.get(codigo);
    if (!previo || anio > previo.anio) porDane.set(codigo, { anio, fila: { c: codigo, n: nombre, m: titulo(c.municipio), d: titulo(c.departamento) } });
  }

  const ordenar = (a, b) => a.n.localeCompare(b.n, "es");
  const listaInstituciones = [...instituciones.values()].sort(ordenar);
  const listaProgramas = [...vistos.values()].sort((a, b) => a.i.localeCompare(b.i) || ordenar(a, b));
  const listaColegios = [...porDane.values()].map((x) => x.fila).sort(ordenar);
  if (listaInstituciones.length < 200 || listaProgramas.length < 10000 || listaColegios.length < 10000) {
    throw new Error(`Muy pocos datos: ${listaInstituciones.length} instituciones, ${listaProgramas.length} programas, ${listaColegios.length} colegios. No se reemplaza la copia.`);
  }

  await mkdir(DESTINO, { recursive: true });
  const escribir = (archivo, datos) => writeFile(path.join(DESTINO, archivo), `${JSON.stringify(datos)}\n`);
  await escribir("instituciones.json", listaInstituciones);
  await escribir("programas.json", listaProgramas);
  await escribir("colegios.json", listaColegios);
  const fuente = {
    descripcion: "Copia de los listados del Ministerio de Educación Nacional en datos.gov.co. La actualiza scripts/catalogo-educacion.mjs.",
    conjuntos: {
      programas: "https://www.datos.gov.co/resource/upr9-nkiz (SNIES)",
      instituciones: "https://www.datos.gov.co/resource/n5yy-8nav (SNIES)",
      colegios: "https://www.datos.gov.co/resource/cfw5-qzt5 (DUE)",
    },
    totales: { instituciones: listaInstituciones.length, programas: listaProgramas.length, colegios: listaColegios.length },
  };
  // La fecha solo cambia si cambiaron los datos: así la tarea mensual no abre un PR vacío.
  const anterior = await readFile(path.join(DESTINO, "fuente.json"), "utf8").then(JSON.parse).catch(() => null);
  const igual = anterior && JSON.stringify(anterior.totales) === JSON.stringify(fuente.totales);
  await escribir("fuente.json", { ...fuente, actualizado: igual && anterior.actualizado ? anterior.actualizado : new Date().toISOString().slice(0, 10) });
  console.log(`Catálogo de educación: ${listaInstituciones.length} instituciones, ${listaProgramas.length} programas, ${listaColegios.length} colegios.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
