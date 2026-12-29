"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Camera, Download, FileText, Layers, Minus, Plus, Ruler, Search, SlidersHorizontal, Undo2, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import type { Feature, FeatureCollection } from "geojson";
import { abrirInformeHtml } from "@/lib/abrir-informe";
import { CAPAS_CONTEXTO } from "@/lib/capas-contexto";
import { distanciaM, formatoArea, formatoDistancia } from "@/lib/negocios-verdes-medir";
import { parametroDe, REDES, type Red } from "@/lib/red-monitoreo";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { definicionParametro } from "@/lib/red-monitoreo-parametros";
import { areaZona, categoriasPresentes, circulo, COLOR_LLUVIA, csvVisor, enZona, filtrarVisor, geoJsonVisor, htmlReporteVisor, perimetroZona, poligonosDe, radioLluvia, type FiltroVisor, type PuntoVisor, type Zona } from "@/lib/red-monitoreo-visor";
import { cargarCapa, columnaCapa, nombresDelPunto, relacionar, type CapaCargada } from "@/lib/red-monitoreo-visor-capas";
import type { EstacionSinDato, SinUbicar as PuntoSinUbicar, Visor } from "@/lib/red-monitoreo-visor-datos";
import { Ayuda } from "@/components/red-monitoreo/Ayuda";
import { CampoPeriodo } from "@/components/red-monitoreo/CampoPeriodo";
import { DatosEstacion } from "@/components/red-monitoreo/FichaEstacion";
import { SerieMini } from "@/components/red-monitoreo/SerieMini";
import { PanelMedirRed, type CapaPoligonos, type ModoMedir } from "@/components/red-monitoreo/PanelMedirRed";
import { Icono } from "@/components/red-monitoreo/iconos";

const ORDEN: Red[] = ["AIRE", "MDC", "RHC"];
const CENTRO: [number, number] = [7.12, -73.1];
const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const ACCION = "inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40";
/** Color del número que reúne estaciones juntas y distancia, en píxeles, a la que se juntan. El aire solo se junta si se tapan. */
const GRUPO: Record<Red | "gris", { color: string; radio: number; que: string }> = {
  AIRE: { color: "#1c1917", radio: 16, que: "estaciones de calidad del aire" },
  MDC: { color: "#2ba59a", radio: 10, que: "puntos de corrientes hídricas" },
  RHC: { color: "#1e5a96", radio: 40, que: "estaciones de hidrometeorología" },
  gris: { color: "#78716c", radio: 40, que: "estaciones sin datos en el periodo" },
};
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const titulo = (p: Pick<PuntoVisor, "red" | "codigo" | "nombre">) => (p.red === "MDC" && !p.nombre.includes(p.codigo) ? `${p.codigo} ${p.nombre}` : p.nombre);

function descargar(nombre: string, contenido: string | Blob, tipo = "") {
  const url = URL.createObjectURL(contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo }));
  Object.assign(document.createElement("a"), { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Pestana = "buscar" | "capas" | "medir";
const PESTANAS: [Pestana, typeof Ruler, string][] = [
  ["buscar", Search, "Buscar"],
  ["capas", Layers, "Capas"],
  ["medir", Ruler, "Medir"],
];

const Rotulo = ({ children }: { children: ReactNode }) => <p className="mb-1.5 mt-4 text-xs font-semibold text-stone-900">{children}</p>;

function Casilla({ marcada, cambiar, children }: { marcada: boolean; cambiar: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 py-1 text-[13px] text-stone-800">
      <input type="checkbox" checked={marcada} onChange={(e) => cambiar(e.target.checked)} className="h-4 w-4 flex-none accent-cdmb-400" />
      {children}
    </label>
  );
}

/** Una red del mapa: encenderla o apagarla, el dato que se dibuja y qué representa cada punto. Al cambiar el dato se consulta de una vez. */
function RedDelMapa({ red, activa, fija, cuentas, grises, cambiar, name, rotulo, valor, opciones, punto, ultimo }: { red: Red; activa: boolean; fija: boolean; cuentas: { total: number; conDato: number }; /** Las que se pueden dibujar en gris: las que no tienen coordenadas van aparte. */ grises: number; cambiar: () => void; name: string; rotulo: string; valor: string; opciones: { codigo: string; nombre: string }[]; punto: string; ultimo?: string }) {
  const otras = grises;
  const cantidad = (n: number) => `${n.toLocaleString("es-CO")} ${red === "MDC" ? (n === 1 ? "punto" : "puntos") : n === 1 ? "estación" : "estaciones"}`;
  return (
    <div className={`rounded-md border p-3 ${activa ? "border-cdmb-600 bg-cdmb-50/40" : "border-stone-200 bg-stone-50"}`}>
      <label className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <input type="checkbox" checked={activa} disabled={fija} onChange={cambiar} className="h-4 w-4 flex-none accent-cdmb-400" />
        <Icono de={REDES[red].nombre} className="h-4 w-4 text-cdmb-600" />
        {REDES[red].nombre}
        <span className="ml-auto text-xs font-normal tabular-nums text-stone-600">{activa ? cantidad(cuentas.conDato) : "No se muestra"}</span>
      </label>
      {activa ? (
        <>
          <div className="relative mt-1.5 flex gap-2">
            <select name={name} defaultValue={valor} aria-label={rotulo} onChange={(e) => e.currentTarget.form?.requestSubmit()} className={`${CAMPO} !mt-0 min-w-0 flex-1`}>
              {opciones.map((o) => (
                <option key={o.codigo} value={o.codigo}>
                  {o.nombre}
                </option>
              ))}
            </select>
            <Ayuda titulo={opciones.find((o) => o.codigo === valor)?.nombre ?? rotulo}>
              <p>{definicionParametro(red, valor)}</p>
              <p>{punto}</p>
              {otras > 0 && <p>En gris, {cantidad(otras)} sin datos en el periodo y con datos en otras fechas.</p>}
            </Ayuda>
          </div>
          <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-stone-600">
            {ultimo && <span>Último dato: {fechaTexto(ultimo)}</span>}
            {otras > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 flex-none rounded-full border border-stone-600 bg-stone-200" aria-hidden />
                {otras.toLocaleString("es-CO")} sin datos en el periodo
              </span>
            )}
          </p>
        </>
      ) : (
        <input type="hidden" name={name} value={valor} />
      )}
    </div>
  );
}

function Herramienta({ texto, icono: Icono, accion }: { texto: string; icono: typeof Plus; accion: () => void }) {
  return (
    <button type="button" onClick={accion} title={texto} aria-label={texto} className="flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 shadow-sm hover:bg-stone-50">
      <Icono className="h-4 w-4" aria-hidden />
    </button>
  );
}

/** De una estación sin datos en el periodo se muestra lo que midió antes. */
function Ficha({ punto: p, parametro, capas, consulta, cerrar, alCargar, className }: { punto: PuntoVisor | EstacionSinDato; parametro: string; capas: CapaCargada[]; consulta: string; cerrar: () => void; alCargar?: () => void; className: string }) {
  const conDato = "texto" in p ? p : null;
  return (
    <article className={`rounded-md border border-stone-300 bg-white px-4 pb-3 pt-2.5 ${className}`} aria-label={titulo(p)}>
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-1">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">{titulo(p)}</h2>
            <p className="text-xs text-stone-500">
              {REDES[p.red].nombre}, {p.municipio}
            </p>
          </div>
          {conDato ? (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-2xl font-semibold tabular-nums leading-none text-stone-900">{conDato.texto}</span>
                {conDato.categoria && (
                  <span className="rounded px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: conDato.categoria.fondo, color: conDato.categoria.texto }}>
                    {conDato.categoria.nombre}
                  </span>
                )}
                <span className="text-xs text-stone-500">{conDato.indicador}</span>
              </p>
              <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
                {conDato.detalle.map(([k, v]) => (
                  <div key={k}>
                    <dt className="inline text-stone-500">{k}: </dt>
                    <dd className="inline tabular-nums text-stone-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            "desde" in p && (
              <p className="text-xs text-stone-600">
                Sin datos en el periodo. Tiene datos del {fechaTexto(p.desde)} al {fechaTexto(p.hasta)}.
              </p>
            )
          )}
          <Link prefetch={false} href={consulta} className="text-xs font-medium text-cdmb-700 hover:underline">
            Abrir en Consulta de datos
          </Link>
        </div>
        <button type="button" onClick={cerrar} aria-label="Cerrar la ficha" className="rounded p-0.5 text-stone-500 hover:bg-stone-100">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {conDato?.incompleto && <p className="mt-1 text-xs text-stone-600">Dato en menos del 75 % de los días: la cifra no representa el periodo.</p>}
      <DatosEstacion id={p.id} parametro={parametro} alCargar={alCargar} grafica={conDato && conDato.serie.length > 1 ? <SerieMini serie={conDato.serie} titulo={conDato.tituloSerie} techo={p.red === "MDC" ? 1 : 0} /> : undefined}>
        {capas.length > 0 && (
          <dl className="mt-3 space-y-0.5 text-xs">
            {capas.map((c) => (
              <div key={c.capa.id}>
                <dt className="inline text-stone-500">{c.capa.etiqueta}: </dt>
                <dd className="inline text-stone-900">{nombresDelPunto(c, p) || (c.capa.id === "hidro" ? "ninguno a 500 m o menos" : "fuera de esta capa")}</dd>
              </div>
            ))}
          </dl>
        )}
      </DatosEstacion>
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
  // En el teléfono el panel tapa el mapa, y con él la ficha de la estación.
  const ocultarPanelEnTelefono = useCallback(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setPanel(false);
  }, []);
  const [pestana, setPestana] = useState<Pestana>("buscar");
  const [filtro, setFiltro] = useState<FiltroVisor>({ redes: visor.redes, municipio: "", q: "" });
  const [activas, setActivas] = useState<string[]>(["areas", "paramos"]);
  const [verNombres, setVerNombres] = useState(true);
  const [verSinDato, setVerSinDato] = useState(true);
  const [elegido, setElegido] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoMedir>("zona");
  const [vertices, setVertices] = useState<[number, number][]>([]);
  const [centro, setCentro] = useState<[number, number] | null>(null);
  const [radio, setRadio] = useState(2000);
  const [capaZona, setCapaZona] = useState<CapaPoligonos>("municipios");
  const [poligono, setPoligono] = useState<number | null>(null);
  const [geo, setGeo] = useState<Record<string, Feature[]>>({});
  const grande = acercamiento >= 11;
  const midiendo = pestana === "medir" && panel;
  const [aviso, setAviso] = useState<string | null>(null);

  const visibles = useMemo(() => filtrarVisor(puntos, filtro), [puntos, filtro]);
  const grises = useMemo(() => (verSinDato ? filtrarVisor(visor.sinDato, filtro) : []), [verSinDato, visor.sinDato, filtro]);
  const tramosVisibles = useMemo(() => {
    const ids = new Set(visibles.map((p) => p.id));
    return tramos.filter((t) => ids.has(t.hasta));
  }, [visibles, tramos]);
  const municipios = useMemo<FeatureCollection>(
    () => ({ type: "FeatureCollection", features: limites.map((l) => ({ type: "Feature", properties: { nombre: l.nombre }, geometry: { type: "MultiPolygon", coordinates: l.anillos.map((a) => [a.map(([lat, lon]) => [lon, lat])]) } })) }),
    [limites],
  );
  /** Capas encendidas y ya descargadas: con ellas se relacionan los puntos en la ficha, el reporte y las descargas. */
  const encendidas = useMemo(() => CAPAS_CONTEXTO.filter((c) => activas.includes(c.id) && geo[c.id]).map((c) => cargarCapa(c, geo[c.id])), [activas, geo]);
  /** Polígonos de la capa elegida, por nombre. */
  const poligonos = useMemo(() => {
    const fuente = CAPAS_CONTEXTO.find((c) => c.id === capaZona)?.fuente;
    return (capaZona === "municipios" ? municipios.features : (geo[capaZona] ?? []))
      .flatMap((f) => {
        const p = f.properties as { nombre?: string; municipio?: string } | null;
        const partes = poligonosDe(f.geometry);
        return p?.nombre && partes.length ? [{ nombre: [p.nombre, p.municipio].filter(Boolean).join(", ") + (fuente ? ` (${fuente})` : ""), poligonos: partes }] : [];
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [capaZona, municipios, geo]);
  const zona = useMemo<Zona | null>(() => {
    if (modo === "poligono") return poligono === null ? null : (poligonos[poligono] ?? null);
    if (modo === "cerca") return centro && { nombre: `Radio de ${radio / 1000} km alrededor de un punto`, poligonos: [[circulo(centro, radio)]] };
    return modo === "zona" && vertices.length >= 3 ? { nombre: null, poligonos: [[vertices]] } : null;
  }, [modo, poligono, poligonos, centro, radio, vertices]);
  const dentro = useMemo(() => {
    const ps = zona ? visibles.filter((p) => enZona(zona, [p.lat, p.lon])) : [];
    return modo === "cerca" && centro ? ps.sort((a, b) => distanciaM(centro, [a.lat, a.lon]) - distanciaM(centro, [b.lat, b.lon])) : ps;
  }, [zona, visibles, modo, centro]);
  /** Un clic en el mapa mientras se mide. */
  const marcar = useCallback(
    (p: [number, number]) => {
      if (modo === "cerca") return setCentro(p);
      if (modo !== "poligono") return setVertices((v) => [...v, p]);
      // Si hay polígonos sobrepuestos, el más pequeño: es el que se alcanza a señalar.
      const candidatos = poligonos.flatMap((x, i) => (enZona(x, p) ? [{ i, area: areaZona(x) }] : [])).sort((a, b) => a.area - b.area);
      setPoligono(candidatos[0]?.i ?? null);
    },
    [modo, poligonos],
  );
  const ficha = visibles.find((p) => p.id === elegido) ?? grises.find((p) => p.id === elegido);
  const cuadro = useRef<HTMLDivElement>(null);
  const debajo = useRef<HTMLDivElement>(null);
  const [lat, lon] = [ficha?.lat, ficha?.lon];
  /** Corre el mapa cuando la ficha tapa el punto elegido. */
  const despejar = useCallback(() => {
    const m = mapa.current;
    const tapado = cuadro.current?.offsetHeight ?? 0;
    if (!m || !tapado || lat === undefined || lon === undefined) return;
    const { y } = m.latLngToContainerPoint([lat, lon]);
    if (y < tapado + 40) m.panBy([0, y - (tapado + m.getSize().y) / 2]);
    cuadro.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [lat, lon]);
  const bajar = useCallback(() => {
    if (debajo.current?.offsetHeight) debajo.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);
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
      // markercluster se registra sobre window.L; se usa el objeto exportado (ver GeovisorTramites).
      (window as unknown as { L: typeof Lm }).L = Lm;
      await import("leaflet.markercluster");
      if (cancelado || !caja.current || mapa.current) return;
      const m = Lm.map(caja.current, { zoomControl: false, zoomSnap: 0.5 }).setView(CENTRO, 9.5);
      Lm.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "Base © OpenStreetMap. Capas: RUNAP, MADS, DANE, IDEAM, Humboldt", maxZoom: 19, crossOrigin: true, opacity: 0.65 }).addTo(m);
      for (const [nombre, z] of [["contexto", "350"], ["limites", "360"], ["nombres", "405"], ["lluvia", "410"], ["rios", "420"], ["agua", "430"], ["aro", "440"]]) m.createPane(nombre).style.zIndex = z;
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
      Lm.polygon(l.anillos, { pane: "limites", color: sel ? "#d9660b" : "#40ab85", weight: sel ? 3 : 1.4, fillColor: sel ? "#ff8623" : "#82c9ab", fillOpacity: sel ? 0.08 : 0.04, interactive: false }).addTo(grupo);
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
      e.target.closeTooltip?.();
      // Mientras se mide, un clic sobre un símbolo cuenta como un clic en el mapa.
      if (midiendo) marcar([e.latlng.lat, e.latlng.lng]);
      else {
        setElegido(id);
        ocultarPanelEnTelefono();
      }
    };
    // Las estaciones que se tapan se reúnen en un número por red, que al tocarlo las separa.
    // El recuadro lleva el color de la condición más desfavorable de las que reúne: `visibles` viene en ese orden.
    const conColor = (red: Red) => red === "AIRE" || (red === "MDC" && parametroDe("MDC", visor.agua)?.mejor !== undefined);
    const orden = new Map<import("leaflet").Layer, number>();
    const grupos = new Map<string, import("leaflet").MarkerClusterGroup>();
    const grupoDe = (clave: Red | "gris") => {
      const previo = grupos.get(clave);
      if (previo) return previo;
      const { color, radio, que } = GRUPO[clave];
      const nuevo = Lm.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: radio,
        zoomToBoundsOnClick: !midiendo,
        spiderfyOnMaxZoom: !midiendo,
        iconCreateFunction: (c) => {
          const n = c.getChildCount();
          const categoria = clave !== "gris" && conColor(clave) ? visibles[Math.min(...c.getAllChildMarkers().map((x) => orden.get(x) ?? Infinity))]?.categoria : null;
          return Lm.divIcon({
            className: "",
            iconSize: [30, 26],
            html: `<span title="${n} ${que}. Toque para separarlas." style="display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:7px;background:${categoria?.fondo ?? color};color:${categoria?.texto ?? "#fff"};border:2px solid ${categoria ? "#1c1917" : "#fff"};font:700 13px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.45)">${n}</span>`,
          });
        },
      });
      if (midiendo) nuevo.on("clusterclick", (e) => marcar([(e as import("leaflet").LeafletMouseEvent).latlng.lat, (e as import("leaflet").LeafletMouseEvent).latlng.lng]));
      grupos.set(clave, nuevo);
      return nuevo;
    };
    // Las que no tienen datos en el periodo van debajo de las demás, sin relleno de color.
    for (const p of grises) {
      Lm.circleMarker([p.lat, p.lon], { pane: "lluvia", radius: grande ? 6 : 4, color: "#57534e", weight: 1.2, fillColor: "#e7e5e4", fillOpacity: 0.9 })
        .bindTooltip(`<strong>${esc(titulo(p))}</strong><br>${REDES[p.red].nombre}<br>Sin datos en el periodo. Tiene datos del ${fechaTexto(p.desde)} al ${fechaTexto(p.hasta)}.`)
        .on("click", elegir(p.id))
        .addTo(grupoDe("gris"));
    }
    for (const t of tramosVisibles) {
      Lm.polyline(t.trazo, { pane: "rios", color: "#44403c", weight: 7, interactive: false }).addTo(grupo);
      Lm.polyline(t.trazo, { pane: "rios", color: color.get(t.hasta), weight: 4.5 }).bindTooltip(esc(t.rio), { sticky: true }).on("click", elegir(t.hasta)).addTo(grupo);
    }
    const maximo = Math.max(0, ...visibles.filter((p) => p.red === "RHC").map((p) => p.valor));
    for (const [i, p] of visibles.entries()) {
      const rotulo = `<strong>${esc(titulo(p))}</strong><br>${esc(p.indicador)}: ${esc(p.texto)}${p.categoria ? `, ${p.categoria.nombre}` : ""}`;
      const lugar: [number, number] = [p.lat, p.lon];
      const capa =
        p.red === "AIRE"
          ? Lm.marker(lugar, {
              keyboard: true,
              alt: `${titulo(p)}: ${p.texto}`,
              icon: Lm.divIcon({
                className: "",
                iconSize: grande ? [42, 42] : [28, 28],
                html: `<span style="display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:9999px;background:${p.categoria!.fondo};color:${p.categoria!.texto};border:1.5px solid #1c1917;font:700 ${grande ? 16 : 12}px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35)">${esc(p.texto)}</span>`,
              }),
            })
          : p.categoria
            ? Lm.circleMarker(lugar, { pane: p.red === "MDC" ? "agua" : "lluvia", radius: p.red === "MDC" ? (grande ? 8 : 5.5) : grande ? 12 : 9, color: "#1c1917", weight: 1, dashArray: p.incompleto ? "3 3" : undefined, fillColor: p.categoria.fondo, fillOpacity: p.incompleto ? 0.35 : 1 })
            : Lm.circleMarker(lugar, { pane: "lluvia", radius: radioLluvia(p.valor, maximo) * (grande ? 1.4 : 1), color: COLOR_LLUVIA, weight: 1.2, dashArray: p.incompleto ? "3 3" : undefined, fillColor: COLOR_LLUVIA, fillOpacity: p.incompleto ? 0.02 : 0.3 });
      orden.set(capa, i);
      capa.bindTooltip(rotulo).on("click", elegir(p.id)).addTo(grupoDe(p.red));
    }
    for (const g of grupos.values()) g.addTo(grupo);
  }, [listo, visibles, grises, tramosVisibles, grande, midiendo, marcar, ocultarPanelEnTelefono, visor.agua]);

  // El punto elegido lleva un aro aparte: así no se vuelven a juntar las estaciones que se acaban de separar.
  useEffect(() => {
    const [Lm, m] = [L.current, mapa.current];
    if (!listo || !Lm || !m || !ficha) return;
    const aro = Lm.circleMarker([ficha.lat, ficha.lon], { pane: "aro", radius: grande ? 25 : 18, color: "#1c1917", weight: 3, fill: false, interactive: false }).addTo(m);
    return () => void aro.remove();
  }, [listo, ficha, grande]);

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
          setGeo((g) => ({ ...g, [c.id]: geo.features }));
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

  // Medir: el clic en el mapa marca un vértice, el centro o un polígono.
  useEffect(() => {
    const m = mapa.current;
    if (!listo || !m || !midiendo) return;
    const clic = (e: import("leaflet").LeafletMouseEvent) => marcar([e.latlng.lat, e.latlng.lng]);
    m.on("click", clic);
    m.getContainer().style.cursor = "crosshair";
    return () => {
      m.off("click", clic);
      m.getContainer().style.cursor = "";
    };
  }, [midiendo, marcar, listo]);

  useEffect(() => {
    const [Lm, grupo] = [L.current, medida.current];
    if (!listo || !Lm || !grupo) return;
    grupo.clearLayers();
    const estilo = { color: "#d9660b", weight: 2.5, dashArray: "6 5", fillColor: "#ff8623", fillOpacity: 0.1, interactive: false };
    if (zona) Lm.polygon(zona.poligonos, estilo).addTo(grupo);
    const marcas = modo === "cerca" ? (centro ? [centro] : []) : modo === "poligono" ? [] : vertices;
    if (!zona && marcas.length > 1) Lm.polyline(marcas, { ...estilo, fill: false }).addTo(grupo);
    for (const v of marcas) Lm.circleMarker(v, { radius: 4, color: "#ffffff", weight: 1.5, fillColor: "#d9660b", fillOpacity: 1, interactive: false }).addTo(grupo);
    if (modo === "distancia" && marcas.length > 1) {
      const total = marcas.slice(1).reduce((s, v, i) => s + distanciaM(marcas[i], v), 0);
      Lm.tooltip({ permanent: true, direction: "top", offset: [0, -6], interactive: false }).setLatLng(marcas[marcas.length - 1]).setContent(formatoDistancia(total)).addTo(grupo);
    }
  }, [zona, modo, centro, vertices, listo]);

  const irA = (p: Pick<PuntoVisor, "id" | "lat" | "lon">) => {
    setElegido(p.id);
    ocultarPanelEnTelefono();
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
  const deZona = midiendo && zona !== null;
  const salida = deZona ? dentro : visibles;
  const encuadrar = (puntos: [number, number][]) => {
    if (L.current && puntos.length > 1) mapa.current?.fitBounds(L.current.latLngBounds(puntos), { padding: [40, 40], maxZoom: 15 });
    else if (puntos.length) mapa.current?.setView(puntos[0], Math.max(mapa.current.getZoom(), 12));
  };
  const limpiar = () => {
    setVertices([]);
    setCentro(null);
    setPoligono(null);
  };
  const columnas = () => encendidas.map((c) => ({ nombre: columnaCapa(c.capa), de: (p: PuntoVisor) => nombresDelPunto(c, p) }));
  const reporte = () => {
    const ids = new Set(salida.map((p) => p.id));
    const html = htmlReporteVisor({
      titulo: deZona ? "Reporte de la red de monitoreo en la zona seleccionada" : "Reporte de la red de monitoreo en la jurisdicción",
      periodo: intervalo(periodo.desde, periodo.hasta),
      filtros: [...(filtro.redes.includes("AIRE") ? [["Contaminante del aire", nombreAire] as [string, string]] : []), ...(filtro.municipio ? [["Municipio", filtro.municipio] as [string, string]] : []), ...(filtro.q ? [["Búsqueda", filtro.q] as [string, string]] : [])],
      puntos: salida,
      tramos: tramosVisibles.filter((t) => ids.has(t.hasta)),
      limites,
      capas: encendidas.map((c) => relacionar(c, salida, deZona ? zona : null)),
      ...(deZona ? { zona, area: formatoArea(areaZona(zona)), perimetro: formatoDistancia(perimetroZona(zona)) } : {}),
      generado: new Date().toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" }),
    });
    if (abrirInformeHtml(html, `${archivo}.html`) === "descargado") avisar("El navegador bloqueó la ventana. El reporte se descargó: ábralo e imprímalo o guárdelo como PDF.");
  };
  const nombresDe = (ps: PuntoSinUbicar[]) => ps.filter((p) => filtro.redes.includes(p.red)).map((p) => p.nombre);
  const sinDato = filtro.redes.reduce((n, r) => n + visor.cuentas[r].total - visor.cuentas[r].conDato, 0);
  const lluvia = visor.hidro === "PRECIPITACION";
  const datoDe: Record<Red, { name: string; rotulo: string; valor: string; opciones: { codigo: string; nombre: string }[]; punto: string }> = {
    AIRE: {
      name: "parametro",
      rotulo: "Contaminante del aire",
      valor: visor.parametro,
      opciones: visor.parametros.map((p) => ({ ...p, nombre: p.nombre.replace(/^Material particulado (.+)$/, "$1, material particulado") })),
      punto: "Cada círculo muestra el ICA del aire del último día válido.",
    },
    MDC: { name: "agua", rotulo: "Dato de las corrientes", valor: visor.agua, opciones: visor.aguas, punto: `${visor.ultimo ? "Cada punto muestra su último muestreo." : "Cada punto muestra la mediana de sus muestras del periodo."} El tramo de corriente entre dos puntos toma el valor del punto aguas abajo.` },
    RHC: {
      name: "hidro",
      rotulo: "Dato hidrometeorológico",
      valor: visor.hidro,
      opciones: visor.hidros,
      punto: visor.ultimo ? "Cada círculo muestra el último dato de la estación." : lluvia ? "Cada círculo muestra la lluvia del periodo o, si pasa de un año, la media anual." : "Cada círculo muestra la media del periodo.",
    },
  };
  const porMunicipio = limites.map((l) => ({ nombre: l.nombre, n: filtrarVisor(puntos, { ...filtro, municipio: l.nombre }).length })).filter((m) => m.n > 0 || m.nombre === filtro.municipio).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, "es"));
  const parametroRed: Record<Red, string> = { AIRE: visor.parametro, MDC: visor.agua, RHC: visor.hidro };
  const consultaDe = (p: PuntoVisor | EstacionSinDato) => `/red-monitoreo?${new URLSearchParams({ red: p.red, parametro: parametroRed[p.red], estacion: p.id, ...("texto" in p ? { desde: periodo.desde, hasta: periodo.hasta } : { periodo: "todo" }) })}`;

  return (
    <div className="space-y-4 xl:mx-[calc((100%-100vw)/2+2rem)]">
      <form action="/red-monitoreo/visor" className="space-y-3 rounded-md border border-stone-200 bg-white p-4">
        <div className="grid items-start gap-3 md:grid-cols-3" role="group" aria-label="Redes en el mapa">
          {ORDEN.map((r) => {
            const activa = filtro.redes.includes(r);
            return (
              <RedDelMapa
                key={r}
                red={r}
                activa={activa}
                fija={activa && filtro.redes.length === 1}
                cuentas={visor.cuentas[r]}
                grises={visor.sinDato.filter((e) => e.red === r).length}
                cambiar={() => setFiltro({ ...filtro, redes: ORDEN.filter((x) => (x === r ? !activa : filtro.redes.includes(x))) })}
                ultimo={visor.ultimos[r]}
                {...datoDe[r]}
              />
            );
          })}
        </div>
        {filtro.redes.length < ORDEN.length && <input type="hidden" name="red" value={filtro.redes.join(",")} />}
        <div data-guia="fechas" className="flex flex-wrap items-end gap-3 [&_fieldset>div.relative]:flex-[0_1_11rem]">
          {filtro.redes.some((r) => r !== "AIRE") ? (
            <fieldset className="text-xs font-medium text-stone-600">
              <legend>Dato en el mapa</legend>
              <div className="mt-1 flex overflow-hidden rounded-md border border-stone-300 text-sm">
                {[
                  { ver: "resumen", texto: "Resumen del periodo" },
                  { ver: "ultimo", texto: "Último dato" },
                ].map((o) => (
                  <label key={o.ver} className="cursor-pointer px-3 py-2 font-normal text-stone-700 hover:bg-stone-50 has-[:checked]:bg-cdmb-200 has-[:checked]:font-medium has-[:checked]:text-cdmb-950 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-stone-900">
                    <input type="radio" name="ver" value={o.ver} defaultChecked={visor.ultimo === (o.ver === "ultimo")} onChange={(e) => e.currentTarget.form?.requestSubmit()} className="sr-only" />
                    {o.texto}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <input type="hidden" name="ver" value={visor.ultimo ? "ultimo" : "resumen"} />
          )}
          <CampoPeriodo desde={periodo.desde} hasta={periodo.hasta} clave={periodo.clave} disponible={visor.disponible} meses={visor.meses} />
          <button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Aplicar fechas</button>
        </div>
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
              {pestana === "buscar" && (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" aria-hidden />
                    <input value={filtro.q} onChange={(e) => setFiltro({ ...filtro, q: e.target.value })} placeholder="Estación, punto o código" aria-label="Buscar estación, punto o código" className="w-full rounded-md border border-stone-300 py-2 pl-8 pr-2 text-sm" />
                  </div>
                  {filtro.q.trim().length > 1 && (
                    <ul className="mt-1 divide-y divide-stone-100 rounded-md border border-stone-200 text-xs">
                      {[...visibles, ...grises].slice(0, 6).map((p) => (
                        <li key={p.id}>
                          <button type="button" onClick={() => irA(p)} className="w-full truncate px-2.5 py-1.5 text-left hover:bg-stone-50">
                            {titulo(p)}, {p.municipio}
                            {"desde" in p && <span className="text-stone-500"> (sin datos en el periodo)</span>}
                          </button>
                        </li>
                      ))}
                      {visibles.length + grises.length === 0 && <li className="px-2.5 py-1.5 text-stone-500">Sin resultados.</li>}
                    </ul>
                  )}
                  <Rotulo>Municipio</Rotulo>
                  <ul>
                    {porMunicipio.map((m) => (
                      <li key={m.nombre}>
                        <button type="button" aria-pressed={m.nombre === filtro.municipio} onClick={() => elegirMunicipio(m.nombre === filtro.municipio ? "" : m.nombre)} className={`flex w-full justify-between rounded px-2 py-1 text-left text-[13px] ${m.nombre === filtro.municipio ? "bg-cdmb-200 text-cdmb-950" : "text-stone-800 hover:bg-stone-50"}`}>
                          {m.nombre}
                          <span className="tabular-nums opacity-70">{m.n}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {(filtro.q || filtro.municipio) && (
                    <button type="button" onClick={() => {
                        elegirMunicipio("");
                        setFiltro((f) => ({ ...f, municipio: "", q: "" }));
                      }} className={`${ACCION} mt-3`}>
                      <Undo2 className="h-3.5 w-3.5" aria-hidden />
                      Quitar filtros
                    </button>
                  )}
                  {sinDato > 0 && (
                    <p className="mt-3 text-[11px] leading-snug text-stone-600">
                      <Link prefetch={false} href={`/red-monitoreo/visor?${new URLSearchParams({ parametro: visor.parametro, agua: visor.agua, hidro: visor.hidro, ver: visor.ultimo ? "ultimo" : "resumen", periodo: "todo", ...(filtro.redes.length < ORDEN.length && { red: filtro.redes.join(",") }) })}`} className="font-medium text-cdmb-700 hover:underline">
                        Ver todas las fechas
                      </Link>
                    </p>
                  )}
                  <SinUbicar titulo="sin coordenadas" nombres={nombresDe(visor.sinCoordenadas)} />
                  <SinUbicar titulo="fuera de los 13 municipios" nombres={nombresDe(visor.fuera)} />
                </>
              )}

              {pestana === "capas" && (
                <>
                  <Casilla marcada={verNombres} cambiar={setVerNombres}>
                    Nombres de los municipios
                  </Casilla>
                  <Casilla marcada={verSinDato} cambiar={setVerSinDato}>
                    <span className="h-3 w-3 flex-none rounded-full border border-stone-600 bg-stone-200" aria-hidden />
                    Estaciones sin datos en el periodo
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
                <PanelMedirRed
                  modo={modo}
                  onModo={(m) => {
                    limpiar();
                    setElegido(null);
                    setModo(m);
                  }}
                  puntos={vertices}
                  onPuntos={setVertices}
                  centro={modo === "cerca" ? centro : null}
                  radio={radio}
                  onRadio={setRadio}
                  capa={capaZona}
                  onCapa={(c) => {
                    setPoligono(null);
                    setCapaZona(c);
                    // La capa anterior se apaga para que solo se vean los polígonos que se pueden elegir.
                    setActivas((a) => [...a.filter((x) => x !== capaZona && x !== c), ...(c === "municipios" ? [] : [c])]);
                  }}
                  poligonos={poligonos}
                  poligono={poligono}
                  onPoligono={(i) => {
                    setPoligono(i);
                    if (i !== null) encuadrar(poligonos[i].poligonos.flatMap((p) => p[0]));
                  }}
                  zona={zona}
                  dentro={dentro}
                  municipios={municipios}
                  onUbicar={(ps) => {
                    if (modo === "cerca") setCentro(ps[ps.length - 1]);
                    else setVertices((v) => [...v, ...ps]);
                    encuadrar(modo === "cerca" ? ps.slice(-1) : [...vertices, ...ps]);
                  }}
                  onLimpiar={limpiar}
                  onIrA={irA}
                  titulo={titulo}
                />
              )}
            </div>
            <div className="border-t border-stone-200 px-4 py-3">
              <p className="mb-2 text-xs text-stone-600">
                {deZona ? "En la zona" : "En el mapa"}: {salida.length} {salida.length === 1 ? "punto" : "puntos"}
              </p>
              <p className="mb-2 text-[11px] leading-snug text-stone-600">{encendidas.length ? `Relacionados con: ${encendidas.map((c) => c.capa.etiqueta.toLowerCase().replace("aica", "AICA")).join(", ")}.` : "Encienda capas para relacionarlas en el reporte."}</p>
              <div data-guia="reporte" className="flex flex-wrap gap-2">
                <button type="button" disabled={!salida.length} onClick={reporte} className={ACCION}>
                  <FileText className="h-3.5 w-3.5" aria-hidden />
                  Reporte (PDF)
                </button>
                {descarga && (
                  <>
                    <button type="button" disabled={!salida.length} onClick={() => descargar(`${archivo}.csv`, csvVisor(salida, periodo, columnas()), "text/csv;charset=utf-8")} className={ACCION}>
                      <Download className="h-3.5 w-3.5" aria-hidden />
                      CSV
                    </button>
                    <button type="button" disabled={!salida.length} onClick={() => descargar(`${archivo}.geojson`, geoJsonVisor(salida, periodo, deZona ? zona : null, columnas()), "application/geo+json")} className={ACCION}>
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
          <Leyenda puntos={visibles} grises={grises.length} aire={nombreAire} escalas={visor.escalas} ultimos={visor.ultimos} />
          {ficha && (
            <div ref={cuadro} className="absolute left-16 right-3 top-3 z-[1000] hidden md:block">
              <Ficha punto={ficha} parametro={parametroRed[ficha.red]} capas={encendidas} consulta={consultaDe(ficha)} cerrar={() => setElegido(null)} alCargar={despejar} className="shadow-lg" />
            </div>
          )}
          {aviso && (
            <p role="status" className="absolute bottom-6 left-1/2 z-[1002] max-w-[90%] -translate-x-1/2 rounded-md bg-white px-4 py-2 text-sm text-stone-900 shadow-lg ring-1 ring-cdmb-300">
              {aviso}
            </p>
          )}
        </div>
      </div>
      {/* En el teléfono la ficha no cabe sobre el mapa: va debajo. */}
      {ficha && (
        <div ref={debajo} className="mt-3 md:hidden">
          <Ficha punto={ficha} parametro={parametroRed[ficha.red]} capas={encendidas} consulta={consultaDe(ficha)} cerrar={() => setElegido(null)} alCargar={bajar} className="" />
        </div>
      )}
    </div>
  );
}

function SinUbicar({ titulo, nombres }: { titulo: string; nombres: string[] }) {
  if (nombres.length === 0) return null;
  return (
    <details className="mt-2 text-[11px] text-stone-600">
      <summary className="cursor-pointer">
        {nombres.length} {titulo}
      </summary>
      <ul className="mt-1 space-y-0.5 pl-3">
        {[...nombres].sort((a, b) => a.localeCompare(b, "es")).map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ul>
    </details>
  );
}

function Leyenda({ puntos, grises, aire, escalas, ultimos }: { puntos: PuntoVisor[]; grises: number; aire: string; escalas: Visor["escalas"]; ultimos: Visor["ultimos"] }) {
  const redes = ORDEN.filter((r) => puntos.some((p) => p.red === r));
  if (redes.length === 0 && grises === 0) return null;
  return (
    <div className="absolute bottom-3 left-3 z-[999] hidden max-w-[15rem] rounded-md border border-stone-300 bg-white/95 px-3 py-2 text-[11px] leading-tight text-stone-700 shadow-sm sm:block">
      {redes.map((r) => {
        const ps = puntos.filter((p) => p.red === r);
        const categorias = ps[0].categoria ? (escalas[r] ?? categoriasPresentes(ps).map((c) => c.categoria)) : [];
        const color = ps[0].categoria ? "#57534e" : COLOR_LLUVIA;
        return (
          <div key={r} className="py-1">
            <p className="font-semibold text-stone-900">{r === "AIRE" ? `ICA del aire, ${aire.replace("Material particulado ", "")}` : ps[0].indicador}</p>
            {ultimos[r] && <p className="text-stone-500">Último dato: {fechaTexto(ultimos[r])}</p>}
            <ul className="mt-1 space-y-0.5">
              {categorias.map((c) => (
                <li key={c.nombre} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 flex-none rounded-full border border-stone-700" style={{ backgroundColor: c.fondo }} aria-hidden />
                  {c.nombre}
                </li>
              ))}
              {categorias.length === 0 && (
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 flex-none rounded-full border" style={{ borderColor: COLOR_LLUVIA, backgroundColor: `${COLOR_LLUVIA}4d` }} aria-hidden />A mayor círculo, más milímetros
                </li>
              )}
              {ps.some((p) => p.incompleto) && (
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 flex-none rounded-full border border-dashed" style={{ borderColor: color }} aria-hidden />
                  Menos del 75 % de los días
                </li>
              )}
            </ul>
          </div>
        );
      })}
      {grises > 0 && (
        <p className="flex items-center gap-1.5 py-1">
          <span className="h-2.5 w-2.5 flex-none rounded-full border border-stone-600 bg-stone-200" aria-hidden />
          Sin datos en el periodo ({grises})
        </p>
      )}
      <p className="flex items-start gap-1.5 py-1">
        <span className="flex h-3.5 min-w-4 flex-none items-center justify-center rounded bg-stone-700 px-0.5 text-[9px] font-bold text-white" aria-hidden>
          5
        </span>
        Estaciones juntas: toque para separarlas. Con color, el de la condición más desfavorable.
      </p>
    </div>
  );
}
