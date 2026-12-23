"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { dibujarMunicipios } from "@/components/red-monitoreo/capa-municipios";

/** Los 13 municipios coloreados por un conteo: más oscuro, mayor. Sin casos, blanco. */
export function MapaMunicipios({ valores, unidad, escala }: { valores: Record<string, number>; unidad: [string, string]; escala: { desde: number; color: string }[] }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let mapa: import("leaflet").Map | null = null;
    let cancelado = false;
    (async () => {
      const mod = await import("leaflet");
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (cancelado || !caja.current) return;
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([7.2, -73.1], 9);
      mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 14, opacity: 0.6 }).addTo(m);
      const n = (nombre: string) => valores[nombre] ?? 0;
      await dibujarMunicipios(L, m, () => !cancelado, {
        destacar: true,
        encuadrar: true,
        relleno: (nombre) => escala.findLast((e) => n(nombre) >= e.desde)?.color ?? "#ffffff",
        detalle: (nombre) => `${nombre}: ${n(nombre).toLocaleString("es-CO")} ${unidad[n(nombre) === 1 ? 0 : 1]}`,
      });
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [valores, unidad, escala]);
  return <div ref={caja} role="region" aria-label="Mapa de los 13 municipios" className="z-0 h-[28rem] overflow-hidden rounded-lg border border-stone-200" />;
}
