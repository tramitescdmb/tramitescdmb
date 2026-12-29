"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { alVerse, dibujarMunicipios, escapar as esc } from "@/components/red-monitoreo/capa-municipios";
import { useFichaEstacion, type PuntoFicha } from "@/components/red-monitoreo/FichaEstacion";

export type PuntoEstacion = PuntoFicha & { lat: number; lon: number; elegida: boolean };

/** Estaciones o puntos sobre los 13 municipios. Con `jurisdiccion` el mapa los encuadra a todos, salvo que haya una estación elegida. */
export function MapaEstaciones({ puntos, alto = "h-80", jurisdiccion = false }: { puntos: PuntoEstacion[]; alto?: string; jurisdiccion?: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const { unir, ficha } = useFichaEstacion();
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
      const elegida = puntos.find((p) => p.elegida);
      if (elegida) m.setView([elegida.lat, elegida.lon], 13);
      else if (puntos.length) m.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lon] as [number, number])).pad(0.1), { maxZoom: 13 });
      else m.setView([7.12, -73.1], 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
      for (const p of puntos) {
        const color = p.cifra?.categoria?.fondo;
        const simbolo = L.circleMarker([p.lat, p.lon], { radius: p.elegida ? 10 : 7, color: color ? "#44403c" : "#ffffff", weight: color ? 1 : 2, fillColor: color ?? (p.elegida ? "#ff8623" : "#40ab85"), fillOpacity: 1 })
          .bindTooltip(esc(p.nombre))
          .addTo(m);
        unir(simbolo, p, caja.current.clientWidth);
      }
      await dibujarMunicipios(L, m, () => !cancelado, { destacar: true, encuadrar: jurisdiccion && !elegida });
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [puntos, jurisdiccion, unir]);
  return (
    <>
      <div ref={caja} data-guia="mapa" role="region" aria-label="Mapa de estaciones" className={`z-0 ${alto} overflow-hidden rounded-lg border border-stone-200`} />
      {ficha}
    </>
  );
}
