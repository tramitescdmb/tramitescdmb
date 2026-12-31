"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { alVerse, dibujarMunicipios, escapar as esc } from "@/components/red-monitoreo/capa-municipios";
import { useFichaEstacion, type PuntoFicha } from "@/components/red-monitoreo/FichaEstacion";

/** Una detección, con el texto que sale al tocarla: el lugar y, debajo, la fecha y la hora. */
export type PuntoMapa = { lat: number; lon: number; lugar: string; cuando: string };

/** Los 13 municipios, más oscuros cuantas más detecciones, con cada una en su lugar y las estaciones del aire. Sin `escala`, sin color. */
export function MapaIncendios({ puntos, municipios, escala, estaciones }: { puntos: PuntoMapa[]; municipios: Record<string, number>; escala?: { desde: number; color: string }[]; estaciones: (PuntoFicha & { lat: number; lon: number })[] }) {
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
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([7.2, -73.1], 9);
      mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap. Incendios: NASA FIRMS", maxZoom: 15 }).addTo(m);
      await dibujarMunicipios(L, m, () => !cancelado, { destacar: true, encuadrar: true, relleno: escala && ((nombre) => escala.findLast((e) => (municipios[nombre] ?? 0) >= e.desde)?.color ?? "#ffffff"), detalle: (nombre) => `${nombre}: ${municipios[nombre] ? `${municipios[nombre].toLocaleString("es-CO")} ${municipios[nombre] === 1 ? "detección" : "detecciones"}` : "ninguna detección"}` });
      if (cancelado || !caja.current) return;
      for (const p of puntos) {
        const texto = `<b>${esc(p.lugar)}</b><br>${esc(p.cuando)}`;
        L.circleMarker([p.lat, p.lon], { radius: puntos.length > 100 ? 3 : 6, color: "#ffffff", weight: puntos.length > 100 ? 0.5 : 1, fillColor: "#7f1d1d", fillOpacity: 0.95 }).bindTooltip(texto).bindPopup(texto).addTo(m);
      }
      for (const e of estaciones) unir(L.circleMarker([e.lat, e.lon], { radius: 6, color: "#ffffff", weight: 1.5, fillColor: "#40ab85", fillOpacity: 1 }).bindTooltip(`Estación ${esc(e.nombre.replace(/^ESTACI[OÓ]N /i, ""))}`).addTo(m), e, caja.current.clientWidth);
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [puntos, municipios, escala, estaciones, unir]);
  return (
    <>
      <div ref={caja} data-guia="mapa" role="region" aria-label="Mapa de puntos de calor en los 13 municipios" className="z-0 h-[32rem] overflow-hidden rounded-lg border border-stone-200" />
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-stone-600">
        {[
          ["#7f1d1d", "Punto de calor: al tocarlo se muestran la vereda, la fecha y la hora"],
          ["#40ab85", "Estación del aire"],
        ].map(([color, texto]) => (
          <li key={texto} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-full [print-color-adjust:exact]" style={{ backgroundColor: color }} aria-hidden />
            {texto}
          </li>
        ))}
        {escala?.map((e, i) => (
          <li key={e.desde} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-sm border border-stone-400 [print-color-adjust:exact]" style={{ backgroundColor: e.color }} aria-hidden />
            {i === 0 ? "Municipio con " : ""}
            {escala[i + 1] ? `${e.desde} a ${escala[i + 1].desde - 1}` : `${e.desde} o más`}
          </li>
        ))}
      </ul>
      {ficha}
    </>
  );
}
