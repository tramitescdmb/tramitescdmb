"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { dibujarMunicipios, escapar as esc } from "@/components/red-monitoreo/capa-municipios";

export type PuntoEstacion = { id: string; nombre: string; detalle: string; lat: number; lon: number; href: string; elegida: boolean; color?: string };

/** Estaciones o puntos sobre los 13 municipios. Con `jurisdiccion` el mapa los encuadra a todos, salvo que haya una estación elegida. */
export function MapaEstaciones({ puntos, alto = "h-80", jurisdiccion = false }: { puntos: PuntoEstacion[]; alto?: string; jurisdiccion?: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let mapa: import("leaflet").Map | null = null;
    let cancelado = false;
    (async () => {
      const mod = await import("leaflet");
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (cancelado || !caja.current) return;
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 });
      mapa = m;
      const elegida = puntos.find((p) => p.elegida);
      if (elegida) m.setView([elegida.lat, elegida.lon], 13);
      else if (puntos.length) m.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lon] as [number, number])).pad(0.1), { maxZoom: 13 });
      else m.setView([7.12, -73.1], 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
      for (const p of puntos) {
        L.circleMarker([p.lat, p.lon], { radius: p.elegida ? 10 : 7, color: p.color ? "#44403c" : "#ffffff", weight: p.color ? 1 : 2, fillColor: p.color ?? (p.elegida ? "#ff8623" : "#038f67"), fillOpacity: 1 })
          .bindPopup(`<strong>${esc(p.nombre)}</strong><br>${esc(p.detalle)}<br><a href="${esc(p.href)}">Ver esta estación</a>`)
          .bindTooltip(esc(p.nombre))
          .addTo(m);
      }
      await dibujarMunicipios(L, m, () => !cancelado, { destacar: true, encuadrar: jurisdiccion && !elegida });
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [puntos, jurisdiccion]);
  return <div ref={caja} role="region" aria-label="Mapa de estaciones" className={`z-0 ${alto} overflow-hidden rounded-lg border border-stone-200`} />;
}
