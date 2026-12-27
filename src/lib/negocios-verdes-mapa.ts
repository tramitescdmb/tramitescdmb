/**
 * Geovisor público de Negocios Verdes (puro, sin base de datos): puntos del mapa, filtro en el
 * navegador y descargas. Solo usa campos de NegocioPublico, que ya es la lista blanca de lo público.
 */
import Papa from "papaparse";
import { normalizarTexto, type NegocioPublico } from "@/lib/negocios-verdes";

export type PuntoMapaNV = {
  slug: string;
  nombre: string;
  municipio: string;
  vereda: string | null;
  lat: number;
  lng: number;
  descripcionCorta: string | null;
  fotoUrl: string | null;
  categoria: { nombre: string; slug: string; icono: string | null } | null;
  categorias: string[];
  /** Categorías de fácil búsqueda (slugs). */
  tipos: string[];
  avalado: boolean;
  selloMarca: boolean;
  emprendimientoVerde: boolean;
  /** Texto sin tildes para buscar por palabras. */
  texto: string;
};

/** Caja de la jurisdicción con margen: un punto fuera de ella es un error de digitación y no se dibuja. */
const CAJA = { latMin: 6.5, latMax: 7.9, lngMin: -73.6, lngMax: -72.4 };

export function coordenadaEnJurisdiccion(lat: number | null, lng: number | null): boolean {
  return lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && lat >= CAJA.latMin && lat <= CAJA.latMax && lng >= CAJA.lngMin && lng <= CAJA.lngMax;
}

export function aPuntoMapa(n: NegocioPublico): PuntoMapaNV | null {
  if (!coordenadaEnJurisdiccion(n.latitud, n.longitud)) return null;
  return {
    slug: n.slug,
    nombre: n.nombre,
    municipio: n.municipio,
    vereda: n.vereda,
    lat: n.latitud!,
    lng: n.longitud!,
    descripcionCorta: n.descripcionCorta,
    fotoUrl: n.fotoPortadaUrl,
    categoria: n.categoria ? { nombre: n.categoria.nombre, slug: n.categoria.slug, icono: n.categoria.icono } : null,
    categorias: n.categorias.map((c) => c.slug),
    tipos: (n.categoriasBusqueda ?? []).map((c) => c.slug),
    avalado: n.avalado,
    selloMarca: n.selloMarca,
    emprendimientoVerde: n.emprendimientoVerde,
    texto: normalizarTexto(
      [n.nombre, n.descripcionCorta, n.municipio, n.vereda, n.producto, ...n.categorias.map((c) => c.nombre), ...n.subcategorias.map((s) => s.nombre), ...n.actividades.map((a) => a.nombre), ...(n.categoriasBusqueda ?? []).map((c) => c.nombre)].join(" ")
    ),
  };
}

export type FiltroMapaNV = { q: string; municipio: string; categoria: string; tipo?: string; reconocimiento: "" | "avalado" | "sello" | "emprendimiento" };

export function filtrarPuntos(puntos: PuntoMapaNV[], f: FiltroMapaNV): PuntoMapaNV[] {
  const palabras = normalizarTexto(f.q).split(" ").filter(Boolean);
  return puntos.filter(
    (p) =>
      (!f.municipio || p.municipio === f.municipio) &&
      (!f.categoria || p.categorias.includes(f.categoria)) &&
      (!f.tipo || p.tipos.includes(f.tipo)) &&
      (f.reconocimiento !== "avalado" || p.avalado) &&
      (f.reconocimiento !== "sello" || p.selloMarca) &&
      (f.reconocimiento !== "emprendimiento" || p.emprendimientoVerde) &&
      palabras.every((w) => p.texto.includes(w))
  );
}

/** Color fijo por categoría (las tres oficiales del PNNV y un gris para lo demás). */
export function colorCategoria(slug: string | undefined): string {
  if (!slug) return "#6B7280";
  if (slug.startsWith("bioproductos")) return "#2E7D32";
  if (slug.startsWith("ecoproductos")) return "#0277BD";
  if (slug.includes("calidad-ambiental")) return "#EF6C00";
  return "#6B7280";
}

const propiedades = (p: PuntoMapaNV, base: string) => ({
  nombre: p.nombre,
  municipio: p.municipio,
  vereda: p.vereda,
  categoria: p.categoria?.nombre ?? null,
  avalado: p.avalado,
  sello_marca: p.selloMarca,
  emprendimiento_verde: p.emprendimientoVerde,
  ficha: `${base}/negocios-verdes/negocio/${encodeURIComponent(p.slug)}`,
});

export function puntosGeoJSON(puntos: PuntoMapaNV[], base: string): string {
  return JSON.stringify({
    type: "FeatureCollection",
    features: puntos.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: propiedades(p, base) })),
  });
}

export function puntosCsv(puntos: PuntoMapaNV[], base: string): string {
  const filas = puntos.map((p) => {
    const o = propiedades(p, base);
    return [o.nombre, o.municipio, o.vereda ?? "", o.categoria ?? "", p.lat, p.lng, o.avalado ? "SI" : "NO", o.sello_marca ? "SI" : "NO", o.emprendimiento_verde ? "SI" : "NO", o.ficha].map((v) => {
      const t = String(v);
      return /^[=+\-@\t\r]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t) ? `'${t}` : t;
    });
  });
  return "﻿" + Papa.unparse({ fields: ["nombre", "municipio", "vereda", "categoria", "latitud", "longitud", "avalado", "sello_marca", "emprendimiento_verde", "ficha"], data: filas }, { delimiter: ";" });
}

const escHtml = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Informe imprimible (HTML con botón «Imprimir / Guardar como PDF») de los negocios de la vista o de
 * una zona medida. Mismo esquema que el reporte del Visor de trámites; solo usa campos públicos.
 */
export function htmlInformeNV(opts: {
  titulo: string;
  puntos: PuntoMapaNV[];
  base: string;
  zona?: [number, number][];
  areaM2?: number;
  perimetroM?: number;
  filtros?: string[];
  hoy?: string;
}): string {
  const { titulo, puntos, base, zona = [], areaM2, perimetroM, filtros = [] } = opts;
  const hoy = opts.hoy ?? new Date().toISOString().slice(0, 10);
  const marcadores = puntos.map((p) => [p.lat, p.lng, `${p.nombre} — ${p.municipio}`]);
  // JSON dentro de <script>: se escapa «<» para que ningún nombre cierre la etiqueta.
  const js = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  const hayMapa = zona.length > 0 || marcadores.length > 0;
  const mapa = !hayMapa
    ? ""
    : `<div id="mapa" class="mapa"></div>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"/>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
(function(){
  var zona = ${js(zona)}, puntos = ${js(marcadores)};
  var m = L.map('mapa', {scrollWheelZoom:false});
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {maxZoom:19, attribution:'Imágenes &copy; Esri, Maxar, Earthstar Geographics'}).addTo(m);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    {maxZoom:19}).addTo(m);
  var grupo = [];
  if (zona.length >= 3) grupo.push(L.polygon(zona, {color:'#40ab85', weight:2, fillOpacity:0.10}).addTo(m));
  puntos.forEach(function(x){
    grupo.push(L.circleMarker([x[0], x[1]], {radius:6, color:'#ffffff', fillColor:'#40ab85', fillOpacity:0.95, weight:2}).addTo(m).bindPopup(x[2]));
  });
  if (grupo.length) m.fitBounds(L.featureGroup(grupo).getBounds().pad(0.15));
  else m.setView([7.12,-73.1], 10);
})();
</script>`;

  const contar = (claves: string[]) => {
    const mapaConteo = new Map<string, number>();
    for (const c of claves) mapaConteo.set(c, (mapaConteo.get(c) ?? 0) + 1);
    return [...mapaConteo.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
  };
  const porMunicipio = contar(puntos.map((p) => p.municipio || "Sin municipio"));
  const porCategoria = contar(puntos.map((p) => p.categoria?.nombre ?? "Sin categoría"));
  const reconocimientos = [
    ["avalados", puntos.filter((p) => p.avalado).length],
    ["con sello de marca", puntos.filter((p) => p.selloMarca).length],
    ["emprendimientos verdes", puntos.filter((p) => p.emprendimientoVerde).length],
  ] as const;
  const ordenados = [...puntos].sort((a, b) => a.municipio.localeCompare(b.municipio, "es") || a.nombre.localeCompare(b.nombre, "es"));
  const filas = ordenados
    .map(
      (p) =>
        `<tr><td>${escHtml(p.nombre)}</td><td>${escHtml(p.categoria?.nombre ?? "")}</td><td>${escHtml(p.municipio)}</td>` +
        `<td>${escHtml(p.vereda ?? "")}</td><td>${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</td>` +
        `<td><a href="${escHtml(`${base}/negocios-verdes/negocio/${encodeURIComponent(p.slug)}`)}">ficha</a></td></tr>`,
    )
    .join("\n");

  return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${escHtml(titulo)} — Negocios Verdes CDMB</title>
<style>
  body{font:14px/1.5 system-ui,Segoe UI,Roboto,sans-serif;color:#1a1a1a;max-width:900px;margin:24px auto;padding:0 16px}
  h1{font-size:20px;margin:0 0 4px} .sub{color:#666;margin:0 0 12px}
  .kpis{display:flex;flex-wrap:wrap;gap:12px;margin:16px 0}
  .kpi{border:1px solid #ddd;border-radius:8px;padding:10px 14px;min-width:120px}
  .kpi b{display:block;font-size:20px;color:#0b7a2a}
  table{border-collapse:collapse;width:100%;margin-top:12px;font-size:12.5px}
  th,td{border:1px solid #e2e2e2;padding:6px 8px;text-align:left;vertical-align:top}
  th{background:#eefaf1}
  h2{font-size:15px;margin:22px 0 6px;border-bottom:2px solid #82c9ab;padding-bottom:2px}
  ul{margin:6px 0 0 18px}
  .pie{color:#888;font-size:11px;margin-top:28px;border-top:1px solid #ddd;padding-top:8px}
  .mapa{width:100%;height:360px;border:1px solid #ddd;border-radius:8px;margin-top:8px}
  .btn{display:inline-block;margin:8px 0;padding:8px 16px;background:#b6dfcd;color:#042f1f;border:0;border-radius:6px;font:inherit;cursor:pointer}
  @media print{a{color:inherit;text-decoration:none} .btn{display:none} .mapa{height:300px}}
</style></head><body>
<h1>${escHtml(titulo)}</h1>
<p class="sub">Visor de Negocios Verdes — CDMB · generado el ${hoy}</p>
${filtros.length ? `<p class="sub">Filtros: ${filtros.map(escHtml).join(" · ")}</p>` : ""}
<button class="btn" onclick="window.print()">Imprimir / Guardar como PDF</button>
${mapa}
<div class="kpis">
  <div class="kpi"><b>${puntos.length}</b>negocios verdes</div>
  <div class="kpi"><b>${porMunicipio.length}</b>municipios</div>
${areaM2 !== undefined ? `  <div class="kpi"><b>${(areaM2 / 1e6).toFixed(2)}</b>km² de área</div>` : ""}
${perimetroM !== undefined ? `  <div class="kpi"><b>${(perimetroM / 1000).toFixed(2)}</b>km de perímetro</div>` : ""}
</div>
${puntos.length === 0 ? "" : `<h2>Reconocimientos</h2><ul>${reconocimientos.map(([t, n]) => `<li>${n} ${t}</li>`).join("")}</ul>`}
${porMunicipio.length === 0 ? "" : `<h2>Por municipio</h2><ul>${porMunicipio.map(([m, n]) => `<li>${escHtml(m)}: ${n}</li>`).join("")}</ul>`}
${porCategoria.length === 0 ? "" : `<h2>Por categoría</h2><ul>${porCategoria.map(([m, n]) => `<li>${escHtml(m)}: ${n}</li>`).join("")}</ul>`}
<h2>Negocios verdes (${puntos.length})</h2>
<table><thead><tr><th>Nombre</th><th>Categoría</th><th>Municipio</th><th>Vereda</th><th>Coordenadas</th><th></th></tr></thead>
<tbody>
${filas}
</tbody></table>
<p class="pie">Fuente: Visor de Negocios Verdes de la CDMB (${escHtml(base)}). Este informe es informativo y no constituye cartografía oficial de linderos.</p>
</body></html>`;
}

/** Estado del geovisor que se guarda en el enlace para compartir (?q=&municipio=&tipo=&categoria=&reconocimiento=&capas=&v=lat,lng,zoom). */
export function leerVistaMapa(sp: URLSearchParams): { filtro: FiltroMapaNV; capas: string[]; vista: [number, number, number] | null; negocio: string | null } {
  const rec = sp.get("reconocimiento") ?? "";
  const v = (sp.get("v") ?? "").split(",").map(Number);
  return {
    filtro: {
      q: (sp.get("q") ?? "").slice(0, 120),
      municipio: (sp.get("municipio") ?? sp.get("mun") ?? "").slice(0, 60), // «mun»: enlaces de la plataforma anterior
      categoria: (sp.get("categoria") ?? "").slice(0, 120),
      tipo: (sp.get("tipo") ?? "").slice(0, 120),
      reconocimiento: rec === "avalado" || rec === "sello" || rec === "emprendimiento" ? rec : "",
    },
    capas: (sp.get("capas") ?? "").split(",").filter((c) => /^[a-z_]{2,20}$/.test(c)).slice(0, 10),
    // ?negocio=slug: el geovisor se acerca a ese negocio y abre su aviso (desde la ficha o el buscador).
    negocio: /^[a-z0-9-]{1,120}$/.test(sp.get("negocio") ?? "") ? sp.get("negocio") : null,
    vista: v.length === 3 && coordenadaEnJurisdiccion(v[0]!, v[1]!) && v[2]! >= 8 && v[2]! <= 19 ? [v[0]!, v[1]!, Math.round(v[2]!)] : null,
  };
}

export function escribirVistaMapa(filtro: FiltroMapaNV, capas: string[], vista: [number, number, number] | null): string {
  const sp = new URLSearchParams();
  for (const [k, val] of Object.entries(filtro)) if (val) sp.set(k, val);
  if (capas.length) sp.set("capas", capas.join(","));
  if (vista) sp.set("v", `${vista[0].toFixed(5)},${vista[1].toFixed(5)},${vista[2]}`);
  return sp.toString();
}
