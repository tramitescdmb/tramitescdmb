import { imagenDeLinea, lineaImagen, RE_RUTA_IMAGEN_MEMORANDO, segmentosTexto, type SegmentoTexto } from "@/lib/memorandos-formato";

/**
 * Conversión entre el formato del cuerpo del memorando (texto con **negrilla**, ++subrayado++, filas
 * | a | b | e imágenes del módulo; ver memorandos-formato.ts) y el HTML del editor visual. El editor solo
 * se usa para escribir: lo que se guarda y se firma es siempre el texto, así que ninguna etiqueta,
 * estilo ni dirección externa que llegue al editor (por ejemplo, al pegar) pasa al memorando.
 */

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function htmlEnLinea(segmentos: SegmentoTexto[]): string {
  return segmentos
    .map((s) => {
      let h = escapar(s.texto);
      if (s.subrayado) h = `<u>${h}</u>`;
      if (s.negrilla) h = `<b>${h}</b>`;
      return h;
    })
    .join("");
}

const esFilaTabla = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const esSeparadorTabla = (l: string) => /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(l);

export const CLASE_TABLA_EDITOR = "tabla-memorando";

export function htmlTabla(filas: string[][]): string {
  const n = Math.max(1, ...filas.map((f) => f.length));
  const cuerpo = filas.map((f) => `<tr>${Array.from({ length: n }, (_, k) => `<td>${f[k] ?? ""}</td>`).join("")}</tr>`).join("");
  return `<table class="${CLASE_TABLA_EDITOR}"><tbody>${cuerpo}</tbody></table>`;
}

/** Texto del cuerpo → HTML para cargar en el editor (renglón por renglón, como se ve en el memorando). */
export function markupAHtml(texto: string): string {
  const lineas = (texto ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let tabla: string[][] = [];
  const cerrarTabla = () => {
    if (tabla.length) out.push(htmlTabla(tabla));
    tabla = [];
  };
  for (const l of lineas) {
    if (esFilaTabla(l) && !imagenDeLinea(l)) {
      if (!esSeparadorTabla(l)) tabla.push(l.trim().slice(1, -1).split("|").map((c) => htmlEnLinea(segmentosTexto(c.trim())) || "<br>"));
      continue;
    }
    cerrarTabla();
    const img = imagenDeLinea(l);
    if (img) out.push(`<div><img src="${escapar(img)}" alt="Imagen del memorando"></div>`);
    else out.push(l.trim() ? `<div>${htmlEnLinea(segmentosTexto(l))}</div>` : "<div><br></div>");
  }
  cerrarTabla();
  // Deja un renglón para seguir escribiendo después de una tabla o una imagen al final.
  const ultimo = out[out.length - 1];
  if (ultimo && (ultimo.startsWith("<table") || ultimo.includes("<img"))) out.push("<div><br></div>");
  return out.join("");
}

/** Lo mínimo del DOM que se lee (para poder probarlo sin navegador). */
export type NodoEditor = {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<NodoEditor>;
  getAttribute?: (nombre: string) => string | null;
  style?: { fontWeight?: string; textDecoration?: string; textDecorationLine?: string };
};

type Corrida = { texto: string; negrilla: boolean; subrayado: boolean };
type Formato = { negrilla: boolean; subrayado: boolean };

const BLOQUES = new Set(["DIV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "UL", "OL", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE", "HEADER", "FOOTER"]);
const IGNORAR = new Set(["SCRIPT", "STYLE", "TEMPLATE", "IFRAME", "OBJECT", "EMBED", "SVG", "CANVAS", "VIDEO", "AUDIO", "COLGROUP", "HEAD", "META", "LINK", "TITLE"]);

function formatoDe(n: NodoEditor, f: Formato): Formato {
  const nombre = n.nodeName.toUpperCase();
  const peso = n.style?.fontWeight ?? "";
  const deco = `${n.style?.textDecoration ?? ""} ${n.style?.textDecorationLine ?? ""}`;
  return {
    negrilla: f.negrilla || nombre === "B" || nombre === "STRONG" || peso === "bold" || peso === "bolder" || Number(peso) >= 600,
    subrayado: f.subrayado || nombre === "U" || /underline/.test(deco),
  };
}

const limpiarTexto = (t: string) => t.replace(/[   \t]/g, " ").replace(/[​-‍﻿]/g, "").replace(/[\r\n]+/g, " ");

/** Corridas con formato → texto con marcas (las corridas vecinas con el mismo formato se unen). */
export function corridasAMarkup(corridas: Corrida[]): string {
  const unidas: Corrida[] = [];
  for (const c of corridas) {
    if (!c.texto) continue;
    const prev = unidas[unidas.length - 1];
    if (prev && prev.negrilla === c.negrilla && prev.subrayado === c.subrayado) prev.texto += c.texto;
    else unidas.push({ ...c });
  }
  return unidas
    .map((c) => {
      // Las marcas no pueden abrir ni cerrar sobre espacios: se dejan por fuera.
      const m = /^(\s*)(.*?)(\s*)$/.exec(c.texto)!;
      if (!m[2]) return c.texto;
      let t = m[2];
      if (c.subrayado) t = `++${t}++`;
      if (c.negrilla) t = `**${t}**`;
      return `${m[1]}${t}${m[3]}`;
    })
    .join("");
}

function textoEnLinea(n: NodoEditor, f: Formato, out: Corrida[]) {
  if (n.nodeType === 3) {
    out.push({ texto: limpiarTexto(n.textContent ?? ""), ...f });
    return;
  }
  if (n.nodeType !== 1) return;
  const nombre = n.nodeName.toUpperCase();
  if (IGNORAR.has(nombre) || nombre === "IMG") return;
  if (nombre === "BR") {
    out.push({ texto: " ", ...f });
    return;
  }
  const g = formatoDe(n, f);
  for (const h of Array.from(n.childNodes)) textoEnLinea(h, g, out);
}

/** HTML del editor → texto del cuerpo (lo que se guarda y se firma). */
export function htmlAMarkup(raiz: NodoEditor): string {
  const lineas: string[] = [];
  let actual: Corrida[] = [];
  let pendiente = false;
  let ultimaFueTabla = false;
  const cerrarLinea = () => {
    if (pendiente) {
      lineas.push(corridasAMarkup(actual).trimEnd());
      ultimaFueTabla = false;
    }
    actual = [];
    pendiente = false;
  };
  const recorrer = (n: NodoEditor, f: Formato) => {
    if (n.nodeType === 3) {
      const t = limpiarTexto(n.textContent ?? "");
      if (t) {
        actual.push({ texto: t, ...f });
        pendiente = true;
      }
      return;
    }
    if (n.nodeType !== 1) return;
    const nombre = n.nodeName.toUpperCase();
    if (IGNORAR.has(nombre)) return;
    if (nombre === "BR") {
      pendiente = true;
      cerrarLinea();
      return;
    }
    if (nombre === "IMG") {
      cerrarLinea();
      const src = (n.getAttribute?.("src") ?? "").replace(/^https?:\/\/[^/]+/, "");
      if (RE_RUTA_IMAGEN_MEMORANDO.test(src)) {
        lineas.push(lineaImagen(src));
        ultimaFueTabla = false;
      }
      return;
    }
    if (nombre === "TABLE") {
      cerrarLinea();
      const filas: string[] = [];
      const juntarFilas = (m: NodoEditor) => {
        for (const h of Array.from(m.childNodes)) {
          if (h.nodeType !== 1) continue;
          const hn = h.nodeName.toUpperCase();
          if (hn === "TR") {
            const celdas = Array.from(h.childNodes)
              .filter((c) => c.nodeType === 1 && ["TD", "TH"].includes(c.nodeName.toUpperCase()))
              .map((c) => {
                const corridas: Corrida[] = [];
                textoEnLinea(c, formatoDe(c, { negrilla: false, subrayado: false }), corridas);
                return corridasAMarkup(corridas).replace(/\|/g, "/").replace(/\s+/g, " ").trim();
              });
            if (celdas.length) filas.push(`| ${celdas.map((c) => c || " ").join(" | ")} |`);
          } else if (["TBODY", "THEAD", "TFOOT"].includes(hn)) juntarFilas(h);
        }
      };
      juntarFilas(n);
      if (filas.length) {
        // Dos tablas seguidas se separan con un renglón en blanco (si no, se unirían en una).
        if (ultimaFueTabla) lineas.push("");
        lineas.push(...filas);
        ultimaFueTabla = true;
      }
      return;
    }
    const bloque = BLOQUES.has(nombre);
    if (bloque) cerrarLinea();
    const g = formatoDe(n, f);
    for (const h of Array.from(n.childNodes)) recorrer(h, g);
    if (bloque) cerrarLinea();
  };
  for (const h of Array.from(raiz.childNodes)) recorrer(h, { negrilla: false, subrayado: false });
  cerrarLinea();
  // Sin renglones vacíos sobrantes al final.
  while (lineas.length && !lineas[lineas.length - 1]!.trim()) lineas.pop();
  return lineas.join("\n");
}
