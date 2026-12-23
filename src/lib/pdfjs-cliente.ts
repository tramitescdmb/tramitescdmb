type PdfJs = typeof import("pdfjs-dist");
let pdfjsCargado: Promise<PdfJs> | null = null;

/** Carga pdf.js una sola vez en el navegador. */
export function cargarPdfJs(): Promise<PdfJs> {
  pdfjsCargado ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    return m;
  });
  return pdfjsCargado;
}

/** Resolución de impresión: 200 puntos por pulgada (el PDF usa 72). */
const ESCALA_IMPRESION = 200 / 72;

/**
 * Imprime un PDF hoja por hoja en tamaño carta. Dibuja cada página del PDF y la manda a un marco oculto
 * con `@page { size: letter; margin: 0 }`, así el navegador fija el papel en carta y no reescala.
 */
export async function imprimirPdfCarta(
  bytes: Uint8Array,
  titulo: string,
): Promise<void> {
  const pdfjs = await cargarPdfJs();
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const urls: string[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const vista = pagina.getViewport({ scale: ESCALA_IMPRESION });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.ceil(vista.width);
      lienzo.height = Math.ceil(vista.height);
      await pagina.render({ canvas: lienzo, viewport: vista }).promise;
      const blob = await new Promise<Blob>((ok, mal) =>
        lienzo.toBlob(
          (b) => (b ? ok(b) : mal(new Error("No se pudo preparar la página."))),
          "image/png",
        ),
      );
      urls.push(URL.createObjectURL(blob));
    }
  } finally {
    await doc.destroy();
  }

  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(marco);
  const limpiar = () => {
    marco.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
  };

  const d = marco.contentDocument!;
  const escapar = (s: string) =>
    s.replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
    );
  d.open();
  d.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapar(titulo)}</title><style>` +
      "@page{size:letter;margin:0}html,body{margin:0;padding:0;background:#fff}" +
      "img{display:block;width:8.5in;height:11in;break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}" +
      `</style></head><body>${urls.map((u) => `<img src="${u}" alt="">`).join("")}</body></html>`,
  );
  d.close();

  await Promise.all(
    Array.from(d.images).map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((ok) => {
            img.onload = img.onerror = () => ok();
          }),
    ),
  );
  const w = marco.contentWindow!;
  w.addEventListener("afterprint", () => setTimeout(limpiar, 500), {
    once: true,
  });
  w.focus();
  w.print();
  // Respaldo por si el navegador no avisa al cerrar el diálogo.
  setTimeout(limpiar, 60_000);
}
