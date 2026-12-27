"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

export type DiapositivaNV =
  | { tipo: "imagen"; imagenUrl: string; destino: string | null; nuevaPestana: boolean }
  | { tipo: "texto"; titulo: string; subtitulo: string; fondo: string; oscuro: boolean; boton?: string; destino?: string };

/**
 * Imagen de un banner. Si no ocupa todo el recuadro (banners de distinta proporción), el espacio
 * sobrante se llena con la misma imagen desenfocada en lugar de una franja de color.
 */
function ImagenBanner({ url, natural }: { url: string; natural: boolean }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className={`relative ${natural ? "block h-auto w-full" : "h-full w-full object-contain"}`} />
    </div>
  );
}

/** Carrusel del inicio: banners cargados en «Apariencia» o, si no hay, las 4 diapositivas genéricas. */
export function CarruselNV({ diapositivas }: { diapositivas: DiapositivaNV[] }) {
  const [i, setI] = useState(0);
  const [reproduciendo, setReproduciendo] = useState(true);
  const n = diapositivas.length;
  useEffect(() => {
    if (!reproduciendo || n <= 1) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6000);
    return () => clearInterval(t);
  }, [reproduciendo, n, i]);
  if (n === 0) return null;
  const ir = (x: number) => setI(((x % n) + n) % n);
  // Con solo banners de imagen, el carrusel toma la proporción de la imagen a todo el ancho: sin franjas ni recortes.
  const soloImagenes = diapositivas.every((d) => d.tipo === "imagen");
  const boton = "rounded-full bg-black/25 p-1.5 text-white hover:bg-black/40";

  return (
    <section aria-roledescription="carrusel" aria-label="Destacados" className={`relative w-full overflow-hidden ${soloImagenes ? "bg-nv-fondo" : "h-[min(300px,25vw)] min-h-[180px] bg-nv-franja"}`}>
      <div className="flex h-full transition-transform duration-500 ease-in-out" style={{ transform: `translateX(-${i * 100}%)` }}>
        {diapositivas.map((d, k) => (
          <div key={k} className="h-full w-full flex-none" aria-hidden={k !== i}>
            {d.tipo === "imagen" ? (
              d.destino ? (
                <a href={d.destino} target={d.nuevaPestana ? "_blank" : undefined} rel={d.nuevaPestana ? "noopener noreferrer" : undefined} tabIndex={k === i ? 0 : -1} className="block h-full">
                  <ImagenBanner url={d.imagenUrl} natural={soloImagenes} />
                </a>
              ) : (
                <ImagenBanner url={d.imagenUrl} natural={soloImagenes} />
              )
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center" style={{ background: d.fondo, color: d.oscuro ? "#1b2a20" : "#fff" }}>
                <h2 className="text-2xl font-bold sm:text-[28px]">{d.titulo}</h2>
                <p className="mt-2 max-w-[560px] text-[15px] opacity-85">{d.subtitulo}</p>
                {d.boton && d.destino && (
                  <a href={d.destino} tabIndex={k === i ? 0 : -1} className="mt-4 rounded-[8px] border px-4 py-1.5 text-sm font-semibold" style={{ borderColor: "currentColor" }}>
                    {d.boton}
                  </a>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {n > 1 && (
        <>
          <button type="button" onClick={() => { ir(i - 1); }} aria-label="Anterior" className={`${boton} absolute left-3 top-1/2 -translate-y-1/2`}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button type="button" onClick={() => { ir(i + 1); }} aria-label="Siguiente" className={`${boton} absolute right-3 top-1/2 -translate-y-1/2`}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/25 px-2 py-1">
            <button type="button" onClick={() => setReproduciendo((v) => !v)} aria-label={reproduciendo ? "Pausar" : "Reproducir"} className="text-white">
              {reproduciendo ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
            </button>
            {diapositivas.map((_, k) => (
              <button key={k} type="button" onClick={() => ir(k)} aria-label={`Diapositiva ${k + 1}`} className={`h-[7px] rounded-[4px] bg-white transition-all ${k === i ? "w-[22px] opacity-95" : "w-[7px] opacity-50"}`} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
