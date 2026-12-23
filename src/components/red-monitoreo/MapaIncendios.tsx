"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { dibujarMunicipios, escapar as esc } from "@/components/red-monitoreo/capa-municipios";
import { useFichaEstacion, type PuntoFicha } from "@/components/red-monitoreo/FichaEstacion";

export type CeldaMapa = { latitud: number; longitud: number; n: number };

const detecciones = (n: number) => `${n.toLocaleString("es-CO")} ${n === 1 ? "detección" : "detecciones"}`;

/** Incendios por celda de medio grado: el área del círculo es proporcional a las detecciones. `contornos` son las líneas a 100 y 300 km de la jurisdicción. */
export function MapaIncendios({ celdas, contornos, municipios, estaciones }: { celdas: CeldaMapa[]; contornos: [number, number][][]; municipios: Record<string, number>; estaciones: (PuntoFicha & { lat: number; lon: number })[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const { unir, ficha } = useFichaEstacion();
  useEffect(() => {
    let mapa: import("leaflet").Map | null = null;
    let cancelado = false;
    (async () => {
      const mod = await import("leaflet");
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (cancelado || !caja.current) return;
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 });
      mapa = m;
      const lineas = contornos.map((c) => L.polygon(c, { color: "#57534e", weight: 1.5, dashArray: "5 5", fill: false, interactive: false }));
      m.fitBounds(L.featureGroup(lineas).getBounds());
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap. Incendios: NASA FIRMS", maxZoom: 12 }).addTo(m);
      for (const l of lineas) l.addTo(m);
      const mayor = Math.max(...celdas.map((x) => x.n), 1);
      for (const x of celdas)
        L.circleMarker([x.latitud, x.longitud], { radius: 3 + 19 * Math.sqrt(x.n / mayor), color: "#9a3412", weight: 1, fillColor: "#ea580c", fillOpacity: 0.55 })
          .bindTooltip(detecciones(x.n))
          .addTo(m);
      for (const e of estaciones) unir(L.circleMarker([e.lat, e.lon], { radius: 6, color: "#ffffff", weight: 1.5, fillColor: "#026b4d", fillOpacity: 1 }).bindTooltip(esc(e.nombre)).addTo(m), e, caja.current.clientWidth);
      await dibujarMunicipios(L, m, () => !cancelado, { detalle: (nombre) => `${nombre}: ${detecciones(municipios[nombre] ?? 0)}` });
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [celdas, contornos, municipios, estaciones, unir]);
  return (
    <>
      <div ref={caja} role="region" aria-label="Mapa de incendios" className="z-0 h-[26rem] overflow-hidden rounded-lg border border-stone-200" />
      {ficha}
    </>
  );
}
