"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Camera, Download, FileText, Layers, Minus, Plus, Ruler, Search, SlidersHorizontal, Trash2, Undo2, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { Feature, FeatureCollection } from "geojson";
import { abrirInformeHtml } from "@/lib/abrir-informe";
import { CAPAS_CONTEXTO } from "@/lib/capas-contexto";
import { areaPoligonoM2, distanciaM, formatoArea, formatoDistancia, puntoEnPoligono } from "@/lib/negocios-verdes-medir";
import { REDES, type Red } from "@/lib/red-monitoreo";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-lecturas";
import { CATEGORIAS_VISOR, COLOR_LLUVIA, csvVisor, filtrarVisor, geoJsonVisor, htmlReporteVisor, INDICADOR, radioLluvia, type FiltroVisor, type PuntoVisor } from "@/lib/red-monitoreo-visor";
import type { Visor } from "@/lib/red-monitoreo-visor-datos";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";

const ORDEN: Red[] = ["AIRE", "MDC", "RHC"];
const CENTRO: [number, number] = [7.12, -73.1];
const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const ACCION = "inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40";
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const titulo = (p: PuntoVisor) => (p.red === "MDC" && !p.nombre.includes(p.codigo) ? `${p.codigo} ${p.nombre}` : p.nombre);

function descargar(nombre: string, contenido: string | Blob, tipo = "") {
  const url = URL.createObjectURL(contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo }));
  Object.assign(document.createElement("a"), { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Pestana = "filtrar" | "capas" | "medir";
const PESTANAS: [Pestana, typeof Ruler, string][] = [
  ["filtrar", SlidersHorizontal, "Filtrar"],
  ["capas", Layers, "Capas"],
  ["medir", Ruler, "Zona"],
];

const Rotulo = ({ children }: { children: ReactNode }) => <p className="mb-1.5 mt-4 text-xs font-semibold text-stone-900">{children}</p>;

function Casilla({ marcada, cambiar, children }: { marcada: boolean; cambiar: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 py-1 text-[13px] text-stone-800">
      <input type="checkbox" checked={marcada} onChange={(e) => cambiar(e.target.checked)} className="h-4 w-4 flex-none accent-cdmb-600" />
      {children}
    </label>
  );
}

function Herramienta({ texto, icono: Icono, accion }: { texto: string; icono: typeof Plus; accion: () => void }) {
  return (
    <button type="button" onClick={accion} title={texto} aria-label={texto} className="flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 shadow-sm hover:bg-stone-50">
      <Icono className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** Barras de los últimos valores de un punto. */
function Serie({ punto }: { punto: PuntoVisor }) {
  const { serie } = punto;
  if (serie.length < 2) return null;
  const maximo = Math.max(...serie.map((s) => s.valor), punto.red === "MDC" ? 1 : 0);
  const paso = 264 / serie.length;
  return (
    <figure className="mt-3">
      <figcaption className="text-xs text-stone-500">{punto.tituloSerie}</figcaption>
      <svg viewBox="0 0 264 70" className="mt-1 w-full" role="img" aria-label={`${punto.tituloSerie}: ${serie.map((s) => s.etiqueta).join("; ")}`}>
        {serie.map((s, i) => {
          const alto = maximo > 0 ? Math.max(1, (s.valor / maximo) * 66) : 1;
          return (
            <rect key={s.etiqueta} x={i * paso + 1} y={69 - alto} width={Math.min(paso - 2, 26)} height={alto} fill={s.color} stroke="#57534e" strokeWidth=".4">
              <title>{s.etiqueta}</title>
            </rect>
          );
        })}
        <line x1="0" x2="264" y1="69.5" y2="69.5" stroke="#a8a29e" />
      </svg>
      <p className="flex justify-between text-[11px] text-stone-500">
        <span>{serie[0].etiqueta.split(":")[0]}</span>
        <span>{serie[serie.length - 1].etiqueta.split(":")[0]}</span>
      </p>
    </figure>
  );
}

function Ficha({ punto: p, consulta, cerrar }: { punto: PuntoVisor; consulta: string; cerrar: () => void }) {
  return (
    <article className="absolute right-3 top-3 z-[1000] max-h-[calc(100%-3rem)] w-[300px] max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-md border border-stone-300 bg-white shadow-lg" aria-label={titulo(p)}>
      <div className="flex items-start gap-2 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-stone-900">{titulo(p)}</h2>
          <p className="text-xs text-stone-500">
            {REDES[p.red].nombre}, {p.municipio}
          </p>
        </div>
        <button type="button" onClick={cerrar} aria-label="Cerrar la ficha" className="rounded p-0.5 text-stone-500 hover:bg-stone-100">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="px-4 pb-4 pt-2">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-2xl font-semibold tabular-nums text-stone-900">{p.texto}</span>
          {p.categoria && (
            <span className="rounded px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: p.categoria.fondo, color: p.categoria.texto }}>
              {p.categoria.nombre}
            </span>
          )}
        </p>
        <p className="text-xs text-stone-500">{INDICADOR[p.red]}</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {p.detalle.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-stone-500">{k}</dt>
              <dd className="text-right tabular-nums text-stone-900">{v}</dd>
            </div>
          ))}
        </dl>
        {p.incompleto && <p className="mt-2 text-xs text-stone-600">Dato en menos del 75 % de los días: el total no representa el periodo.</p>}
        <Serie punto={p} />
        <Link prefetch={false} href={consulta} className="mt-3 inline-block text-xs font-medium text-cdmb-700 hover:underline">
          Abrir en Consulta de datos
        </Link>
      </div>
    </article>
  );
}

/**
 * Mapa de las tres redes. Cada una se dibuja según lo que mide: el aire, con pocas estaciones, como un
 * círculo con el ICA adentro (sin interpolar); el agua, con puntos y tramos de río del color de su ICA7; la
 * lluvia, con círculos de área proporcional a los milímetros.
 */
export function GeovisorRed({ visor, descarga }: { visor: Visor; descarga: boolean }) {
  const { puntos, tramos, limites, periodo } = visor;
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<import("leaflet").Map | null>(null);
  const L = useRef<typeof import("leaflet") | null>(null);
  const simbolos = useRef<import("leaflet").LayerGroup | null>(null);
  const medida = useRef<import("leaflet").LayerGroup | null>(null);
  const capas = useRef<Record<string, import("leaflet").GeoJSON>>({});
  const limitesCapa = useRef<import("leaflet").LayerGroup | null>(null);
  const [listo, setListo] = useState(false);
  const [acercamiento, setAcercamiento] = useState(9);
  const [panel, setPanel] = useState(true);
  const [pestana, setPestana] = useState<Pestana>("filtrar");
  const [filtro, setFiltro] = useState<FiltroVisor>({ redes: ORDEN, municipio: "", q: "" });
  const [activas, setActivas] = useState<string[]>([]);
  const [verNombres, setVerNombres] = useState(true);
  const [elegido, setElegido] = useState<string | null>(null);
  const [dibujando, setDibujando] = useState(false);
  const [zona, setZona] = useState<[number, number][]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  const visibles = useMemo(() => filtrarVisor(puntos, filtro), [puntos, filtro]);
  const tramosVisibles = useMemo(() => {
    const ids = new Set(visibles.map((p) => p.id));
    return tramos.filter((t) => ids.has(t.hasta));
  }, [visibles, tramos]);
  const cerrada = zona.length >= 3;
  const enZona = useMemo(() => (cerrada ? visibles.filter((p) => puntoEnPoligono([p.lat, p.lon], zona)) : []), [cerrada, visibles, zona]);
  const ficha = visibles.find((p) => p.id === elegido);
  const nombreAire = visor.parametros.find((p) => p.codigo === visor.parametro)?.nombre ?? "";
  const avisar = (t: string) => {
    setAviso(t);
    setTimeout(() => setAviso((a) => (a === t ? null : a)), 4000);
  };

  // Mapa, una sola vez.
  useEffect(() => {
    let cancelado = false;
    (async () => {
      const mod = await import("leaflet");
      const Lm = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (cancelado || !caja.current || mapa.current) return;
      const m = Lm.map(caja.current, { zoomControl: false, zoomSnap: 0.5 }).setView(CENTRO, 9.5);
      Lm.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "Base © OpenStreetMap. Capas: RUNAP, MADS, DANE, IDEAM, Humboldt", maxZoom: 19, crossOrigin: true, opacity: 0.65 }).addTo(m);
      for (const [nombre, z] of [["contexto", "350"], ["limites", "360"], ["nombres", "405"], ["lluvia", "410"], ["rios", "420"], ["agua", "430"]]) m.createPane(nombre).style.zIndex = z;
      limitesCapa.current = Lm.layerGroup().addTo(m);
      simbolos.current = Lm.layerGroup().addTo(m);
      medida.current = Lm.layerGroup().addTo(m);
      const bordes = limites.flatMap((l) => l.anillos.flat());
      if (bordes.length) m.fitBounds(Lm.latLngBounds(bordes), { padding: [12, 12] });
      m.on("zoomend", () => setAcercamiento(m.getZoom()));
      setAcercamiento(m.getZoom());
      L.current = Lm;
      mapa.current = m;
      setListo(true);
    })();
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
      capas.current = {};
    };
  }, [limites]);

  useEffect(() => {
    mapa.current?.invalidateSize();
  }, [panel, listo]);

  // Los 13 municipios.
  useEffect(() => {
    const [Lm, grupo] = [L.current, limitesCapa.current];
    if (!listo || !Lm || !grupo) return;
    grupo.clearLayers();
    for (const l of limites) {
      const sel = l.nombre === filtro.municipio;
      Lm.polygon(l.anillos, { pane: "limites", color: sel ? "#d9660b" : "#026b4d", weight: sel ? 3 : 1.4, fillColor: sel ? "#ff8623" : "#038f67", fillOpacity: sel ? 0.08 : 0.04, interactive: false }).addTo(grupo);
      if (verNombres) Lm.tooltip({ pane: "nombres", permanent: true, direction: "center", className: "nv-etiqueta-municipio", interactive: false }).setLatLng(Lm.polygon(l.anillos).getBounds().getCenter()).setContent(esc(l.nombre)).addTo(grupo);
    }
  }, [listo, limites, filtro.municipio, verNombres]);

  // Puntos y tramos de río.
  useEffect(() => {
    const [Lm, grupo] = [L.current, simbolos.current];
    if (!listo || !Lm || !grupo) return;
    grupo.clearLayers();
    const color = new Map(visibles.map((p) => [p.id, p.categoria?.fondo]));
    const elegir = (id: string) => (e: import("leaflet").LeafletMouseEvent) => {
      Lm.DomEvent.stopPropagation(e);
      // Mientras se dibuja, un clic sobre un símbolo también marca un vértice de la zona.
      if (dibujando) setZona((z) => [...z, [e.latlng.lat, e.latlng.lng]]);
      else setElegido(id);
    };
    for (const t of tramosVisibles) {
      Lm.polyline(t.trazo, { pane: "rios", color: "#44403c", weight: 7, interactive: false }).addTo(grupo);
      Lm.polyline(t.trazo, { pane: "rios", color: color.get(t.hasta), weight: 4.5 }).bindTooltip(esc(t.rio), { sticky: true }).on("click", elegir(t.hasta)).addTo(grupo);
    }
    const maximo = Math.max(0, ...visibles.filter((p) => p.red === "RHC").map((p) => p.valor));
    const grande = acercamiento >= 11;
    for (const p of visibles) {
      const rotulo = `<strong>${esc(titulo(p))}</strong><br>${INDICADOR[p.red]}: ${esc(p.texto)}${p.categoria ? `, ${p.categoria.nombre}` : ""}`;
      const sel = p.id === elegido;
      const lugar: [number, number] = [p.lat, p.lon];
      const capa =
        p.red === "AIRE"
          ? Lm.marker(lugar, {
              zIndexOffset: sel ? 1000 : 0,
              keyboard: true,
              alt: `${titulo(p)}: ${p.texto}`,
              icon: Lm.divIcon({
                className: "",
                iconSize: grande ? [42, 42] : [28, 28],
                html: `<span style="display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:9999px;background:${p.categoria!.fondo};color:${p.categoria!.texto};border:${sel ? 3 : 1.5}px solid #1c1917;font:700 ${grande ? 16 : 12}px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35)">${esc(p.texto)}</span>`,
              }),
            })
          : p.red === "MDC"
            ? Lm.circleMarker(lugar, { pane: "agua", radius: (grande ? 8 : 5.5) + (sel ? 3 : 0), color: "#1c1917", weight: sel ? 3 : 1, fillColor: p.categoria!.fondo, fillOpacity: 1 })
            : Lm.circleMarker(lugar, { pane: "lluvia", radius: radioLluvia(p.valor, maximo) * (grande ? 1.4 : 1), color: COLOR_LLUVIA, weight: sel ? 3 : 1.2, dashArray: p.incompleto ? "3 3" : undefined, fillColor: COLOR_LLUVIA, fillOpacity: p.incompleto ? 0.02 : 0.3 });
      capa.bindTooltip(rotulo).on("click", elegir(p.id)).addTo(grupo);
    }
  }, [listo, visibles, tramosVisibles, acercamiento, elegido, dibujando]);

  // Capas de contexto: se descargan al encenderlas.
  useEffect(() => {
    const [Lm, m] = [L.current, mapa.current];
    if (!listo || !Lm || !m) return;
    for (const c of CAPAS_CONTEXTO) {
      const encendida = activas.includes(c.id);
      const capa = capas.current[c.id];
      if (!encendida && capa) m.removeLayer(capa);
      if (encendida && capa) capa.addTo(m);
      if (!encendida || capa) continue;
      fetch(c.archivo)
        .then((r) => r.json() as Promise<FeatureCollection>)
        .then((geo) => {
          if (capas.current[c.id] || mapa.current !== m) return;
          capas.current[c.id] = Lm.geoJSON(geo, {
            pane: "contexto",
            style: { color: c.color, weight: 1.2, fillColor: c.color, fillOpacity: c.soloContorno ? 0 : 0.18 },
            onEachFeature: (f: Feature, l) => {
              const n = (f.properties as { nombre?: string } | null)?.nombre;
              if (n) l.bindTooltip(`${esc(n)} (${esc(c.fuente)})`, { sticky: true });
            },
          }).addTo(m);
        })
        .catch(() => avisar(`No se pudo cargar la capa «${c.etiqueta}».`));
    }
  }, [activas, listo]);

  // Zona: cada clic agrega un vértice.
  useEffect(() => {
    const m = mapa.current;
    if (!listo || !m || !dibujando) return;
    const clic = (e: import("leaflet").LeafletMouseEvent) => setZona((z) => [...z, [e.latlng.lat, e.latlng.lng]]);
    m.on("click", clic);
    m.getContainer().style.cursor = "crosshair";
    return () => {
      m.off("click", clic);
      m.getContainer().style.cursor = "";
    };
  }, [dibujando, listo]);

  useEffect(() => {
    const [Lm, grupo] = [L.current, medida.current];
    if (!listo || !Lm || !grupo) return;
    grupo.clearLayers();
    const estilo = { color: "#d9660b", weight: 2.5, dashArray: "6 5", fillColor: "#ff8623", fillOpacity: 0.1, interactive: false };
    if (zona.length >= 3) Lm.polygon(zona, estilo).addTo(grupo);
    else if (zona.length === 2) Lm.polyline(zona, estilo).addTo(grupo);
    for (const v of zona) Lm.circleMarker(v, { radius: 4, color: "#ffffff", weight: 1.5, fillColor: "#d9660b", fillOpacity: 1, interactive: false }).addTo(grupo);
  }, [zona, listo]);

  const irA = (p: PuntoVisor) => {
    setElegido(p.id);
    mapa.current?.setView([p.lat, p.lon], Math.max(mapa.current.getZoom(), 12));
  };
  const elegirMunicipio = (nombre: string) => {
    setFiltro((f) => ({ ...f, municipio: nombre }));
    const l = nombre ? limites.filter((x) => x.nombre === nombre) : limites;
    if (L.current && l.length) mapa.current?.fitBounds(L.current.latLngBounds(l.flatMap((x) => x.anillos.flat())), { padding: [16, 16] });
  };
  const imagen = async () => {
    if (!caja.current) return;
    try {
      const { default: html2canvas } = await import("html2canvas-pro");
      const lienzo = await html2canvas(caja.current, { useCORS: true, logging: false, scale: 2 });
      lienzo.toBlob((b) => b && descargar(`${archivo}.png`, b));
    } catch {
      avisar("No se pudo generar la imagen del mapa.");
    }
  };
  const archivo = `visor-red-monitoreo-${periodo.desde}-a-${periodo.hasta}`;
  const deZona = pestana === "medir" && cerrada;
  const salida = deZona ? enZona : visibles;
  const perimetro = cerrada ? zona.reduce((s, v, i) => s + distanciaM(v, zona[(i + 1) % zona.length]), 0) : 0;
  const reporte = () => {
    const ids = new Set(salida.map((p) => p.id));
    const html = htmlReporteVisor({
      titulo: deZona ? "Reporte de la red de monitoreo en la zona seleccionada" : "Reporte de la red de monitoreo en la jurisdicción",
      periodo: intervalo(periodo.desde, periodo.hasta),
      filtros: [...(filtro.redes.includes("AIRE") ? [["Contaminante del aire", nombreAire] as [string, string]] : []), ...(filtro.municipio ? [["Municipio", filtro.municipio] as [string, string]] : []), ...(filtro.q ? [["Búsqueda", filtro.q] as [string, string]] : [])],
      puntos: salida,
      tramos: tramosVisibles.filter((t) => ids.has(t.hasta)),
      limites,
      ...(deZona ? { zona, area: formatoArea(areaPoligonoM2(zona)), perimetro: formatoDistancia(perimetro) } : {}),
      generado: new Date().toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" }),
    });
    if (abrirInformeHtml(html, `${archivo}.html`) === "descargado") avisar("El navegador bloqueó la ventana. El reporte se descargó: ábralo e imprímalo o guárdelo como PDF.");
  };
  const cuenta = (r: Red) => filtrarVisor(puntos, { ...filtro, redes: [r] }).length;
  const porMunicipio = limites.map((l) => ({ nombre: l.nombre, n: filtrarVisor(puntos, { ...filtro, municipio: l.nombre }).length })).filter((m) => m.n > 0 || m.nombre === filtro.municipio).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, "es"));
  const consultaDe = (p: PuntoVisor) => `/red-monitoreo?${new URLSearchParams({ red: p.red, parametro: p.red === "AIRE" ? visor.parametro : p.red === "MDC" ? "ICA7" : "PRECIPITACION", estacion: p.id, desde: periodo.desde, hasta: periodo.hasta })}`;

  return (
    <div className="space-y-4 xl:mx-[calc((100%-100vw)/2+2rem)]">
      <form action="/red-monitoreo/visor" className="grid gap-3 rounded-md border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-stone-600">
          Contaminante del aire
          <select name="parametro" defaultValue={visor.parametro} className={CAMPO}>
            {visor.parametros.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={visor.disponible} />
        <button className="self-end rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">Consultar</button>
      </form>

      <div className="relative isolate flex h-[calc(100dvh-8rem)] min-h-[560px] overflow-hidden rounded-md border border-stone-300 bg-white">
        {panel && (
          <aside className="absolute inset-y-0 left-0 z-[1001] flex w-[290px] flex-none flex-col border-r border-stone-200 bg-white md:static md:z-auto md:h-full">
            <div className="flex border-b border-stone-200" role="tablist" aria-label="Panel del visor">
              {PESTANAS.map(([clave, Icono, texto]) => (
                <button key={clave} type="button" role="tab" aria-selected={pestana === clave} onClick={() => setPestana(clave)} className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 text-[13px] font-medium ${pestana === clave ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}>
                  <Icono className="h-4 w-4" aria-hidden />
                  {texto}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">
              {pestana === "filtrar" && (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" aria-hidden />
                    <input value={filtro.q} onChange={(e) => setFiltro({ ...filtro, q: e.target.value })} placeholder="Estación, punto o código" aria-label="Buscar estación, punto o código" className="w-full rounded-md border border-stone-300 py-2 pl-8 pr-2 text-sm" />
                  </div>
                  {filtro.q.trim().length > 1 && (
                    <ul className="mt-1 divide-y divide-stone-100 rounded-md border border-stone-200 text-xs">
                      {visibles.slice(0, 6).map((p) => (
                        <li key={p.id}>
                          <button type="button" onClick={() => irA(p)} className="w-full truncate px-2.5 py-1.5 text-left hover:bg-stone-50">
                            {titulo(p)}, {p.municipio}
                          </button>
                        </li>
                      ))}
                      {visibles.length === 0 && <li className="px-2.5 py-1.5 text-stone-500">Sin resultados.</li>}
                    </ul>
                  )}
                  <Rotulo>Redes</Rotulo>
                  {ORDEN.map((r) => (
                    <Casilla key={r} marcada={filtro.redes.includes(r)} cambiar={(v) => setFiltro({ ...filtro, redes: v ? [...filtro.redes, r] : filtro.redes.filter((x) => x !== r) })}>
                      <span className="flex-1">
                        {REDES[r].nombre}
                        {visor.ultimos[r] && <span className="block text-[11px] text-stone-500">Último dato: {fechaTexto(visor.ultimos[r])}</span>}
                      </span>
                      <span className="tabular-nums text-stone-500">{cuenta(r)}</span>
                    </Casilla>
                  ))}
                  <Rotulo>Municipio</Rotulo>
                  <ul>
                    {porMunicipio.map((m) => (
                      <li key={m.nombre}>
                        <button type="button" aria-pressed={m.nombre === filtro.municipio} onClick={() => elegirMunicipio(m.nombre === filtro.municipio ? "" : m.nombre)} className={`flex w-full justify-between rounded px-2 py-1 text-left text-[13px] ${m.nombre === filtro.municipio ? "bg-stone-900 text-white" : "text-stone-800 hover:bg-stone-50"}`}>
                          {m.nombre}
                          <span className="tabular-nums opacity-70">{m.n}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {(filtro.q || filtro.municipio || filtro.redes.length < ORDEN.length) && (
                    <button type="button" onClick={() => {
                        elegirMunicipio("");
                        setFiltro({ redes: ORDEN, municipio: "", q: "" });
                      }} className={`${ACCION} mt-3`}>
                      <Undo2 className="h-3.5 w-3.5" aria-hidden />
                      Quitar filtros
                    </button>
                  )}
                  {visor.fuera + visor.sinCoordenadas > 0 && (
                    <p className="mt-3 text-[11px] leading-snug text-stone-500">
                      No se dibujan: {[visor.fuera > 0 && `${visor.fuera} fuera de los 13 municipios`, visor.sinCoordenadas > 0 && `${visor.sinCoordenadas} sin coordenadas`].filter(Boolean).join(" y ")}.
                    </p>
                  )}
                </>
              )}

              {pestana === "capas" && (
                <>
                  <Casilla marcada={verNombres} cambiar={setVerNombres}>
                    Nombres de los municipios
                  </Casilla>
                  <Rotulo>Capas de contexto</Rotulo>
                  {CAPAS_CONTEXTO.map((c) => (
                    <Casilla key={c.id} marcada={activas.includes(c.id)} cambiar={(v) => setActivas((a) => (v ? [...a, c.id] : a.filter((x) => x !== c.id)))}>
                      <span className="h-3 w-3 flex-none rounded-sm" style={{ backgroundColor: c.color }} aria-hidden />
                      <span>
                        {c.etiqueta} <span className="text-stone-500">({c.fuente})</span>
                      </span>
                    </Casilla>
                  ))}
                </>
              )}

              {pestana === "medir" && (
                <>
                  <button type="button" onClick={() => setDibujando(!dibujando)} aria-pressed={dibujando} className={`w-full rounded-md px-3 py-2 text-sm font-medium ${dibujando ? "bg-stone-900 text-white" : "bg-cdmb-600 text-white hover:bg-cdmb-700"}`}>
                    {dibujando ? "Terminar la zona" : zona.length ? "Seguir dibujando" : "Dibujar una zona"}
                  </button>
                  <p className="mt-2 text-xs text-stone-600">Marque sobre el mapa tres puntos o más. El reporte y las descargas toman solo lo que quede dentro.</p>
                  {zona.length > 0 && (
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => setZona((z) => z.slice(0, -1))} className={ACCION}>
                        <Undo2 className="h-3.5 w-3.5" aria-hidden />
                        Quitar punto
                      </button>
                      <button type="button" onClick={() => {
                          setZona([]);
                          setDibujando(false);
                        }} className={ACCION}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        Borrar
                      </button>
                    </div>
                  )}
                  {cerrada && (
                    <>
                      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                        <dt className="text-stone-500">Área</dt>
                        <dd className="text-right tabular-nums">{formatoArea(areaPoligonoM2(zona))}</dd>
                        <dt className="text-stone-500">Perímetro</dt>
                        <dd className="text-right tabular-nums">{formatoDistancia(perimetro)}</dd>
                        {ORDEN.map((r) => (
                          <div key={r} className="contents">
                            <dt className="text-stone-500">{REDES[r].nombre}</dt>
                            <dd className="text-right tabular-nums">{enZona.filter((p) => p.red === r).length}</dd>
                          </div>
                        ))}
                      </dl>
                      <ul className="mt-2 divide-y divide-stone-100 text-xs">
                        {enZona.map((p) => (
                          <li key={p.id}>
                            <button type="button" onClick={() => irA(p)} className="flex w-full justify-between gap-2 py-1 text-left hover:underline">
                              <span className="truncate">{titulo(p)}</span>
                              <span className="flex-none tabular-nums">{p.texto}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </div>
            <div className="border-t border-stone-200 px-4 py-3">
              <p className="mb-2 text-xs text-stone-600">
                {deZona ? "En la zona" : "En el mapa"}: {salida.length} {salida.length === 1 ? "punto" : "puntos"}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!salida.length} onClick={reporte} className={ACCION}>
                  <FileText className="h-3.5 w-3.5" aria-hidden />
                  Reporte (PDF)
                </button>
                {descarga && (
                  <>
                    <button type="button" disabled={!salida.length} onClick={() => descargar(`${archivo}.csv`, csvVisor(salida, periodo), "text/csv;charset=utf-8")} className={ACCION}>
                      <Download className="h-3.5 w-3.5" aria-hidden />
                      CSV
                    </button>
                    <button type="button" disabled={!salida.length} onClick={() => descargar(`${archivo}.geojson`, geoJsonVisor(salida, periodo, deZona ? zona : []), "application/geo+json")} className={ACCION}>
                      <Download className="h-3.5 w-3.5" aria-hidden />
                      GeoJSON
                    </button>
                  </>
                )}
              </div>
            </div>
          </aside>
        )}

        <div className="relative min-w-0 flex-1">
          <div ref={caja} className="z-0 h-full w-full bg-stone-100" role="region" aria-label="Mapa de la red de monitoreo" />
          <div className="absolute left-3 top-3 z-[1000] flex flex-col gap-1.5">
            <Herramienta texto={panel ? "Ocultar el panel" : "Mostrar el panel"} icono={SlidersHorizontal} accion={() => setPanel(!panel)} />
            <Herramienta texto="Acercar" icono={Plus} accion={() => mapa.current?.zoomIn()} />
            <Herramienta texto="Alejar" icono={Minus} accion={() => mapa.current?.zoomOut()} />
            <Herramienta texto="Descargar imagen del mapa" icono={Camera} accion={() => void imagen()} />
          </div>
          <Leyenda redes={filtro.redes.filter((r) => visibles.some((p) => p.red === r))} aire={nombreAire} incompletos={visibles.some((p) => p.incompleto)} />
          {ficha && <Ficha punto={ficha} consulta={consultaDe(ficha)} cerrar={() => setElegido(null)} />}
          {aviso && (
            <p role="status" className="absolute bottom-6 left-1/2 z-[1002] max-w-[90%] -translate-x-1/2 rounded-md bg-stone-900 px-4 py-2 text-sm text-white shadow-lg">
              {aviso}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Leyenda({ redes, aire, incompletos }: { redes: Red[]; aire: string; incompletos: boolean }) {
  if (redes.length === 0) return null;
  return (
    <div className="absolute bottom-3 left-3 z-[999] hidden max-w-[15rem] rounded-md border border-stone-300 bg-white/95 px-3 py-2 text-[11px] leading-tight text-stone-700 shadow-sm sm:block">
      {ORDEN.filter((r) => redes.includes(r)).map((r) => (
        <div key={r} className="py-1">
          <p className="font-semibold text-stone-900">{r === "AIRE" ? `ICA del aire, ${aire.replace("Material particulado ", "")}` : r === "MDC" ? "ICA7 de los puntos y tramos de río" : "Precipitación"}</p>
          {CATEGORIAS_VISOR[r] ? (
            <ul className="mt-1 space-y-0.5">
              {CATEGORIAS_VISOR[r].map((c) => (
                <li key={c.nombre} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 flex-none rounded-full border border-stone-700" style={{ backgroundColor: c.fondo }} aria-hidden />
                  {c.nombre}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mt-1 space-y-0.5">
              <li className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 flex-none rounded-full border" style={{ borderColor: COLOR_LLUVIA, backgroundColor: `${COLOR_LLUVIA}4d` }} aria-hidden />A mayor círculo, más milímetros
              </li>
              {incompletos && (
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 flex-none rounded-full border border-dashed" style={{ borderColor: COLOR_LLUVIA }} aria-hidden />
                  Menos del 75 % de los días
                </li>
              )}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
