"use client";

import { useEffect } from "react";

/** Con más columnas (calendarios, matrices de color) la tabla se deja como está. */
const MAX_COLUMNAS = 9;

const texto = (e: Element) => [...e.childNodes].map((n) => n.textContent?.trim()).filter(Boolean).join(" ");

function marcar() {
  for (const tabla of document.querySelectorAll<HTMLTableElement>(".red-monitoreo table:not([data-ancha])")) {
    const titulos = tabla.tHead?.rows.length === 1 ? [...tabla.tHead.rows[0].cells] : [];
    const filas = [...tabla.tBodies, ...(tabla.tFoot ? [tabla.tFoot] : [])].flatMap((b) => [...b.rows]);
    const sirve = titulos.length > 2 && titulos.length <= MAX_COLUMNAS && filas.length > 0 && filas.every((f) => f.cells.length === titulos.length && [...f.cells].every((c) => c.colSpan === 1 && c.rowSpan === 1));
    if (!sirve) {
      delete tabla.dataset.apilada;
      continue;
    }
    // Con muchas columnas los valores son cortos (años, parámetros): caben tres por renglón.
    tabla.dataset.apilada = titulos.length > 5 ? "3" : "2";
    const nombres = titulos.map(texto);
    for (const f of filas) [...f.cells].forEach((c, i) => c.dataset.titulo !== nombres[i] && (c.dataset.titulo = nombres[i]));
  }
}

/** En el celular una tabla ancha perdía columnas a la derecha: cada celda recibe el título de su columna y globals.css pone cada fila como una ficha. */
export function TablasMovil() {
  useEffect(() => {
    let cuadro = 0;
    const pedir = () => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(marcar);
    };
    pedir();
    const observador = new MutationObserver(pedir);
    observador.observe(document.querySelector(".red-monitoreo") ?? document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(cuadro);
      observador.disconnect();
    };
  }, []);
  return null;
}
