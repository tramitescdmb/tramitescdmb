"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type PuntoEstacion = { id: string; nombre: string; detalle: string; lat: number; lon: number; href: string; elegida: boolean; color?: string };

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function MapaEstaciones({ puntos, alto = "h-80" }: { puntos: PuntoEstacion[]; alto?: string }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let mapa: import("leaflet").Map | null = null;
    let cancelado = false;
    (async () => {
      const mod = await import("leaflet");
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (cancelado || !caja.current) return;
      const m = L.map(caja.current, { scrollWheelZoom: false });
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
      const res = await fetch("/geo/municipios_cdmb.geojson").catch(() => null);
      if (!res?.ok) return;
      const geo = await res.json();
      if (!cancelado) L.geoJSON(geo, { style: { color: "#026b4d", weight: 1.2, opacity: 0.7, fillOpacity: 0 }, interactive: false }).addTo(m).bringToBack();
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [puntos]);
  return <div ref={caja} role="region" aria-label="Mapa de estaciones" className={`z-0 ${alto} overflow-hidden rounded-lg border border-stone-200`} />;
}
