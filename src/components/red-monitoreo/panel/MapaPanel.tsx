"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { dibujarMunicipios, escapar } from "@/components/red-monitoreo/capa-municipios";
import { tono } from "@/components/red-monitoreo/panel/Graficos";
import { numero } from "@/lib/red-monitoreo-estadistica";
import type { Punto } from "@/lib/red-monitoreo-panel";

export type PuntoMapa = Punto & { lat: number; lon: number };

/** Estaciones como puntos, o municipios coloreados. El verde es más oscuro cuanto mayor es el valor. */
/** Ancho del mapa al imprimir, por columnas de la pieza: el de la hoja carta o A4, más angosta que la pantalla. */
const EN_PAPEL = { 1: 190, 2: 420, 3: 660 };

export function MapaPanel({ puntos, municipios, unidad, elegida, alElegir, ancho, imprimir }: { puntos: PuntoMapa[]; municipios: Punto[] | null; unidad: string; elegida?: string; alElegir?: (clave: string) => void; ancho: 1 | 2 | 3; imprimir?: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const elegir = useRef(alElegir);
  useEffect(() => {
    elegir.current = alElegir;
  });
  const datos = JSON.stringify([puntos, municipios]);
  useEffect(() => {
    const [ps, ms] = JSON.parse(datos) as [PuntoMapa[], Punto[] | null];
    const vs = (ms ?? ps).map((p) => p.valor);
    const [min, max] = [Math.min(...vs), Math.max(...vs)];
    let mapa: import("leaflet").Map | null = null;
    let vigente = true;
    (async () => {
      const mod = await import("leaflet");
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (!vigente || !caja.current) return;
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([7.25, -73.1], 9);
      mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(m);
      const de = new Map(ms?.map((p) => [p.clave, p]));
      const texto = (p: Punto) => `${p.etiqueta}: ${numero(p.valor)} ${unidad}`;
      await dibujarMunicipios(L, m, () => vigente, {
        destacar: true,
        encuadrar: true,
        ...(ms && { relleno: (n: string) => (de.has(n) ? mezclar(tono(de.get(n)!.valor, min, max).fondo) : "#e7e5e4"), detalle: (n: string) => (de.has(n) ? texto(de.get(n)!) : `${n}: sin datos`) }),
      });
      if (!vigente) return;
      for (const p of ms ? [] : ps) {
        const otra = elegida && elegida !== p.clave;
        L.circleMarker([p.lat, p.lon], { radius: elegida === p.clave ? 10 : 8, color: "#1c1917", weight: elegida === p.clave ? 2.5 : 1, opacity: otra ? 0.35 : 1, fillColor: mezclar(tono(p.valor, min, max).fondo), fillOpacity: otra ? 0.35 : 1 })
          .bindTooltip(escapar(texto(p)))
          .on("click", () => elegir.current?.(p.clave))
          .addTo(m);
      }
    })();
    return () => {
      vigente = false;
      mapa?.remove();
    };
    // Con otro ancho se dibuja de nuevo, para que quede encuadrado.
  }, [datos, unidad, elegida, ancho, imprimir]);
  return (
    <>
      <div ref={caja} role="region" aria-label="Mapa" className="z-0 mx-auto h-64 overflow-hidden rounded-md border border-stone-200" style={imprimir ? { width: EN_PAPEL[ancho] } : undefined} />
      <p className="mt-1 text-xs text-stone-600">Más oscuro es un valor mayor, en {unidad}.</p>
    </>
  );
}

/** El verde con transparencia, sobre blanco: en el mapa se vería el fondo. */
function mezclar(rgba: string) {
  const a = Number(rgba.match(/\/ ([\d.]+)/)![1]);
  return `rgb(${[95, 189, 152].map((c) => Math.round(255 - (255 - c) * a)).join(",")})`;
}
