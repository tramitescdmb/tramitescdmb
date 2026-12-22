"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, Underline, ImagePlus, Table, Rows3, Columns3, Loader2, Trash2 } from "lucide-react";
import { htmlAMarkup, htmlTabla, markupAHtml, type NodoEditor } from "@/lib/editor-memorando";
import { MENSAJE_IMAGEN_GRANDE, TAMANO_MAXIMO_IMAGEN_MEMORANDO } from "@/lib/memorandos-imagenes";

/**
 * Editor visual muy básico del cuerpo del memorando: negrilla, subrayado, imágenes (PNG o JPG de hasta
 * 1 MB, guardadas en el NAS) y tablas. Lo que entrega (onChange) es el texto con marcas que se guarda y
 * se firma; al pegar solo entra el texto, sin estilos ni etiquetas de otro programa.
 */
export function EditorCuerpoMemorando({ valor, onChange, placeholder }: { valor: string; onChange: (texto: string) => void; placeholder?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | null>(null);
  const archivoRef = useRef<HTMLInputElement>(null);
  const [enTabla, setEnTabla] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activo, setActivo] = useState({ negrilla: false, subrayado: false });

  // Carga el texto en el editor al inicio y cuando cambia desde fuera (p. ej. al cargar una plantilla).
  useEffect(() => {
    if (!ref.current || valor === ultimo.current) return;
    ref.current.innerHTML = markupAHtml(valor);
    ultimo.current = valor;
  }, [valor]);

  useEffect(() => {
    const alCambiarSeleccion = () => {
      const sel = document.getSelection();
      const nodo = sel?.anchorNode ?? null;
      const dentro = Boolean(ref.current && nodo && ref.current.contains(nodo));
      setEnTabla(dentro && Boolean(celdaActual()));
      if (dentro) {
        try {
          setActivo({ negrilla: document.queryCommandState("bold"), subrayado: document.queryCommandState("underline") });
        } catch {
          /* navegador sin queryCommandState */
        }
      }
    };
    document.addEventListener("selectionchange", alCambiarSeleccion);
    return () => document.removeEventListener("selectionchange", alCambiarSeleccion);
  }, []);

  function emitir() {
    if (!ref.current) return;
    const texto = htmlAMarkup(ref.current as unknown as NodoEditor);
    ultimo.current = texto;
    onChange(texto);
  }

  function comando(nombre: string, valorCmd?: string) {
    ref.current?.focus();
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch {
      /* sin soporte: no importa */
    }
    document.execCommand(nombre, false, valorCmd);
    emitir();
  }

  function celdaActual(): HTMLTableCellElement | null {
    const nodo = document.getSelection()?.anchorNode ?? null;
    const el = nodo ? (nodo.nodeType === 1 ? (nodo as Element) : nodo.parentElement) : null;
    const celda = el?.closest("td, th") as HTMLTableCellElement | null;
    return celda && ref.current?.contains(celda) ? celda : null;
  }

  function insertarTabla() {
    comando("insertHTML", `${htmlTabla([["<b>Columna 1</b>", "<b>Columna 2</b>"], ["<br>", "<br>"]])}<div><br></div>`);
  }

  function cambiarTabla(accion: "fila" | "columna" | "quitarFila" | "quitarColumna") {
    const celda = celdaActual();
    const fila = celda?.parentElement as HTMLTableRowElement | null;
    const tabla = celda?.closest("table");
    if (!celda || !fila || !tabla) return;
    const indice = celda.cellIndex;
    const filas = Array.from(tabla.rows);
    if (accion === "fila") {
      const nueva = fila.cloneNode(false) as HTMLTableRowElement;
      for (let k = 0; k < fila.cells.length; k++) nueva.insertCell().innerHTML = "<br>";
      fila.after(nueva);
    } else if (accion === "columna") {
      for (const f of filas) {
        const c = f.insertCell(Math.min(indice + 1, f.cells.length));
        c.innerHTML = "<br>";
      }
    } else if (accion === "quitarFila") {
      if (filas.length <= 1) tabla.remove();
      else fila.remove();
    } else {
      if (fila.cells.length <= 1) tabla.remove();
      else for (const f of filas) if (f.cells[indice]) f.deleteCell(indice);
    }
    setEnTabla(Boolean(celdaActual()));
    emitir();
  }

  async function subirImagen(archivo: File) {
    setError(null);
    if (!/^image\/(png|jpe?g)$/.test(archivo.type)) return setError("Solo se admiten imágenes PNG o JPG.");
    if (archivo.size > TAMANO_MAXIMO_IMAGEN_MEMORANDO) return setError(MENSAJE_IMAGEN_GRANDE);
    setSubiendo(true);
    try {
      const datos = new FormData();
      datos.append("imagen", archivo);
      const r = await fetch("/api/memorandos/imagenes", { method: "POST", body: datos });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "No se pudo subir la imagen.");
      comando("insertHTML", `<div><img src="${j.src}" alt="Imagen del memorando"></div><div><br></div>`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
    }
  }

  const boton = (activoBtn = false) =>
    `inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${activoBtn ? "bg-vivo-100 text-vivo-800" : "text-stone-700 hover:bg-stone-100"} disabled:opacity-50`;
  // onMouseDown con preventDefault: el clic en la barra no le quita el foco (ni la selección) al texto.
  const sinPerderFoco = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className="rounded-md border border-stone-200 focus-within:border-vivo-500 focus-within:ring-1 focus-within:ring-vivo-500">
      <div className="flex flex-wrap items-center gap-1 border-b border-stone-200 bg-stone-50 px-1.5 py-1" role="toolbar" aria-label="Formato del cuerpo">
        <button type="button" onMouseDown={sinPerderFoco} onClick={() => comando("bold")} className={boton(activo.negrilla)} title="Negrilla (Ctrl+B)" aria-pressed={activo.negrilla}>
          <Bold className="h-3.5 w-3.5" aria-hidden />
          Negrilla
        </button>
        <button type="button" onMouseDown={sinPerderFoco} onClick={() => comando("underline")} className={boton(activo.subrayado)} title="Subrayado (Ctrl+U)" aria-pressed={activo.subrayado}>
          <Underline className="h-3.5 w-3.5" aria-hidden />
          Subrayado
        </button>
        <button type="button" onMouseDown={sinPerderFoco} onClick={() => archivoRef.current?.click()} disabled={subiendo} className={boton()} title="Imagen PNG o JPG de hasta 1 MB">
          {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden />}
          Imagen
        </button>
        <button type="button" onMouseDown={sinPerderFoco} onClick={insertarTabla} className={boton()} title="Insertar una tabla (la primera fila es el encabezado)">
          <Table className="h-3.5 w-3.5" aria-hidden />
          Tabla
        </button>
        {enTabla && (
          <span className="flex flex-wrap items-center gap-1 border-l border-stone-200 pl-1">
            <button type="button" onMouseDown={sinPerderFoco} onClick={() => cambiarTabla("fila")} className={boton()}>
              <Rows3 className="h-3.5 w-3.5" aria-hidden />+ Fila
            </button>
            <button type="button" onMouseDown={sinPerderFoco} onClick={() => cambiarTabla("columna")} className={boton()}>
              <Columns3 className="h-3.5 w-3.5" aria-hidden />+ Columna
            </button>
            <button type="button" onMouseDown={sinPerderFoco} onClick={() => cambiarTabla("quitarFila")} className={`${boton()} text-red-700`}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Fila
            </button>
            <button type="button" onMouseDown={sinPerderFoco} onClick={() => cambiarTabla("quitarColumna")} className={`${boton()} text-red-700`}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Columna
            </button>
          </span>
        )}
        <input
          ref={archivoRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void subirImagen(f);
          }}
        />
      </div>
      {error && <p className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-xs text-red-700">{error}</p>}
      <div className="relative">
        {!valor.trim() && placeholder && <p className="pointer-events-none absolute left-3 top-2 text-sm text-stone-400">{placeholder}</p>}
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Cuerpo del memorando"
          onInput={emitir}
          onBlur={emitir}
          onKeyDown={(e) => {
            // Solo negrilla y subrayado: se bloquean cursiva y otros atajos de formato.
            if ((e.ctrlKey || e.metaKey) && ["i", "I"].includes(e.key)) e.preventDefault();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const img = Array.from(e.clipboardData.files).find((f) => /^image\/(png|jpe?g)$/.test(f.type));
            if (img) return void subirImagen(img);
            comando("insertText", e.clipboardData.getData("text/plain"));
          }}
          onDrop={(e) => {
            e.preventDefault();
            const img = Array.from(e.dataTransfer.files).find((f) => /^image\/(png|jpe?g)$/.test(f.type));
            if (img) void subirImagen(img);
          }}
          className="editor-memorando min-h-[18rem] px-3 py-2 text-sm leading-relaxed text-stone-900 focus:outline-none [&_img]:my-1 [&_img]:max-h-64 [&_img]:max-w-full [&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:min-w-[3rem] [&_td]:border [&_td]:border-stone-400 [&_td]:px-1.5 [&_td]:py-1 [&_th]:border [&_th]:border-stone-400 [&_tr:first-child]:font-bold"
        />
      </div>
    </div>
  );
}
