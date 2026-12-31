"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { Relieve } from "@/components/red-monitoreo/Relieve";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";

const SIN_PUNTOS: PuntoPanorama[] = [];
const SIN_CAPAS = { agua: false, aire: false };

/** Entrada del micrositio: el relieve real de los 13 municipios gira 360 grados. En el celular solo se mira, para no trabar el desplazamiento de la página. */
export function EntradaRelieve({ malla, nombres, children }: { malla: Parameters<typeof Relieve>[0]["malla"]; nombres: string[]; children: ReactNode }) {
  const [gira, setGira] = useState(true);
  const [municipio, setMunicipio] = useState<string | null>(null);
  // El mismo botón detiene el relieve y las fotos de los módulos.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-quieto", !gira);
    return () => document.documentElement.removeAttribute("data-quieto");
  }, [gira]);
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#cfe8f8] to-[#f7faf8]">
      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:pointer-events-none lg:absolute lg:inset-x-0 lg:top-0 lg:pt-16">{children}</div>
      <Relieve malla={malla} nombres={nombres} puntos={SIN_PUNTOS} elegido={municipio} alElegir={(m) => setMunicipio((antes) => (m === antes ? null : m))} capas={SIN_CAPAS} girar={gira} className="pointer-events-none h-80 sm:h-[26rem] lg:pointer-events-auto lg:ml-[38%] lg:h-[34rem]" />
      <button type="button" onClick={() => setGira(!gira)} className="absolute bottom-3 left-4 z-10 inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 motion-reduce:hidden sm:left-6">
        {gira ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        {gira ? "Detener" : "Mover"}
      </button>
    </section>
  );
}
