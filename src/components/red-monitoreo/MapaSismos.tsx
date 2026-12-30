"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { alVerse, dibujarMunicipios, escapar } from "@/components/red-monitoreo/capa-municipios";

export type PuntoSismico = { lat: number; lon: number; rotulo: string; color: string; epicentro?: boolean };

/** Las estaciones sísmicas sobre los 13 municipios, con el color de lo que se movió el suelo, y el epicentro del sismo elegido. */
export function MapaSismos({ puntos }: { puntos: PuntoSismico[] }) {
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
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 });
      mapa = m;
      m.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lon] as [number, number])).pad(0.15), { maxZoom: 12 });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
      for (const p of puntos) {
        if (p.epicentro) {
          // Dos círculos, como una onda, para que el epicentro no se confunda con una estación.
          L.circleMarker([p.lat, p.lon], { radius: 16, color: "#a4262c", weight: 2, fill: false, interactive: false }).addTo(m);
          L.circleMarker([p.lat, p.lon], { radius: 6, color: "#a4262c", weight: 2, fillColor: "#a4262c", fillOpacity: 1 }).bindTooltip(escapar(p.rotulo)).addTo(m);
        } else L.circleMarker([p.lat, p.lon], { radius: 9, color: "#44403c", weight: 1, fillColor: p.color, fillOpacity: 1 }).bindTooltip(escapar(p.rotulo)).addTo(m);
      }
      await dibujarMunicipios(L, m, () => !cancelado, { destacar: true });
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [puntos]);
  return <div ref={caja} data-guia="mapa" role="region" aria-label="Mapa de sismos" className="z-0 h-96 overflow-hidden rounded-lg border border-stone-200" />;
}
