"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type CeldaMapa = { latitud: number; longitud: number; n: number };

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Incendios por celda de medio grado: el área del círculo es proporcional a las detecciones. Los anillos marcan 100 y 300 km. */
export function MapaIncendios({ celdas, centro, estaciones }: { celdas: CeldaMapa[]; centro: { latitud: number; longitud: number }; estaciones: { nombre: string; lat: number; lon: number }[] }) {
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
      const c: [number, number] = [centro.latitud, centro.longitud];
      m.fitBounds(L.latLng(c).toBounds(620_000));
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap. Incendios: NASA FIRMS", maxZoom: 12 }).addTo(m);
      for (const km of [100, 300]) L.circle(c, { radius: km * 1000, color: "#57534e", weight: 1.5, dashArray: "5 5", fill: false, interactive: false }).addTo(m);
      const mayor = Math.max(...celdas.map((x) => x.n), 1);
      for (const x of celdas)
        L.circleMarker([x.latitud, x.longitud], { radius: 3 + 19 * Math.sqrt(x.n / mayor), color: "#9a3412", weight: 1, fillColor: "#ea580c", fillOpacity: 0.55 })
          .bindTooltip(`${x.n.toLocaleString("es-CO")} ${x.n === 1 ? "detección" : "detecciones"}`)
          .addTo(m);
      for (const e of estaciones) L.circleMarker([e.lat, e.lon], { radius: 4, color: "#ffffff", weight: 1.5, fillColor: "#026b4d", fillOpacity: 1 }).bindTooltip(esc(e.nombre)).addTo(m);
      const res = await fetch("/geo/municipios_cdmb.geojson").catch(() => null);
      if (!res?.ok) return;
      const geo = await res.json();
      if (!cancelado) L.geoJSON(geo, { style: { color: "#026b4d", weight: 1, opacity: 0.7, fillOpacity: 0 }, interactive: false }).addTo(m).bringToBack();
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [celdas, centro, estaciones]);
  return <div ref={caja} role="region" aria-label="Mapa de incendios" className="z-0 h-[26rem] overflow-hidden rounded-lg border border-stone-200" />;
}
