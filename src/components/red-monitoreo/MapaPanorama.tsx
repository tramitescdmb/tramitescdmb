"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Minus, Plus } from "lucide-react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { CAPAS_CONTEXTO, type CapaContextoId } from "@/lib/capas-contexto";
import { cargarJurisdiccionCdmb, puntoEnGeometria, type GeometriaPoligono } from "@/lib/jurisdiccion-cdmb";
import { CLASES, type Cercano } from "@/lib/red-monitoreo-cruce";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { fichaTramite, htmlFicha, type Ficha } from "@/lib/red-monitoreo-fichas-mapa";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { colorColumna, SIN_DATO } from "@/lib/red-monitoreo-panorama-vistas";
import { escapar } from "@/components/red-monitoreo/capa-municipios";

const CENTRO: [number, number] = [7.12, -73.1];
const ACERCAR_NOMBRES = 8.5;
/** Radio en píxeles del círculo de mayor carga, y cuántos llevan su cifra al lado. */
const RADIO_CARGA = 26;
const CON_CIFRA = 3;

/** Trámites de `cerca` que llevan número en el mapa y en la lista del panel. */
export const NUMERADOS = 5;
/** Un punto o una zona abierta: su límite, los trámites que quedan dentro y los puntos que se rotulan. */
export type Entorno = { id: string; lat: number; lon: number; km: number; cerca: Cercano[]; puntos?: { id: string; rotulo: string; lat: number; lon: number; color: string; ficha?: Ficha }[] };
/** Una zona por visitar, con su número. */
export type MarcaZona = { id: string; n: number; lat: number; lon: number; fondo: string; texto: string; titulo: string };

type Municipios = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { nombre: string }>;
type Props = {
  puntos: PuntoPanorama[];
  /** Relleno de cada municipio. Null: solo el límite. */
  colores: Record<string, string | null> | null;
  elegido: string | null;
  alElegir: (municipio: string | null, punto: PuntoPanorama | null) => void;
  capas: { agua: boolean; aire: boolean };
  /** Círculos con la carga contaminante de cada punto, en vez de su índice. */
  carga?: boolean;
  entorno?: Entorno | null;
  zonas: MarcaZona[];
  alTocarZona: (id: string) => void;
  /** Polígonos de contexto que se dibujan sobre los municipios. */
  contexto: readonly CapaContextoId[];
  fichaPunto: (p: PuntoPanorama) => Ficha;
  fichaMunicipio: (nombre: string) => Ficha;
  className?: string;
};

const circulo = (texto: string, fondo: string, color: string, tamano: number) => `<span style="display:flex;width:${tamano}px;height:${tamano}px;align-items:center;justify-content:center;border-radius:9999px;background:${fondo};color:${color};border:1.5px solid #1c1917;font:700 ${Math.round(tamano * 0.42)}px system-ui,sans-serif">${escapar(texto)}</span>`;

/** Los 13 municipios en un mapa plano, con calles y ríos. Al tocar un municipio, un punto o un trámite se abre su ficha. */
export function MapaPanorama({ puntos, colores, elegido, alElegir, capas, carga = false, entorno = null, zonas, alTocarZona, contexto, fichaPunto, fichaMunicipio, className = "" }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const [listo, setListo] = useState<{ L: typeof Leaflet; m: Leaflet.Map; municipios: Municipios } | null>(null);
  const [falla, setFalla] = useState(false);
  /** Se está atendiendo un toque sobre un punto: el mapa no se mueve al municipio de ese punto. */
  const tocando = useRef(false);
  const actual = useRef({ alElegir, alTocarZona, fichaPunto, fichaMunicipio, conEntorno: entorno !== null });
  useEffect(() => void (actual.current = { alElegir, alTocarZona, fichaPunto, fichaMunicipio, conEntorno: entorno !== null }));

  useEffect(() => {
    let vigente = true;
    let mapa: Leaflet.Map | null = null;
    let medida: ResizeObserver | null = null;
    (async () => {
      const [mod, geo, rios] = await Promise.all([import("leaflet"), cargarJurisdiccionCdmb(), fetch("/geo/hidrografia_cdmb.geojson").then((r) => r.json() as Promise<GeoJSON.FeatureCollection>)]);
      if (!vigente || !caja.current) return;
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      const m = L.map(caja.current, { zoomControl: false, scrollWheelZoom: false, zoomSnap: 0.25 }).setView(CENTRO, 9);
      mapa = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "Base © OpenStreetMap. Límites y ríos: IGAC, IDEAM", maxZoom: 19, opacity: 0.65 }).addTo(m);
      for (const [nombre, z] of [["municipios", "350"], ["contexto", "355"], ["rios", "360"], ["nombres", "380"], ["puntos", "430"]]) m.createPane(nombre).style.zIndex = z;
      L.geoJSON(rios, { pane: "rios", filter: (f) => f.geometry.type === "LineString", style: { color: "#2f86c5", weight: 2, opacity: 0.8 }, onEachFeature: (f, c) => { if (f.properties?.nombre) c.bindTooltip(escapar(f.properties.nombre), { sticky: true }); } }).addTo(m);
      medida = new ResizeObserver(() => m.invalidateSize());
      medida.observe(caja.current);
      setListo({ L, m, municipios: geo as unknown as Municipios });
    })().catch((e) => {
      console.error("No se pudo dibujar el mapa:", e);
      if (vigente) setFalla(true);
    });
    return () => {
      vigente = false;
      medida?.disconnect();
      mapa?.remove();
    };
  }, []);

  const abrir = (L: typeof Leaflet, m: Leaflet.Map, lugar: Leaflet.LatLngExpression, ficha: Ficha) => void L.popup({ maxWidth: 270, minWidth: 210, autoPanPaddingTopLeft: [16, 56], autoPanPaddingBottomRight: [16, 16] }).setLatLng(lugar).setContent(htmlFicha(ficha)).openOn(m);

  // Municipios, con los polígonos de contexto encima.
  useEffect(() => {
    if (!listo) return;
    const { L, m, municipios } = listo;
    let vigente = true;
    const grupo = L.layerGroup().addTo(m);
    const tocar = (nombre: string, lugar: Leaflet.LatLng, adicional: [string, string][] = []) => {
      // Con una zona o un punto abierto, un toque fuera de las marcas no lo cierra.
      if (actual.current.conEntorno) return;
      flushSync(() => actual.current.alElegir(nombre, null));
      const ficha = actual.current.fichaMunicipio(nombre);
      abrir(L, m, lugar, { ...ficha, filas: [...adicional, ...ficha.filas] });
    };
    const capa = L.geoJSON(municipios, {
      pane: "municipios",
      style: (f) => {
        const { nombre } = f!.properties;
        return { color: nombre === elegido ? "#1c1917" : "#2b8a68", weight: nombre === elegido ? 3 : 1.4, fillColor: colores ? (colores[nombre] ?? SIN_DATO) : "#82c9ab", fillOpacity: colores ? 0.72 : nombre === elegido ? 0.22 : 0.08 };
      },
      onEachFeature: (f, c) => c.on("click", (e: Leaflet.LeafletMouseEvent) => tocar(f.properties.nombre, e.latlng)),
    }).addTo(grupo);
    const nombres = L.layerGroup();
    capa.eachLayer((c) => {
      const { feature } = c as Leaflet.Polygon & { feature: Municipios["features"][number] };
      const { nombre } = feature.properties;
      if (nombre === elegido) (c as Leaflet.Polygon).bringToFront();
      L.tooltip({ pane: "nombres", permanent: true, direction: "center", className: `nv-etiqueta-municipio ${nombre === elegido ? "municipio-elegido" : ""}`, interactive: false }).setLatLng((c as Leaflet.Polygon).getBounds().getCenter()).setContent(escapar(nombre)).addTo(nombres);
    });
    const mostrar = () => (m.getZoom() >= ACERCAR_NOMBRES || window.innerWidth >= 640 ? nombres.addTo(grupo) : grupo.removeLayer(nombres));
    m.on("zoomend", mostrar);
    mostrar();
    for (const c of CAPAS_CONTEXTO.filter((x) => contexto.includes(x.id))) {
      fetch(c.archivo).then((r) => r.json() as Promise<GeoJSON.FeatureCollection>).then((geo) => {
        if (!vigente) return;
        L.geoJSON(geo, {
          pane: "contexto",
          style: { color: c.color, weight: 1.2, fillColor: c.color, fillOpacity: 0.3 },
          onEachFeature: (f, l) => {
            const nombre = String(f.properties?.nombre ?? c.etiqueta);
            l.bindTooltip(escapar(nombre), { sticky: true });
            l.on("click", (e: Leaflet.LeafletMouseEvent) => {
              const suyo = municipios.features.find((x) => puntoEnGeometria(e.latlng.lat, e.latlng.lng, x.geometry as unknown as GeometriaPoligono))?.properties.nombre;
              const fila: [string, string] = [c.etiqueta, nombre];
              if (suyo) tocar(suyo, e.latlng, [fila]);
            });
          },
        }).addTo(grupo);
      }).catch((e) => console.error(`No se pudo cargar la capa «${c.etiqueta}»:`, e));
    }
    return () => {
      vigente = false;
      m.off("zoomend", mostrar);
      grupo.remove();
    };
  }, [listo, colores, elegido, contexto]);

  // Estaciones y puntos de monitoreo, o la carga de cada punto.
  const conEntorno = entorno !== null;
  useEffect(() => {
    if (!listo) return;
    const { L, m } = listo;
    m.closePopup();
    const grupo = L.layerGroup().addTo(m);
    const tocar = (p: PuntoPanorama) => {
      tocando.current = true;
      flushSync(() => actual.current.alElegir(p.municipio, p));
      tocando.current = false;
      // Con el entorno abierto, el punto lleva su rótulo y el panel de al lado trae el resto.
      if (!actual.current.conEntorno) abrir(L, m, [p.lat, p.lon], actual.current.fichaPunto(p));
    };
    if (carga) {
      const con = puntos.flatMap((p) => (p.carga ? [{ p, c: p.carga }] : [])).sort((a, b) => b.c.kg - a.c.kg);
      const mayor = con[0]?.c.kg || 1;
      con.forEach(({ p, c }, i) => {
        const cifra = `${p.codigo}: ${c.menorQue ? "menos de " : ""}${kilos(c.kg)} kg/día`;
        const fijo = !conEntorno && i < CON_CIFRA;
        const r = conEntorno ? 8 : Math.max(5, Math.sqrt(c.kg / mayor) * RADIO_CARGA);
        L.circleMarker([p.lat, p.lon], { pane: "puntos", radius: r, color: "#1c1917", weight: 1, fillColor: colorColumna(c), fillOpacity: 0.85 }).bindTooltip(escapar(cifra), { permanent: fijo, direction: "right", offset: [r, 0], className: fijo ? "rotulo-mapa" : "" }).on("click", () => tocar(p)).addTo(grupo);
      });
    } else {
      for (const p of puntos) {
        if (p.red === "AIRE" ? !capas.aire : !capas.agua) continue;
        const capa = p.red === "AIRE" ? L.marker([p.lat, p.lon], { alt: `${p.nombre}: ${p.valor}`, icon: L.divIcon({ className: "", iconSize: [28, 28], html: circulo(p.valor, p.categoria.fondo, p.categoria.texto, 28) }) }) : L.circleMarker([p.lat, p.lon], { pane: "puntos", radius: 7, color: "#1c1917", weight: 1, fillColor: p.categoria.fondo, fillOpacity: 1 });
        capa.bindTooltip(`<strong>${escapar(p.nombre.includes(p.codigo) || p.red === "AIRE" ? p.nombre : `${p.codigo}, ${p.nombre}`)}</strong><br>${escapar(p.rotulo ?? (p.red === "AIRE" ? "ICA del aire" : "ICA7"))}: ${escapar(p.valor)}, ${escapar(p.categoria.nombre.toLowerCase())}`).on("click", () => tocar(p)).addTo(grupo);
      }
    }
    return () => void grupo.remove();
  }, [listo, puntos, carga, capas.agua, capas.aire, conEntorno]);

  // Zonas por visitar o, si hay un punto o una zona abierta, lo que tiene alrededor.
  useEffect(() => {
    if (!listo) return;
    const { L, m } = listo;
    const grupo = L.layerGroup().addTo(m);
    if (!entorno) {
      for (const z of zonas) L.marker([z.lat, z.lon], { alt: z.titulo, zIndexOffset: -z.n, icon: L.divIcon({ className: "", iconSize: [28, 28], html: circulo(String(z.n), z.fondo, z.texto, 28) }) }).bindTooltip(escapar(z.titulo)).on("click", () => actual.current.alTocarZona(z.id)).addTo(grupo);
    } else {
      m.closePopup();
      const { km, cerca, puntos: suyos = [] } = entorno;
      const aro = L.circle([entorno.lat, entorno.lon], { pane: "puntos", radius: km * 1000, color: "#1c4a36", weight: 2, fill: false, interactive: false }).addTo(grupo);
      m.fitBounds(aro.getBounds(), { padding: [24, 24], animate: false });
      L.tooltip({ permanent: true, direction: "bottom", className: "rotulo-mapa", interactive: false }).setLatLng([aro.getBounds().getSouth(), entorno.lon]).setContent(`Límite de ${km} km`).addTo(grupo);
      // Del último al primero, para que los numerados queden encima.
      cerca.map((t, i) => ({ t, i })).reverse().forEach(({ t, i }) => {
        const { color } = CLASES[t.clase];
        const marca = i < NUMERADOS ? L.marker([t.lat, t.lon], { alt: `Trámite ${i + 1}: ${t.tipo}`, icon: L.divIcon({ className: "", iconSize: [24, 24], html: circulo(String(i + 1), color, "#ffffff", 24) }) }) : L.circleMarker([t.lat, t.lon], { pane: "puntos", radius: 6, color: "#ffffff", weight: 1.5, fillColor: color, fillOpacity: 1 });
        marca.bindTooltip(escapar(`${t.tipo}, ${t.numero}`)).on("click", () => abrir(L, m, [t.lat, t.lon], fichaTramite(t))).addTo(grupo);
      });
      for (const [i, p] of suyos.entries()) {
        const { rotulo } = p;
        // Un rótulo a cada lado: los puntos de una zona suelen quedar juntos.
        const lado = i % 2 ? 1 : -1;
        L.marker([p.lat, p.lon], { alt: rotulo, zIndexOffset: 1000, icon: L.divIcon({ className: "", iconSize: [18, 18], html: `<span style="display:block;width:18px;height:18px;border-radius:4px;border:2px solid #1c1917;background:${p.color}"></span>` }) })
          .bindTooltip(escapar(rotulo), { permanent: true, direction: lado < 0 ? "left" : "right", offset: [10 * lado, 0], className: "rotulo-mapa" })
          .on("click", () => p.ficha && abrir(L, m, [p.lat, p.lon], p.ficha))
          .addTo(grupo);
      }
    }
    return () => void grupo.remove();
  }, [listo, entorno, zonas]);

  // Sin un punto o una zona abierta, el mapa encuadra el municipio elegido o toda la jurisdicción.
  useEffect(() => {
    if (!listo || conEntorno || tocando.current) return;
    const { L, m, municipios } = listo;
    const suyos = municipios.features.filter((f) => !elegido || f.properties.nombre === elegido);
    m.fitBounds(L.geoJSON({ ...municipios, features: suyos } as Municipios).getBounds(), { padding: [16, 16], animate: false });
  }, [listo, elegido, conEntorno]);

  return (
    <div className={`relative isolate overflow-hidden ${className}`}>
      <div ref={caja} className="absolute inset-0 z-0 bg-stone-100" role="region" aria-label="Mapa de la jurisdicción con sus municipios, puntos de monitoreo y trámites" />
      {listo && (
        <div className="absolute bottom-6 right-3 z-10 flex flex-col gap-1 print:hidden">
          {([["Acercar", 1, Plus], ["Alejar", -1, Minus]] as const).map(([rotulo, pasos, Signo]) => (
            <button key={rotulo} type="button" aria-label={rotulo} title={rotulo} onClick={() => listo.m.setZoom(listo.m.getZoom() + pasos)} className="flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-50">
              <Signo className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {!listo && <p className="absolute inset-0 z-10 flex items-center justify-center bg-stone-50 px-6 text-center text-sm text-stone-600">{falla ? "No se pudo cargar el mapa. Recargue la página." : "Cargando el mapa de la jurisdicción"}</p>}
    </div>
  );
}
