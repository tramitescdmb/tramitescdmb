"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { alVerse, dibujarMunicipios } from "@/components/red-monitoreo/capa-municipios";

/** Diferencia frente a lo normal, de más seco (café) a más lluvioso (azul). */
const ESCALA = [
  { desde: -Infinity, color: "#a6611a", texto: "Más de 40 % por debajo" },
  { desde: -40, color: "#dfc27d", texto: "Más de 20 % y hasta 40 % por debajo" },
  { desde: -20, color: "#f5f5f4", texto: "Cerca de lo normal: hasta 20 % por debajo y menos de 20 % por encima" },
  { desde: 20, color: "#92c5de", texto: "De 20 % a menos de 40 % por encima" },
  { desde: 40, color: "#2166ac", texto: "40 % o más por encima" },
];

export function MapaLluvia({ municipios, resaltado }: { municipios: { municipio: string; mm: number; normal: number }[]; resaltado?: string }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let mapa: import("leaflet").Map | null = null;
    let cancelado = false;
    (async () => {
      const mod = await import("leaflet");
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (cancelado || !caja.current) return;
      await alVerse(caja.current);
      if (cancelado || !caja.current) return;
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([7.2, -73.1], 9);
      mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap. Lluvia: NASA IMERG e IDEAM", maxZoom: 15 }).addTo(m);
      const de = new Map(municipios.map((x) => [x.municipio, x]));
      const dif = (nombre: string) => {
        const x = de.get(nombre);
        return x ? (x.mm / x.normal - 1) * 100 : 0;
      };
      await dibujarMunicipios(L, m, () => !cancelado, {
        destacar: true,
        encuadrar: true,
        resaltado,
        relleno: (nombre) => ESCALA.findLast((e) => dif(nombre) >= e.desde)!.color,
        detalle: (nombre) => {
          const x = de.get(nombre);
          return x ? `${nombre}: ${Math.round(x.mm)} mm (normal ${Math.round(x.normal)} mm)` : nombre;
        },
      });
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [municipios, resaltado]);
  return (
    <>
      <div ref={caja} data-guia="mapa" role="region" aria-label="Mapa de la lluvia del mes frente a lo normal en los 13 municipios" className="z-0 h-[28rem] overflow-hidden rounded-lg border border-stone-200" />
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {ESCALA.map((e) => (
          <li key={e.texto} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-sm border border-stone-400 [print-color-adjust:exact]" style={{ backgroundColor: e.color }} aria-hidden />
            {e.texto}
          </li>
        ))}
      </ul>
    </>
  );
}
