import type * as Leaflet from "leaflet";
import { cargarJurisdiccionCdmb } from "@/lib/jurisdiccion-cdmb";

export const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Espera a que la caja se vea: un mapa creado en un resultado que aún no se abre queda mal encuadrado. */
export const alVerse = (caja: HTMLElement) =>
  new Promise<void>((listo) => {
    const o = new ResizeObserver(() => {
      if (!caja.clientWidth || !caja.clientHeight) return;
      o.disconnect();
      listo();
    });
    o.observe(caja);
  });

const VERDE = "#40ab85";
/** Más lejos, los nombres de los 13 municipios se enciman. */
const ZOOM_NOMBRES = 8.5;

type Opciones = {
  /** Color de relleno de un municipio; sin él, verde tenue. */
  relleno?: (nombre: string) => string;
  /** Texto al pasar el cursor. */
  detalle?: (nombre: string) => string;
  /** Aclara lo que queda por fuera de la jurisdicción. */
  destacar?: boolean;
  /** Encuadra el mapa en la jurisdicción. */
  encuadrar?: boolean;
  /** Municipio escogido: se dibuja con el borde grueso. */
  resaltado?: string;
};

/** Dibuja en un mapa los 13 municipios de la jurisdicción de la CDMB con sus nombres. `vigente` dice si el mapa sigue en pantalla. */
export async function dibujarMunicipios(L: typeof Leaflet, m: Leaflet.Map, vigente: () => boolean, { relleno, detalle, destacar, encuadrar, resaltado }: Opciones = {}): Promise<void> {
  const geo = (await cargarJurisdiccionCdmb().catch(() => null)) as unknown as GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { nombre: string }> | null;
  if (!geo?.features || !vigente()) return;
  if (!m.getPane("municipios")) {
    m.createPane("municipios").style.zIndex = "350";
    m.createPane("nombres").style.zIndex = "380";
  }
  if (destacar) {
    const anillos = geo.features.flatMap(({ geometry: g }) => (g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]))).map((a) => a.map(([lon, lat]): [number, number] => [lat, lon]));
    L.polygon([[[-20, -110], [-20, -40], [35, -40], [35, -110]], ...anillos], { pane: "municipios", stroke: false, fillColor: "#f5f5f4", fillOpacity: 0.65, interactive: false }).addTo(m);
  }
  const capa = L.geoJSON(geo, {
    pane: "municipios",
    interactive: Boolean(detalle),
    style: (f) => ({ color: VERDE, weight: 1.5, opacity: 0.9, fillColor: relleno ? relleno(f!.properties.nombre) : VERDE, fillOpacity: relleno ? 0.9 : 0.06, ...(f!.properties.nombre === resaltado && { color: "#1c1917", weight: 4, opacity: 1 }) }),
    onEachFeature: (f, c) => {
      if (detalle) c.bindTooltip(escapar(detalle(f.properties.nombre)), { sticky: true });
    },
  }).addTo(m);
  if (encuadrar) m.fitBounds(capa.getBounds(), { padding: [10, 10] });
  // Encima de los vecinos, para que su borde se vea completo.
  capa.eachLayer((c) => {
    const l = c as Leaflet.Polygon & { feature: GeoJSON.Feature<GeoJSON.Polygon, { nombre: string }> };
    if (l.feature.properties.nombre === resaltado) l.bringToFront();
  });

  const nombres = L.layerGroup();
  capa.eachLayer((c) => {
    const { feature, getBounds } = c as Leaflet.Polygon & { feature: GeoJSON.Feature<GeoJSON.Polygon, { nombre: string }> };
    L.tooltip({ pane: "nombres", permanent: true, direction: "center", className: "nv-etiqueta-municipio", interactive: false }).setLatLng(getBounds.call(c).getCenter()).setContent(escapar(feature.properties.nombre)).addTo(nombres);
  });
  const mostrar = () => (m.getZoom() >= ZOOM_NOMBRES ? nombres.addTo(m) : nombres.remove());
  m.on("zoomend", mostrar);
  mostrar();
}
