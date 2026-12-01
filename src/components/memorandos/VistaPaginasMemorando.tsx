"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, ScrollText } from "lucide-react";
import { memorandoAPdf } from "@/lib/memorando-pdf";
import { DocumentoMemorando, type DatosDocumentoMemorando } from "@/components/memorandos/DocumentoMemorando";

/** Espera tras la última tecla antes de volver a armar las páginas (no se genera el PDF en cada letra). */
const ESPERA_MS = 700;

type PdfJs = typeof import("pdfjs-dist");
let pdfjsCargado: Promise<PdfJs> | null = null;

function cargarPdfJs(): Promise<PdfJs> {
  pdfjsCargado ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return m;
  });
  return pdfjsCargado;
}

/**
 * Vista previa del memorando por páginas: arma el mismo PDF que se descarga (memorando-pdf.ts, hoja
 * carta, mismos márgenes y cortes) y dibuja cada hoja, con su «Página X de N». Así lo que se ve al
 * escribir es exactamente lo que saldrá. Mientras se arma la primera vez, o si el navegador no puede
 * dibujar el PDF, se muestra el documento continuo.
 */
export function VistaPaginasMemorando({ datos }: { datos: DatosDocumentoMemorando }) {
  const [modo, setModo] = useState<"paginas" | "continuo">("paginas");
  const [paginas, setPaginas] = useState<string[] | null>(null);
  const [armando, setArmando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const turno = useRef(0);
  const clave = JSON.stringify(datos);

  useEffect(() => {
    if (modo !== "paginas") return;
    const mio = ++turno.current;
    const t = setTimeout(async () => {
      setArmando(true);
      try {
        const bytes = await memorandoAPdf(JSON.parse(clave) as DatosDocumentoMemorando, "Vista previa");
        const pdfjs = await cargarPdfJs();
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        const imagenes: string[] = [];
        const escala = Math.min(2.5, Math.max(1.5, (window.devicePixelRatio || 1) * 1.25));
        for (let i = 1; i <= doc.numPages; i++) {
          const pagina = await doc.getPage(i);
          const vista = pagina.getViewport({ scale: escala });
          const lienzo = document.createElement("canvas");
          lienzo.width = Math.ceil(vista.width);
          lienzo.height = Math.ceil(vista.height);
          await pagina.render({ canvas: lienzo, viewport: vista }).promise;
          imagenes.push(lienzo.toDataURL("image/png"));
          if (mio !== turno.current) break;
        }
        await doc.destroy();
        if (mio === turno.current) {
          setPaginas(imagenes);
          setFallo(false);
        }
      } catch {
        if (mio === turno.current) setFallo(true);
      } finally {
        if (mio === turno.current) setArmando(false);
      }
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [clave, modo]);

  const total = paginas?.length ?? 0;
  const boton = (activo: boolean) =>
    `inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${activo ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
          Vista previa
          {modo === "paginas" && total > 0 && (
            <span className="ml-1.5 font-normal normal-case tracking-normal text-stone-400">
              · {total} página{total === 1 ? "" : "s"} carta
            </span>
          )}
          {modo === "paginas" && armando && <Loader2 className="ml-1.5 inline h-3 w-3 animate-spin text-stone-400" aria-label="Actualizando" />}
        </p>
        <div className="inline-flex rounded-lg bg-stone-200/70 p-0.5" role="group" aria-label="Forma de la vista previa">
          <button type="button" onClick={() => setModo("paginas")} aria-pressed={modo === "paginas"} className={boton(modo === "paginas")}>
            <FileText className="h-3.5 w-3.5" aria-hidden />
            Por páginas (como el PDF)
          </button>
          <button type="button" onClick={() => setModo("continuo")} aria-pressed={modo === "continuo"} className={boton(modo === "continuo")}>
            <ScrollText className="h-3.5 w-3.5" aria-hidden />
            Continuo
          </button>
        </div>
      </div>
      <div className="max-h-[85vh] overflow-auto rounded-2xl border border-stone-200 bg-stone-100 p-3 shadow-soft">
        {modo === "paginas" && paginas && !fallo ? (
          <div className="space-y-4">
            {paginas.map((src, i) => (
              <figure key={i} className="mx-auto max-w-[21.6cm]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Página ${i + 1} de ${total}`} className="block w-full bg-white shadow-md ring-1 ring-stone-200" />
                <figcaption className="mt-1 text-center text-[11px] text-stone-500">
                  Página {i + 1} de {total}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <>
            {modo === "paginas" && fallo && (
              <p className="mb-2 rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-900">No se pudieron dibujar las páginas en este navegador; se muestra el texto continuo.</p>
            )}
            <div className="shadow-sm">
              <DocumentoMemorando d={datos} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
