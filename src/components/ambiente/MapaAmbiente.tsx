"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { alVerse, dibujarMunicipios, escapar } from "@/components/red-monitoreo/capa-municipios";

export type PuntoAmbiente = { lat: number; lon: number; titulo: string; lineas: string[]; color: string; radio?: number };
export type CapaAmbiente = "rios" | "areas" | "paramos";

const CAPAS: Record<CapaAmbiente, { archivo: string; color: string; fuente: string }> = {
  rios: { archivo: "/geo/hidrografia_cdmb.geojson", color: "#2f8fd0", fuente: "IDEAM" },
  paramos: { archivo: "/geo/paramos_cdmb.geojson", color: "#5e35b1", fuente: "Ministerio de Ambiente" },
  areas: { archivo: "/geo/areas_protegidas_cdmb.geojson", color: "#3f8f3a", fuente: "RUNAP" },
};
const PLURALES: Record<string, string> = {
  "Distritos Regionales de Manejo Integrado": "Distrito regional de manejo integrado",
  "Parques Naturales Regionales": "Parque natural regional",
  "Distritos de Conservación de Suelos": "Distrito de conservación de suelos",
};

const ficha = (titulo: string, lineas: string[]) => `<strong>${escapar(titulo)}</strong>${lineas.map((l) => `<br>${escapar(l)}`).join("")}`;

/** Mapa del micrositio: los 13 municipios, las capas pedidas y los puntos. Al tocar un elemento se abre su ficha. */
export function MapaAmbiente({ rotulo, puntos, capas, encuadre = "jurisdiccion" }: { rotulo: string; puntos?: PuntoAmbiente[]; capas?: CapaAmbiente[]; encuadre?: "jurisdiccion" | "puntos" }) {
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
      const m = L.map(caja.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([7.25, -73.1], 9);
      mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 17, opacity: 0.75 }).addTo(m);
      const alPuntos = encuadre === "puntos" && Boolean(puntos?.length);
      if (alPuntos) m.fitBounds(L.latLngBounds(puntos!.map((p) => [p.lat, p.lon] as [number, number])).pad(0.12), { maxZoom: 12 });
      await dibujarMunicipios(L, m, () => !cancelado, { destacar: !alPuntos, encuadrar: !alPuntos });
      if (cancelado) return;
      // Debajo de los límites y los nombres: lo que se sale de la jurisdicción queda aclarado.
      m.createPane("capas").style.zIndex = "345";
      for (const id of capas ?? []) {
        const { archivo, color, fuente } = CAPAS[id];
        const geo = (await fetch(archivo).then((r) => r.json()).catch(() => null)) as GeoJSON.FeatureCollection<GeoJSON.Geometry, { nombre?: string; tipo?: string }> | null;
        if (cancelado) return;
        if (!geo) continue;
        L.geoJSON(geo, {
          pane: "capas",
          style: (f) => (f?.geometry.type === "LineString" ? { color, weight: 3 } : { color, weight: 1.2, fillColor: color, fillOpacity: 0.35 }),
          onEachFeature: (f, c) => {
            const nombre = f.properties.nombre?.replace(/^Rio /, "Río ").replace("UMPALA - CAÑON DEL CHICAMOCHA", "Umpalá - Cañón del Chicamocha");
            if (!nombre || nombre === "<Null>") return;
            const tipo = f.properties.tipo ?? "";
            const clase = id === "paramos" ? "Páramo delimitado" : id === "areas" ? (PLURALES[tipo] ?? tipo) : "";
            c.bindPopup(ficha(nombre, [...(clase ? [clase] : []), `Fuente: ${fuente}`]));
          },
        }).addTo(m);
      }
      for (const p of puntos ?? []) {
        L.circleMarker([p.lat, p.lon], { radius: p.radio ?? 10, color: "#292524", weight: 1.5, fillColor: p.color, fillOpacity: 0.9 }).bindPopup(ficha(p.titulo, p.lineas)).addTo(m);
      }
    })();
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [puntos, capas, encuadre]);
  return <div ref={caja} role="region" aria-label={rotulo} className="z-0 h-[26rem] overflow-hidden rounded-xl border border-stone-200 bg-white lg:h-[36rem]" />;
}
