"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, ImagePlus, Italic, List, ListOrdered, Loader2, Trash2, Underline, type LucideIcon } from "lucide-react";
import { ANCHOS_IMAGEN, type Renglon, type Trozo } from "@/lib/red-monitoreo-panel";
import { IMAGEN_GRANDE, IMAGEN_OTRO_TIPO, MAX_IMAGEN, srcImagen } from "@/lib/red-monitoreo-panel-imagenes";
import { aplica, DATOS, FRASES, hayTexto, nombreMarca, numerar, valorMarca, type Marca, type Marcas } from "@/lib/red-monitoreo-panel-texto";
import type { ParametroPanel } from "@/lib/red-monitoreo-panel-datos";

const CAJA = "max-w-[80ch] text-sm leading-relaxed text-stone-800";
const TITULO = "text-lg font-semibold leading-snug text-stone-900";
/** Las seguidas quedan una al lado de la otra si caben. */
const FIGURA = "inline-block p-1 align-top print:break-inside-avoid";
const NOMBRE_ANCHO = { "33": "Pequeña", "50": "Mediana", "100": "Grande" } as const;
const SUBTITULO = "text-base font-semibold leading-snug text-stone-900";

export function TextoPanel({ renglones, marcas }: { renglones: Renglon[]; marcas: Marcas }) {
  const n = numerar(renglones);
  return (
    <div className={`${CAJA} space-y-1.5`}>
      {renglones.map((r, i) => {
        const dentro = r.trozos.map((t, k) => (
          <span key={k} className={`${t.negrita ? "font-semibold" : ""} ${t.cursiva ? "italic" : ""} ${t.subrayado ? "underline" : ""}`}>
            {t.dato ? valorMarca(t.dato, marcas) : t.texto}
          </span>
        ));
        if (r.imagen)
          return (
            <figure key={i} data-imagen={r.imagen} className={FIGURA} style={{ width: `${r.ancho ?? "50"}%` }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada: la sirve la API con la sesión */}
              <img src={srcImagen(r.imagen)} alt={r.pie ?? ""} className="w-full rounded" />
              {r.pie && <figcaption className="mt-1 text-xs text-stone-600">{r.pie}</figcaption>}
            </figure>
          );
        if (r.trozos.length === 0) return <div key={i} className="h-2" />;
        if (r.tipo === "titulo") return <h3 key={i} className={TITULO}>{dentro}</h3>;
        if (r.tipo === "subtitulo") return <h4 key={i} className={SUBTITULO}>{dentro}</h4>;
        if (r.tipo === "parrafo") return <p key={i}>{dentro}</p>;
        return (
          <p key={i} className="relative pl-6">
            <span className="absolute left-1">{r.tipo === "vineta" ? "•" : `${n[i]}.`}</span>
            {dentro}
          </p>
        );
      })}
    </div>
  );
}

// ── Editor ──────────────────────────────────────────────────────────────────

const ETIQUETA = { parrafo: "p", titulo: "h3", subtitulo: "h4", vineta: "li", numero: "li", imagen: "p" } as const;

function chip(dato: string, marcas: Marcas) {
  const s = document.createElement("span");
  s.contentEditable = "false";
  s.dataset.dato = dato;
  s.title = `Dato automático: ${nombreMarca(dato)}`;
  s.textContent = valorMarca(dato, marcas);
  return s;
}

function figura({ imagen, ancho = "50", pie = "" }: Pick<Renglon, "imagen" | "ancho" | "pie">) {
  const f = document.createElement("figure");
  f.contentEditable = "false";
  f.className = FIGURA;
  Object.assign(f.dataset, { imagen, ancho });
  f.style.width = `${ancho}%`;
  const img = Object.assign(document.createElement("img"), { src: srcImagen(imagen!), alt: pie, className: "w-full rounded", draggable: false });
  f.append(img, Object.assign(document.createElement("figcaption"), { textContent: pie, className: "mt-1 text-xs text-stone-600" }));
  return f;
}

function dibujar(caja: HTMLElement, renglones: Renglon[], marcas: Marcas) {
  caja.replaceChildren();
  for (const r of renglones) {
    if (r.imagen) {
      caja.append(figura(r));
      continue;
    }
    const el = document.createElement(ETIQUETA[r.tipo]);
    for (const t of r.trozos) {
      let nodo: Node = t.dato ? chip(t.dato, marcas) : document.createTextNode(t.texto ?? "");
      for (const [puesto, etiqueta] of [[t.negrita, "b"], [t.cursiva, "i"], [t.subrayado, "u"]] as const) {
        if (!puesto) continue;
        const envoltura = document.createElement(etiqueta);
        envoltura.append(nodo);
        nodo = envoltura;
      }
      el.append(nodo);
    }
    if (!el.hasChildNodes()) el.append(document.createElement("br"));
    const lista = r.tipo === "vineta" ? "UL" : r.tipo === "numero" ? "OL" : null;
    if (!lista) caja.append(el);
    else {
      if (caja.lastElementChild?.tagName !== lista) caja.append(document.createElement(lista));
      caja.lastElementChild!.append(el);
    }
  }
}

const BLOQUES = new Set(["P", "DIV", "H3", "H4", "LI", "UL", "OL"]);

/** Del editor solo salen renglones, formato y marcas: ninguna etiqueta ni estilo se guarda. */
function leer(caja: HTMLElement): Renglon[] {
  const renglones: Renglon[] = [];
  let actual: Renglon | null = null;
  const abrir = (tipo: Renglon["tipo"]) => renglones.push((actual = { tipo, trozos: [] }));
  const poner = (t: Trozo) => {
    if (!actual) abrir("parrafo");
    const previo = actual!.trozos.at(-1);
    if (previo?.texto !== undefined && t.texto !== undefined && previo.negrita === t.negrita && previo.cursiva === t.cursiva && previo.subrayado === t.subrayado) previo.texto += t.texto;
    else actual!.trozos.push(t);
  };
  const recorrer = (nodo: Node, tipo: Renglon["tipo"], formato: Omit<Trozo, "texto" | "dato">) => {
    for (const h of nodo.childNodes) {
      if (h.nodeType === Node.TEXT_NODE) {
        const texto = h.textContent!.replace(/[\u00A0\n]/g, " ").replace(/\u200B/g, "");
        if (texto) poner({ texto, ...formato });
      } else if (h instanceof HTMLElement) {
        if (h.dataset.imagen) {
          const pie = h.querySelector("figcaption")?.textContent;
          renglones.push({ tipo: "imagen", trozos: [], imagen: h.dataset.imagen, ancho: h.dataset.ancho as Renglon["ancho"], ...(pie && { pie }) });
          actual = null;
        } else if (h.dataset.dato) poner({ dato: h.dataset.dato, ...formato });
        else if (h.tagName === "BR") {
          // El salto al final de un renglón solo lo mantiene abierto.
          if (h.nextSibling) abrir(tipo);
        } else if (BLOQUES.has(h.tagName)) {
          const suyo = h.tagName === "H3" ? "titulo" : h.tagName === "H4" ? "subtitulo" : h.tagName === "LI" ? (h.parentElement?.tagName === "OL" ? "numero" : "vineta") : tipo;
          const lista = h.tagName === "UL" || h.tagName === "OL";
          // Un bloque dentro de otro que apenas empieza no agrega un renglón vacío.
          const vacio = actual !== null && actual.trozos.length === 0 && nodo !== caja && h === nodo.firstChild;
          if (vacio && !lista) actual!.tipo = suyo;
          else if (vacio) {
            renglones.pop();
            actual = null;
          }
          else if (!lista) abrir(suyo);
          recorrer(h, suyo, formato);
          actual = null;
        } else {
          const e = h.tagName;
          recorrer(h, tipo, { ...formato, ...((e === "B" || e === "STRONG") && { negrita: true as const }), ...((e === "I" || e === "EM") && { cursiva: true as const }), ...(e === "U" && { subrayado: true as const }) });
        }
      }
    }
  };
  recorrer(caja, "parrafo", {});
  return renglones;
}

const BOTON = "inline-flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-stone-700 hover:bg-stone-200 aria-pressed:bg-cdmb-50 aria-pressed:text-cdmb-800";
const LISTA = "h-7 rounded border border-stone-300 bg-white px-1.5 text-xs font-medium text-stone-700";

/** El bloque se escribe donde va a quedar. Los datos automáticos se ven con su valor, subrayados con puntos. */
export function EditorTexto({ renglones, marcas, p, cambiar }: { renglones: Renglon[]; marcas: Marcas; p: ParametroPanel | undefined; cambiar: (r: Renglon[]) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const emitido = useRef<string | null>(null);
  const seleccion = useRef<Range | null>(null);
  const [activo, setActivo] = useState({ bold: false, italic: false, underline: false, insertUnorderedList: false, insertOrderedList: false, bloque: "p" });

  const archivos = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<{ ancho: string; pie: string } | null>(null);
  const marco = useRef<HTMLElement | null>(null);

  const clave = JSON.stringify(renglones);
  useEffect(() => {
    if (clave !== emitido.current) {
      emitido.current = clave;
      dibujar(caja.current!, JSON.parse(clave) as Renglon[], marcas);
    }
    for (const s of caja.current!.querySelectorAll<HTMLElement>("[data-dato]")) {
      const v = valorMarca(s.dataset.dato!, marcas);
      if (s.textContent !== v) s.textContent = v;
    }
  }, [clave, marcas]);

  useEffect(() => {
    const alSeleccionar = () => {
      const s = document.getSelection();
      if (!s?.rangeCount || !caja.current?.contains(s.anchorNode)) return;
      seleccion.current = s.getRangeAt(0).cloneRange();
      const estado = (c: string) => document.queryCommandState(c);
      const bloque = document.queryCommandValue("formatBlock").toLowerCase();
      setActivo({ bold: estado("bold"), italic: estado("italic"), underline: estado("underline"), insertUnorderedList: estado("insertUnorderedList"), insertOrderedList: estado("insertOrderedList"), bloque: bloque === "h3" || bloque === "h4" ? bloque : "p" });
    };
    document.addEventListener("selectionchange", alSeleccionar);
    return () => document.removeEventListener("selectionchange", alSeleccionar);
  }, []);

  const emitir = () => {
    const r = leer(caja.current!);
    const nueva = JSON.stringify(r);
    if (nueva === emitido.current) return;
    emitido.current = nueva;
    cambiar(r);
  };
  /** Vuelve a donde estaba el cursor, aunque la barra o una lista hayan tomado el foco. */
  const volver = () => {
    const c = caja.current!;
    const s = document.getSelection()!;
    if (s.rangeCount && document.activeElement === c && c.contains(s.anchorNode)) return;
    c.focus();
    if (seleccion.current && c.contains(seleccion.current.startContainer)) {
      s.removeAllRanges();
      s.addRange(seleccion.current);
    }
  };
  const comando = (nombre: string, valor?: string) => {
    volver();
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand("styleWithCSS", false, "false");
    if (!caja.current!.hasChildNodes()) document.execCommand("formatBlock", false, "p");
    document.execCommand(nombre, false, valor);
    emitir();
  };
  const insertarDato = (dato: string) => {
    volver();
    if (!caja.current!.hasChildNodes()) document.execCommand("formatBlock", false, "p");
    // `insertHTML` parte el renglón al poner algo que no se edita: se inserta a mano.
    const r = document.getSelection()!.getRangeAt(0);
    r.deleteContents();
    const espacio = document.createTextNode("\u00A0");
    r.insertNode(espacio);
    r.insertNode(chip(dato, marcas));
    document.getSelection()!.collapse(espacio, 1);
    emitir();
  };
  const subir = async (lista: File[]) => {
    if (lista.length === 0) return;
    setSubiendo(true);
    setError(null);
    const fallas: string[] = [];
    // Se ponen después del renglón donde está el cursor, en el orden en que se eligieron.
    let bloque: Node | null = seleccion.current?.startContainer ?? null;
    while (bloque && bloque.parentNode !== caja.current) bloque = bloque.parentNode;
    let previo = bloque as ChildNode | null;
    for (const a of lista) {
      try {
        if (!/^image\/(png|jpeg)$/.test(a.type)) throw new Error(IMAGEN_OTRO_TIPO);
        if (a.size > MAX_IMAGEN) throw new Error(IMAGEN_GRANDE);
        const datos = new FormData();
        datos.append("imagen", a);
        const r = await fetch("/api/red-monitoreo/mis-informes/imagenes", { method: "POST", body: datos });
        const j = (await r.json().catch(() => ({}))) as { nombre?: string; error?: string };
        if (!r.ok || !j.nombre) throw new Error(j.error ?? "No se pudo subir la imagen.");
        const c = caja.current;
        if (!c) return;
        const nueva = figura({ imagen: j.nombre, ancho: lista.length > 2 ? "33" : lista.length === 2 ? "50" : "100" });
        if (previo && previo.parentNode === c) previo.after(nueva);
        else c.append(nueva);
        previo = nueva;
        // Siempre queda un renglón donde seguir escribiendo.
        if (c.lastElementChild === nueva) c.append(Object.assign(document.createElement("p"), { innerHTML: "<br>" }));
        emitir();
      } catch (e) {
        fallas.push(`${a.name}: ${e instanceof Error ? e.message : "No se pudo subir la imagen."}`);
      }
    }
    setSubiendo(false);
    setError(fallas.join(" ") || null);
  };
  const cambiarImagen = (parte: { ancho?: string; pie?: string }) => {
    const el = marco.current!;
    if (parte.ancho) {
      el.dataset.ancho = parte.ancho;
      el.style.width = `${parte.ancho}%`;
    }
    if (parte.pie !== undefined) {
      el.querySelector("figcaption")!.textContent = parte.pie;
      el.querySelector("img")!.alt = parte.pie;
    }
    setElegida({ ...elegida!, ...parte });
    emitir();
  };
  const boton = (nombre: "bold" | "italic" | "underline" | "insertUnorderedList" | "insertOrderedList", texto: string, Icono: LucideIcon) => (
    // El clic en la barra no le quita la selección al texto.
    <button type="button" title={texto} aria-label={texto} aria-pressed={activo[nombre]} onMouseDown={(e) => e.preventDefault()} onClick={() => comando(nombre)} className={BOTON}>
      <Icono className="h-4 w-4" aria-hidden />
    </button>
  );
  const opciones = (rotulo: string, grupo: Record<string, string>) => (
    <optgroup label={rotulo}>
      {Object.entries(grupo).map(([k, nombre]) => (
        <option key={k} value={k} disabled={!p || !aplica(k as Marca, p)}>
          {nombre}
        </option>
      ))}
    </optgroup>
  );

  return (
    <div className="rounded-md border border-stone-300 focus-within:border-cdmb-600 print:border-0">
      <div role="toolbar" aria-label="Formato del texto" className="flex flex-wrap items-center gap-1 rounded-t-md border-b border-stone-200 bg-stone-50 px-1.5 py-1 print:hidden">
        <select aria-label="Estilo del renglón" value={activo.bloque} onChange={(e) => comando("formatBlock", e.target.value)} className={LISTA}>
          <option value="p">Párrafo</option>
          <option value="h3">Título</option>
          <option value="h4">Subtítulo</option>
        </select>
        {boton("bold", "Negrita", Bold)}
        {boton("italic", "Cursiva", Italic)}
        {boton("underline", "Subrayado", Underline)}
        {boton("insertUnorderedList", "Lista con viñetas", List)}
        {boton("insertOrderedList", "Lista numerada", ListOrdered)}
        <button type="button" title="Agregar imágenes PNG o JPG de hasta 2 MB cada una" disabled={subiendo} onMouseDown={(e) => e.preventDefault()} onClick={() => archivos.current?.click()} className={`${BOTON} gap-1 text-xs font-medium`}>
          {subiendo ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
          {subiendo ? "Subiendo" : "Imágenes"}
        </button>
        <input
          ref={archivos}
          type="file"
          accept="image/png,image/jpeg"
          multiple
          className="hidden"
          onChange={(e) => {
            const lista = [...(e.target.files ?? [])];
            e.target.value = "";
            void subir(lista);
          }}
        />
        <select
          aria-label="Insertar dato"
          value=""
          onChange={(e) => insertarDato(e.target.value)}
          className={`${LISTA} text-cdmb-800`}
        >
          <option value="" disabled>
            Insertar dato
          </option>
          {opciones("Frases", FRASES)}
          {opciones("Datos", DATOS)}
        </select>
        {p && <span className="ml-1 text-xs text-stone-600">Datos de {p.nombre}</span>}
      </div>
      {elegida && (
        <div role="toolbar" aria-label="Imagen elegida" className="flex flex-wrap items-center gap-1.5 border-b border-stone-200 bg-cdmb-50 px-1.5 py-1 text-xs print:hidden">
          <span className="font-medium text-stone-700">Imagen</span>
          <select aria-label="Tamaño de la imagen" value={elegida.ancho} onChange={(e) => cambiarImagen({ ancho: e.target.value })} className={LISTA}>
            {ANCHOS_IMAGEN.map((a) => (
              <option key={a} value={a}>
                {NOMBRE_ANCHO[a]}
              </option>
            ))}
          </select>
          <input aria-label="Pie de la imagen" placeholder="Pie de la imagen" value={elegida.pie} maxLength={200} onChange={(e) => cambiarImagen({ pie: e.target.value })} className="h-7 min-w-40 flex-1 rounded border border-stone-300 bg-white px-2" />
          <button
            type="button"
            onClick={() => {
              marco.current?.remove();
              setElegida(null);
              emitir();
            }}
            className="inline-flex h-7 items-center gap-1 rounded px-1.5 font-medium text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Quitar imagen
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-xs text-red-700 print:hidden">
          {error}
        </p>
      )}
      <div className="relative">
        {!hayTexto(renglones) && <p className="pointer-events-none absolute left-3 top-2 text-sm text-stone-500 print:hidden">Escriba aquí o inserte un dato que se actualiza solo.</p>}
        <div
          ref={caja}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Texto del bloque"
          onInput={() => {
            if (elegida && !caja.current!.contains(marco.current)) setElegida(null);
            emitir();
          }}
          onClick={(e) => {
            const el = (e.target as HTMLElement).closest<HTMLElement>("[data-imagen]");
            marco.current = el;
            setElegida(el && { ancho: el.dataset.ancho!, pie: el.querySelector("figcaption")!.textContent ?? "" });
          }}
          onDrop={(e) => {
            if (e.dataTransfer.files.length === 0) return;
            e.preventDefault();
            void subir([...e.dataTransfer.files]);
          }}
          onPaste={(e) => {
            e.preventDefault();
            const imagenes = [...e.clipboardData.files].filter((a) => a.type.startsWith("image/"));
            if (imagenes.length) return void subir(imagenes);
            comando("insertText", e.clipboardData.getData("text/plain"));
          }}
          className={`${CAJA} min-h-24 px-3 py-2 outline-none [&>*+*]:mt-1.5 [&_figure]:cursor-pointer [&_figure:hover_img]:ring-2 [&_figure:hover_img]:ring-cdmb-600 [&_[data-dato]]:underline [&_[data-dato]]:decoration-cdmb-600 [&_[data-dato]]:decoration-dotted [&_[data-dato]]:underline-offset-4 print:[&_[data-dato]]:no-underline [&_b]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-stone-900 [&_h4]:text-base [&_h4]:font-semibold [&_h4]:text-stone-900 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 print:px-0`}
        />
      </div>
    </div>
  );
}
