"use client";

import { useState } from "react";
import { ImageDown } from "lucide-react";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";

const ANCHO = 3200;

const comoDatos = (b: Blob) =>
  new Promise<string>((si, no) => {
    const r = new FileReader();
    r.onload = () => si(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });

/** Pasa el SVG a PNG. El logo va incrustado: una imagen suelta no carga enlaces. */
async function imagen(svg: SVGSVGElement): Promise<Blob> {
  const copia = svg.cloneNode(true) as SVGSVGElement;
  const { width, height } = svg.viewBox.baseVal;
  const alto = Math.round((ANCHO * height) / width);
  copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copia.setAttribute("width", String(ANCHO));
  copia.setAttribute("height", String(alto));
  for (const i of copia.querySelectorAll("image")) {
    const res = await fetch(i.getAttribute("href")!);
    if (!res.ok) throw new Error("logo");
    i.setAttribute("href", await comoDatos(await res.blob()));
  }
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copia))}`;
  await img.decode();
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO;
  lienzo.height = alto;
  lienzo.getContext("2d")!.drawImage(img, 0, 0, ANCHO, alto);
  return new Promise((si, no) => lienzo.toBlob((b) => (b ? si(b) : no(new Error("png"))), "image/png"));
}

export function DescargarReporte({ id, archivo }: { id: string; archivo: string }) {
  const [estado, setEstado] = useState<"listo" | "generando" | "error">("listo");
  async function descargar() {
    setEstado("generando");
    try {
      const url = URL.createObjectURL(await imagen(document.getElementById(id) as unknown as SVGSVGElement));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${archivo}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {estado === "error" && (
        <p role="alert" className="text-sm text-red-700">
          No se pudo generar la imagen.
        </p>
      )}
      <BotonImprimir texto="Descargar PDF" />
      <button type="button" onClick={descargar} disabled={estado === "generando"} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-60">
        <ImageDown className="h-4 w-4" aria-hidden />
        {estado === "generando" ? "Generando…" : "Descargar imagen (PNG)"}
      </button>
    </div>
  );
}
