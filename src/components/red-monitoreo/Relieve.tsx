"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { CLASES, textoDistancia, type Cercano } from "@/lib/red-monitoreo-cruce";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { ALTURAS, colorColumna, SIN_DATO } from "@/lib/red-monitoreo-panorama-vistas";

type Malla = { oeste: number; sur: number; paso: number; columnas: number; filas: number };
type Geo = { features: { properties: { nombre?: string }; geometry: { type: string; coordinates: unknown } }[] };

/** Unidades de la escena por grado y cuántas veces se aumenta la altura para que se distinga. */
const ESCALA = 100;
export const AUMENTO = 3;
const METRO = ESCALA / 111_320;

/** Alto de la columna de mayor carga, y cuántas llevan su cifra encima. */
const ALTO_CARGA = 17;
const CON_CIFRA = 3;
/** Lo más que se acerca la vista cuando no hay un punto elegido. */
const CERCA = 25;

const ROTULO = "absolute left-0 top-0 whitespace-nowrap rounded-sm bg-white/85 px-1.5 py-0.5 text-[11px] font-semibold text-stone-800";
const ROTULO_ELEGIDO = "absolute left-0 top-0 z-10 whitespace-nowrap rounded-sm border-2 border-cdmb-700 bg-cdmb-200 px-2 py-0.5 text-sm font-semibold text-cdmb-950 underline underline-offset-4";

/** Trámites de `cerca` que llevan número en el mapa y en la lista del panel. */
export const NUMERADOS = 5;
export type Entorno = { id: string; lat: number; lon: number; km: number; cerca: Cercano[]; /** Puntos que se marcan en la zona. Sin ellos se ven las columnas de carga. */ puntos?: { id: string; codigo: string; lat: number; lon: number; color: string }[] };
/** Una zona por visitar, con su número. */
export type MarcaZona = { id: string; n: number; lat: number; lon: number; fondo: string; texto: string; titulo: string };
const NINGUNA: MarcaZona[] = [];
type Bajo = { x: number; y: number; punto?: PuntoPanorama; permiso?: Cercano };

type Escena = { rodear: (entorno: Entorno | null, zonas: MarcaZona[]) => void; poner: (puntos: PuntoPanorama[]) => void; pintar: (colores: Record<string, string | null> | null, elegido: string | null) => void; ver: (p: { agua: boolean; aire: boolean; carga: boolean }) => void; girar: (si: boolean) => void; enfocar: (municipio: string | null) => void; acercar: (factor: number) => void; cerrar: () => void };

type Props = {
  malla: Malla;
  nombres: string[];
  puntos: PuntoPanorama[];
  /** Color de cada municipio; null pinta el relieve por altura. */
  colores: Record<string, string | null> | null;
  elegido: string | null;
  /** `punto` llega cuando se toca una estación, un punto o una columna. */
  alElegir: (municipio: string | null, punto: PuntoPanorama | null) => void;
  capas: { agua: boolean; aire: boolean };
  /** Cambia los puntos por columnas con la carga contaminante de cada uno. */
  carga?: boolean;
  /** El punto de carga elegido, con los trámites que tiene alrededor. La vista se acerca a él. */
  entorno?: Entorno | null;
  /** Zonas por visitar. Se marcan cuando no hay un punto elegido. */
  zonas?: MarcaZona[];
  alTocarZona?: (id: string) => void;
  girar?: boolean;
  className?: string;
};

/** La jurisdicción en relieve, con sus corrientes y estaciones. Se gira y acerca con el ratón o los dedos; al tocar un municipio, queda elegido. */
export function Relieve({ malla, nombres, puntos, colores, elegido, alElegir, capas, carga = false, entorno = null, zonas = NINGUNA, alTocarZona, girar = false, className = "" }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const rotulos = useRef<HTMLDivElement>(null);
  const escena = useRef<Escena | null>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "sin">("cargando");
  const [cerca, setCerca] = useState<Bajo | null>(null);
  // El terreno no cambia: al consultar otro periodo solo se reemplazan los puntos y la vista queda donde estaba.
  const [terreno] = useState({ malla, nombres });
  const elegir = useRef(alElegir);
  useEffect(() => void (elegir.current = alElegir), [alElegir]);
  const tocarZona = useRef(alTocarZona);
  useEffect(() => void (tocarZona.current = alTocarZona), [alTocarZona]);

  useEffect(() => {
    let vigente = true;
    crear(caja.current!, rotulos.current!, terreno, (m, x) => elegir.current(m, x), setCerca, (id) => tocarZona.current?.(id))
      .then((e) => {
        if (!vigente) return e.cerrar();
        escena.current = e;
        setEstado("listo");
      })
      .catch((e) => {
        console.error("No se pudo dibujar el relieve:", e);
        if (vigente) setEstado("sin");
      });
    return () => {
      vigente = false;
      escena.current?.cerrar();
      escena.current = null;
    };
  }, [terreno]);

  useEffect(() => escena.current?.poner(puntos), [puntos, estado]);
  useEffect(() => escena.current?.rodear(entorno, zonas), [entorno, zonas, puntos, estado]);
  useEffect(() => escena.current?.pintar(colores, elegido), [colores, elegido, estado]);
  const conEntorno = entorno !== null;
  useEffect(() => {
    if (!conEntorno) escena.current?.enfocar(elegido);
  }, [elegido, conEntorno, estado]);
  useEffect(() => escena.current?.ver({ ...capas, carga }), [capas, carga, estado]);
  useEffect(() => escena.current?.girar(girar), [girar, estado]);

  return (
    <div className={`relative overflow-hidden ${className}`} role="region" aria-label="Relieve de la jurisdicción con sus estaciones y puntos de monitoreo">
      <div ref={caja} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <div ref={rotulos} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden />
      {cerca?.permiso && (
        <div className="pointer-events-none absolute z-20 w-60 rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 shadow-soft" style={{ left: Math.max(8, cerca.x - 120), top: cerca.y + 16 }}>
          <span className="flex items-start gap-1.5 font-semibold text-stone-900"><span className="mt-0.5 h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: CLASES[cerca.permiso.clase].color }} />{cerca.permiso.tipo}</span>
          <span className="mt-1 block">{[cerca.permiso.numero, cerca.permiso.fecha].filter(Boolean).join(", ")}</span>
          <span className="block">{[cerca.permiso.estado, `a ${textoDistancia(cerca.permiso.metros)} del punto`].filter(Boolean).join(", ")}</span>
        </div>
      )}
      {cerca?.punto && (
        <div className="pointer-events-none absolute z-10 w-56 rounded-md border border-stone-200 bg-white px-3 py-2 text-xs shadow-soft" style={{ left: Math.max(8, cerca.x - 112), top: cerca.y + 16 }}>
          <span className="block font-semibold text-stone-900">{cerca.punto.nombre}</span>
          {carga && cerca.punto.carga ? (
            <span className="mt-1 block text-stone-700">
              <strong className="text-sm text-stone-900">{cerca.punto.carga.menorQue && "< "}{kilos(cerca.punto.carga.kg)} kg/día</strong> de DBO5, {cerca.punto.carga.fecha.split("-").reverse().join("/")}
              <span className="block">{kilos(cerca.punto.carga.caudal)} L/s × {kilos(cerca.punto.carga.concentracion)} mg/L × 0,0864</span>
              {cerca.punto.carga.admite !== null && <span className="block">Máximo {kilos(cerca.punto.carga.admite)} kg/día</span>}
            </span>
          ) : (
          <span className="mt-1 inline-block rounded px-1.5 py-0.5 font-medium" style={{ backgroundColor: cerca.punto.categoria.fondo, color: cerca.punto.categoria.texto }}>
            {cerca.punto.rotulo ?? (cerca.punto.red === "AIRE" ? "ICA del aire" : "ICA7")} {cerca.punto.valor} · {cerca.punto.categoria.nombre}
          </span>
          )}
        </div>
      )}
      {estado === "listo" && (
        <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1 print:hidden">
          {([["Acercar", 0.75, Plus], ["Alejar", 1.35, Minus]] as const).map(([rotulo, factor, Signo]) => (
            <button key={rotulo} type="button" aria-label={rotulo} title={rotulo} onClick={() => escena.current?.acercar(factor)} className="flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-50">
              <Signo className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {estado !== "listo" && (
        <p className="absolute inset-0 flex items-center justify-center bg-stone-50 px-6 text-center text-sm text-stone-600">{estado === "cargando" ? "Cargando el relieve de la jurisdicción" : "Este navegador no puede mostrar el relieve. El mapa plano está en Visor."}</p>
      )}
    </div>
  );
}

async function crear(caja: HTMLDivElement, rotulos: HTMLDivElement, { malla, nombres }: Pick<Props, "malla" | "nombres">, alElegir: (m: string | null, punto: PuntoPanorama | null) => void, alAcercar: (c: Bajo | null) => void, alTocarZona: (id: string) => void): Promise<Escena> {
  const [T, { OrbitControls }, { LineSegments2 }, { LineSegmentsGeometry }, { LineMaterial }, bin, rios, limites] = await Promise.all([
    import("three"),
    import("three/examples/jsm/controls/OrbitControls.js"),
    import("three/examples/jsm/lines/LineSegments2.js"),
    import("three/examples/jsm/lines/LineSegmentsGeometry.js"),
    import("three/examples/jsm/lines/LineMaterial.js"),
    fetch("/geo/relieve_cdmb.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))),
    fetch("/geo/hidrografia_cdmb.geojson").then((r) => r.json() as Promise<Geo>),
    fetch("/geo/municipios_cdmb.geojson").then((r) => r.json() as Promise<Geo>),
  ]);
  const { columnas, filas, oeste, sur, paso } = malla;
  const n = columnas * filas;
  const alturas = new Int16Array(bin, 0, n);
  const de = new Uint8Array(bin, n * 2, n);
  const lat0 = sur + (filas * paso) / 2;
  const lon0 = oeste + (columnas * paso) / 2;
  const kx = ESCALA * Math.cos((lat0 * Math.PI) / 180);
  const enX = (lon: number) => (lon - lon0) * kx;
  const enZ = (lat: number) => -(lat - lat0) * ESCALA;
  const enY = (h: number) => h * METRO * AUMENTO;
  const indice = (lat: number, lon: number) => Math.min(filas - 1, Math.max(0, Math.round((lat - sur) / paso))) * columnas + Math.min(columnas - 1, Math.max(0, Math.round((lon - oeste) / paso)));

  /** Altura entre los cuatro nudos vecinos: de cerca, las marcas no quedan flotando ni hundidas. */
  const alturaEn = (lat: number, lon: number) => {
    const [f, c] = [Math.min(filas - 1.001, Math.max(0, (lat - sur) / paso)), Math.min(columnas - 1.001, Math.max(0, (lon - oeste) / paso))];
    const [f0, c0] = [Math.floor(f), Math.floor(c)];
    const h = (df: number, dc: number) => alturas[(f0 + df) * columnas + c0 + dc];
    return (h(0, 0) * (1 - (c - c0)) + h(0, 1) * (c - c0)) * (1 - (f - f0)) + (h(1, 0) * (1 - (c - c0)) + h(1, 1) * (c - c0)) * (f - f0);
  };

  const dibujo = new T.WebGLRenderer({ antialias: true, alpha: true });
  dibujo.setPixelRatio(Math.min(2, window.devicePixelRatio));
  caja.appendChild(dibujo.domElement);
  const mundo = new T.Scene();
  const camara = new T.PerspectiveCamera(32, 1, 1, 800);
  mundo.add(new T.HemisphereLight(0xffffff, 0xd9e6dc, 2.1));
  const sol = new T.DirectionalLight(0xfff6e5, 2.4);
  sol.position.set(-90, 70, -60);
  mundo.add(sol);

  // ── Terreno ──
  const posiciones = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    posiciones[i * 3] = enX(oeste + (i % columnas) * paso);
    posiciones[i * 3 + 1] = enY(alturas[i]);
    posiciones[i * 3 + 2] = enZ(sur + Math.floor(i / columnas) * paso);
  }
  const caras: number[] = [];
  const llena = (f: number, c: number) => f >= 0 && c >= 0 && f < filas - 1 && c < columnas - 1 && de[f * columnas + c] > 0 && de[f * columnas + c + 1] > 0 && de[(f + 1) * columnas + c] > 0 && de[(f + 1) * columnas + c + 1] > 0;
  const borde: number[] = [];
  const BASE = -2.5;
  const muro = (a: number, b: number) => {
    const [ax, ay, az, bx, by, bz] = [a * 3, a * 3 + 1, a * 3 + 2, b * 3, b * 3 + 1, b * 3 + 2].map((k) => posiciones[k]);
    borde.push(ax, ay, az, ax, BASE, az, bx, by, bz, bx, by, bz, ax, BASE, az, bx, BASE, bz);
  };
  for (let f = 0; f < filas - 1; f++) {
    for (let c = 0; c < columnas - 1; c++) {
      if (!llena(f, c)) continue;
      const [a, b, d, e] = [f * columnas + c, f * columnas + c + 1, (f + 1) * columnas + c, (f + 1) * columnas + c + 1];
      caras.push(a, b, d, b, e, d);
      if (!llena(f - 1, c)) muro(a, b);
      if (!llena(f + 1, c)) muro(e, d);
      if (!llena(f, c - 1)) muro(d, a);
      if (!llena(f, c + 1)) muro(b, e);
    }
  }
  const terreno = new T.BufferGeometry();
  terreno.setAttribute("position", new T.BufferAttribute(posiciones, 3));
  const tintes = new T.BufferAttribute(new Float32Array(n * 3), 3);
  terreno.setAttribute("color", tintes);
  terreno.setIndex(caras);
  terreno.computeVertexNormals();
  const suelo = new T.Mesh(terreno, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  mundo.add(suelo);
  const faldon = new T.BufferGeometry();
  faldon.setAttribute("position", new T.Float32BufferAttribute(borde, 3));
  mundo.add(new T.Mesh(faldon, new T.MeshBasicMaterial({ color: "#d9d5c7", side: T.DoubleSide })));

  // ── Líneas sobre el terreno ──
  const trazos = (lineas: [number, number][][], color: string, grosor: number, alza: number, recortar: boolean) => {
    const xs: number[] = [];
    for (const l of lineas) {
      // Se parte cada segmento al paso de la malla para que la línea siga el relieve.
      const p = l.flatMap(([lon, lat], i): [number, number][] => {
        const s = l[i + 1];
        if (!s) return [[lon, lat]];
        const k = Math.max(1, Math.ceil(Math.hypot(s[0] - lon, s[1] - lat) / paso));
        return Array.from({ length: k }, (_, j) => [lon + ((s[0] - lon) * j) / k, lat + ((s[1] - lat) * j) / k]);
      });
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]];
        const [ia, ib] = [indice(a[1], a[0]), indice(b[1], b[0])];
        if (recortar && (!de[ia] || !de[ib])) continue;
        xs.push(enX(a[0]), enY(alturas[ia]) + alza, enZ(a[1]), enX(b[0]), enY(alturas[ib]) + alza, enZ(b[1]));
      }
    }
    const g = new LineSegmentsGeometry();
    g.setPositions(xs);
    const m = new LineMaterial({ color: new T.Color(color).getHex(), linewidth: grosor });
    mundo.add(new LineSegments2(g, m));
  };
  type Anillo = [number, number][];
  trazos(rios.features.filter((f) => f.geometry.type === "LineString").map((f) => f.geometry.coordinates as Anillo), "#2f86c5", 2.2, 0.16, true);
  trazos(limites.features.flatMap((f) => (f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as Anillo[][]).flat() : (f.geometry.coordinates as Anillo[]))), "#ffffff", 1.6, 0.22, false);

  // ── Estaciones, puntos y columnas de carga ──
  const grupos = { AIRE: new T.Group(), MDC: new T.Group(), CARGA: new T.Group() };
  grupos.CARGA.visible = false;
  const tallo = new T.MeshBasicMaterial({ color: "#57534e" });
  mundo.add(grupos.AIRE, grupos.MDC, grupos.CARGA);
  /** `fijo` se dibuja aunque quede junto a otro: ninguna zona puede desaparecer del mapa. */
  type Rotulo = { lugar: InstanceType<typeof T.Vector3>; el: HTMLElement; fijo?: boolean };
  type Columna = Rotulo & { id: string; malla: InstanceType<typeof T.Mesh>; base: number; alto: number };
  let columnasCarga: Columna[] = [];
  let cifras: Rotulo[] = [];
  let numeros: Rotulo[] = [];
  let conFoco = false;
  let cercaDelPunto: Cercano[] = [];
  const alrededor = new T.Group();
  mundo.add(alrededor);
  /** Al acercarse a un punto las columnas se adelgazan: a esa escala taparían el kilómetro que las rodea. */
  const escalar = (foco: string | null, radio: number) => {
    const elegida = columnasCarga.find((c) => c.id === foco);
    const [ancho, alto] = elegida ? [(radio * 0.045) / 0.62, Math.min(1, (radio * 0.7) / elegida.alto)] : [1, 1];
    for (const c of columnasCarga) {
      // Las vecinas conservan la proporción, sin pasar del alto del encuadre.
      const suyo = Math.min(alto, (radio || Infinity) / c.alto);
      c.malla.scale.set(ancho, suyo, ancho);
      c.malla.position.y = c.base + (c.alto * suyo) / 2;
      c.lugar.y = c.base + c.alto * suyo + (elegida ? radio * 0.1 : 0.9);
    }
    cifras = elegida ? [elegida, ...columnasCarga.filter((c) => c !== elegida)] : columnasCarga.slice(0, CON_CIFRA);
    for (const c of columnasCarga) if (!cifras.includes(c)) c.el.style.visibility = "hidden";
  };
  const poner = (puntos: PuntoPanorama[]) => {
    for (const g of Object.values(grupos)) {
      for (const o of g.children as InstanceType<typeof T.Mesh>[]) {
        o.geometry.dispose();
        if (o.material !== tallo) (o.material as InstanceType<typeof T.Material>).dispose();
      }
      g.clear();
    }
    columnasCarga.forEach(({ el }) => el.remove());
    const conCarga = puntos.flatMap((p) => (p.carga && de[indice(p.lat, p.lon)] ? [{ p, c: p.carga }] : [])).sort((a, b) => b.c.kg - a.c.kg);
    const mayor = conCarga[0]?.c.kg || 1;
    for (const p of puntos) {
      const y = enY(alturas[indice(p.lat, p.lon)]);
      const aire = p.red === "AIRE";
      const alto = aire ? 5.5 : 1.3;
      const vara = new T.Mesh(new T.CylinderGeometry(aire ? 0.16 : 0.07, aire ? 0.16 : 0.07, alto, 8), tallo);
      vara.position.set(enX(p.lon), y + alto / 2, enZ(p.lat));
      const material = new T.MeshStandardMaterial({ color: p.categoria.fondo, roughness: 0.55, emissive: p.categoria.fondo, emissiveIntensity: 0.25 });
      const cabeza = new T.Mesh(aire ? new T.CylinderGeometry(1.15, 1.15, 0.9, 24) : new T.SphereGeometry(0.62, 18, 14), material);
      cabeza.position.set(enX(p.lon), y + alto, enZ(p.lat));
      cabeza.userData.punto = p;
      grupos[p.red].add(vara, cabeza);
    }
    columnasCarga = conCarga.map(({ p, c }) => {
      const alto = Math.max(0.35, (c.kg / mayor) * ALTO_CARGA);
      const color = colorColumna(c);
      const columna = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, alto, 20), new T.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: 0.2 }));
      const y = enY(alturaEn(p.lat, p.lon));
      columna.position.set(enX(p.lon), y + alto / 2, enZ(p.lat));
      columna.userData.punto = p;
      grupos.CARGA.add(columna);
      const el = document.createElement("span");
      el.textContent = `${p.codigo}: ${c.menorQue ? "< " : ""}${kilos(c.kg)} kg/día`;
      el.className = "absolute left-0 top-0 whitespace-nowrap rounded-sm border border-stone-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-stone-900";
      el.style.visibility = "hidden";
      rotulos.appendChild(el);
      return { id: p.id, malla: columna, base: y, alto, lugar: new T.Vector3(enX(p.lon), y + alto + 0.9, enZ(p.lat)), el };
    });
    escalar(null, 0);
  };

  // ── Nombres de los municipios ──
  const centros = nombres.map((nombre, k) => {
    let [x, z, c] = [0, 0, 0];
    for (let i = 0; i < n; i++) if (de[i] === k + 1) [x, z, c] = [x + posiciones[i * 3], z + posiciones[i * 3 + 2], c + 1];
    [x, z] = [x / c, z / c];
    const i = indice(lat0 - z / ESCALA, lon0 + x / kx);
    const el = document.createElement("span");
    el.textContent = nombre;
    el.className = ROTULO;
    rotulos.appendChild(el);
    return { nombre, celdas: c, lugar: new T.Vector3(x, enY(alturas[i]) + 1.6, z), el };
  });
  // Donde no caben dos nombres queda el del municipio elegido o, si no, el del más grande.
  let porTamano = [...centros].sort((a, b) => b.celdas - a.celdas);

  // ── Vista ──
  const mando = new OrbitControls(camara, dibujo.domElement);
  Object.assign(mando, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.35, minPolarAngle: 0.15, minDistance: CERCA, maxDistance: 230, autoRotateSpeed: 0.7, zoomToCursor: true });
  // La rueda sola mueve la página; con Ctrl acerca el relieve.
  mando.enableZoom = false;
  const conRueda = (e: WheelEvent) => void (mando.enableZoom = e.ctrlKey);
  dibujo.domElement.addEventListener("wheel", conRueda, { capture: true, passive: true });
  const INICIO = { camara: new T.Vector3(-26, 88, 106), centro: new T.Vector3(3, 0, 9) };
  let vuelo: { t: number; de: [InstanceType<typeof T.Vector3>, InstanceType<typeof T.Vector3>]; a: [InstanceType<typeof T.Vector3>, InstanceType<typeof T.Vector3>] } | null = null;
  const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const volar = (posicion: InstanceType<typeof T.Vector3>, centro: InstanceType<typeof T.Vector3>) => {
    if (quieto) {
      camara.position.copy(posicion);
      mando.target.copy(centro);
    } else vuelo = { t: 0, de: [camara.position.clone(), mando.target.clone()], a: [posicion, centro] };
    pedir();
  };

  let cuadro = 0;
  let sucio = true;
  const pedir = () => {
    sucio = true;
    if (!cuadro) cuadro = requestAnimationFrame(paso1);
  };
  const v = new T.Vector3();
  const ubicarNombres = () => {
    const { clientWidth: w, clientHeight: h } = caja;
    const puestos: [number, number, number][] = [];
    if (!grupos.CARGA.visible) for (const { el } of cifras) el.style.visibility = "hidden";
    // En la vista de carga mandan las cifras de las columnas; los nombres ocupan lo que quede libre.
    // Junto a un punto elegido van primero su cifra y los números de los trámites.
    const conColumnas = grupos.CARGA.visible ? cifras : [];
    const orden: Rotulo[] = conFoco ? [...conColumnas.slice(0, 1), ...numeros, ...conColumnas.slice(1), ...porTamano] : numeros.length ? [...numeros, ...porTamano] : [porTamano[0], ...conColumnas, ...porTamano.slice(1)];
    for (const { lugar, el, fijo } of orden) {
      v.copy(lugar).project(camara);
      const [x, y] = [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
      const ancho = el.offsetWidth || 60;
      const cabe = v.z < 1 && x > ancho / 2 && x < w - ancho / 2 && y > 10 && y < h - 10 && (fijo || !puestos.some(([a, b, c]) => Math.abs(a - x) < (c + ancho) / 2 + 2 && Math.abs(b - y) < 20));
      el.style.visibility = cabe ? "visible" : "hidden";
      if (!cabe) continue;
      puestos.push([x, y, ancho]);
      el.style.transform = `translate(${x - ancho / 2}px, ${y - 10}px)`;
    }
  };
  function paso1() {
    cuadro = 0;
    if (vuelo) {
      vuelo.t = Math.min(1, vuelo.t + 1 / 50);
      const s = vuelo.t * vuelo.t * (3 - 2 * vuelo.t);
      camara.position.lerpVectors(vuelo.de[0], vuelo.a[0], s);
      mando.target.lerpVectors(vuelo.de[1], vuelo.a[1], s);
      if (vuelo.t === 1) vuelo = null;
      sucio = true;
    }
    const movio = mando.update();
    if (sucio || movio) {
      sucio = false;
      dibujo.render(mundo, camara);
      ubicarNombres();
    }
    if (vuelo || movio || mando.autoRotate) cuadro = requestAnimationFrame(paso1);
  }
  mando.addEventListener("change", pedir);
  mando.addEventListener("start", () => void (vuelo = null));

  const medida = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = caja;
    if (!w || !h) return;
    dibujo.setSize(w, h);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    pedir();
  });
  medida.observe(caja);

  // ── Tocar y pasar el cursor ──
  const rayo = new T.Raycaster();
  const apuntar = (e: PointerEvent) => {
    const r = dibujo.domElement.getBoundingClientRect();
    rayo.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camara);
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const permisoBajo = () => {
    const i = rayo.intersectObjects(alrededor.children.filter((o) => o instanceof T.InstancedMesh))[0]?.instanceId;
    return i === undefined ? undefined : cercaDelPunto[i];
  };
  const puntoBajo = () => rayo.intersectObjects(Object.values(grupos).filter((g) => g.visible).flatMap((g) => g.children)).find((i) => i.object.userData.punto)?.object.userData.punto as PuntoPanorama | undefined;
  let antes = false;
  const mover = (e: PointerEvent) => {
    if (e.buttons) return;
    const { x, y } = apuntar(e);
    const permiso = permisoBajo();
    const punto = permiso ? undefined : puntoBajo();
    if (punto || permiso || antes) alAcercar(punto || permiso ? { x, y, punto, permiso } : null);
    antes = Boolean(punto || permiso);
  };
  let toque: [number, number] | null = null;
  const bajar = (e: PointerEvent) => void (toque = [e.clientX, e.clientY]);
  const soltar = (e: PointerEvent) => {
    if (!toque || Math.hypot(e.clientX - toque[0], e.clientY - toque[1]) > 5) return;
    const { x, y } = apuntar(e);
    // Con el dedo no hay cursor que pase por encima: al tocar el trámite salen sus datos.
    const permiso = permisoBajo();
    antes = Boolean(permiso);
    alAcercar(permiso ? { x, y, permiso } : null);
    if (permiso) return;
    const punto = puntoBajo();
    if (punto) return alElegir(punto.municipio, punto);
    const cara = rayo.intersectObject(suelo)[0]?.face;
    alElegir(cara ? (nombres[de[cara.a] - 1] ?? null) : null, null);
  };
  dibujo.domElement.addEventListener("pointermove", mover);
  dibujo.domElement.addEventListener("pointerdown", bajar);
  dibujo.domElement.addEventListener("pointerup", soltar);

  camara.position.copy(INICIO.camara).multiplyScalar(quieto ? 1 : 1.35);
  mando.target.copy(INICIO.centro);
  volar(INICIO.camara, INICIO.centro);

  const rampa = ALTURAS.map(([h, c]) => [h, new T.Color(c)] as const);
  const porAltura = (h: number, salida: InstanceType<typeof T.Color>) => {
    const i = Math.max(1, rampa.findIndex(([tope]) => h <= tope));
    const [a, b] = [rampa[i - 1], rampa[i]];
    return salida.lerpColors(a[1], b[1], (h - a[0]) / (b[0] - a[0]));
  };

  return {
    pintar(colores, elegido) {
      const [c, blanco, gris] = [new T.Color(), new T.Color("#f5f4ef"), new T.Color(SIN_DATO)];
      const fijos = colores && nombres.map((m) => (colores[m] ? new T.Color(colores[m]!) : gris));
      const k = elegido ? nombres.indexOf(elegido) + 1 : 0;
      for (let i = 0; i < n; i++) {
        if (fijos) c.copy(fijos[de[i] - 1] ?? gris);
        else porAltura(alturas[i], c);
        if (k && de[i] !== k) c.lerp(blanco, 0.7);
        tintes.setXYZ(i, c.r, c.g, c.b);
      }
      tintes.needsUpdate = true;
      centros.forEach(({ nombre, el }) => (el.className = nombre === elegido ? ROTULO_ELEGIDO : ROTULO));
      porTamano = [...centros].sort((a, b) => Number(b.nombre === elegido) - Number(a.nombre === elegido) || b.celdas - a.celdas);
      pedir();
    },
    poner(puntos) {
      poner(puntos);
      pedir();
    },
    rodear(entorno, zonas) {
      for (const o of alrededor.children as InstanceType<typeof T.Mesh>[]) {
        o.geometry.dispose();
        (o.material as InstanceType<typeof T.Material>).dispose();
      }
      alrededor.clear();
      numeros.forEach(({ el }) => el.remove());
      numeros = [];
      cercaDelPunto = [];
      alAcercar(null);
      conFoco = entorno !== null;
      const sobre = (lat: number, lon: number, alza = 0) => new T.Vector3(enX(lon), enY(alturaEn(lat, lon)) + alza, enZ(lat));
      const linea = (xs: number[], color: string, grosor: number) => {
        const g = new LineSegmentsGeometry();
        g.setPositions(xs);
        alrededor.add(new LineSegments2(g, new LineMaterial({ color: new T.Color(color).getHex(), linewidth: grosor })));
      };
      const LADOS = 120;
      const circulo = (centro: { lat: number; lon: number }, radio: number, alza: number) => {
        const vuelta = Array.from({ length: LADOS + 1 }, (_, i) => {
          const a = (i / LADOS) * 2 * Math.PI;
          const [lat, lon] = [centro.lat + (Math.sin(a) * radio) / ESCALA, centro.lon + (Math.cos(a) * radio) / kx];
          return { dentro: de[indice(lat, lon)] > 0, v: sobre(lat, lon, alza) };
        });
        const aro = vuelta.slice(1).flatMap((b, i) => (b.dentro && vuelta[i].dentro ? [...vuelta[i].v, ...b.v] : []));
        if (aro.length) linea(aro, "#1c4a36", 2);
      };
      const numero = (texto: string, color: string, lugar: InstanceType<typeof T.Vector3>, tamano: string): Rotulo => {
        const el = document.createElement("span");
        el.textContent = texto;
        el.className = `absolute left-0 top-0 flex items-center justify-center rounded-full border border-white text-[11px] font-semibold text-white ${tamano}`;
        el.style.backgroundColor = color;
        el.style.visibility = "hidden";
        rotulos.appendChild(el);
        return { lugar, el };
      };
      if (!entorno) {
        escalar(null, 0);
        numeros = zonas.map((z) => {
          const r = numero(String(z.n), z.fondo, sobre(z.lat, z.lon, 0.6), "h-6 w-6 cursor-pointer pointer-events-auto shadow-soft");
          r.el.style.color = z.texto;
          r.el.title = z.titulo;
          r.el.addEventListener("click", () => alTocarZona(z.id));
          return { ...r, fijo: true };
        });
        return pedir();
      }
      const { km, puntos } = entorno;
      const punto = entorno;
      const radio = km * 1000 * METRO;
      escalar(puntos ? null : punto.id, puntos ? 0 : radio);
      cercaDelPunto = entorno.cerca.filter((p) => de[indice(p.lat, p.lon)]);

      circulo(punto, radio, radio * 0.02);
      const rotulo = (texto: string, lugar: InstanceType<typeof T.Vector3>): Rotulo => {
        const el = document.createElement("span");
        el.textContent = texto;
        el.className = ROTULO;
        el.style.visibility = "hidden";
        rotulos.appendChild(el);
        return { lugar, el };
      };
      if (cercaDelPunto.length) {
        const r = radio * 0.028;
        const c = new T.Color();
        const marcas = new T.InstancedMesh(new T.SphereGeometry(r, 16, 12), new T.MeshBasicMaterial(), cercaDelPunto.length);
        cercaDelPunto.forEach((p, i) => {
          marcas.setMatrixAt(i, new T.Matrix4().setPosition(sobre(p.lat, p.lon, r)));
          marcas.setColorAt(i, c.set(CLASES[p.clase].color));
        });
        alrededor.add(marcas);
        const primeros = entorno.cerca.slice(0, NUMERADOS).filter((p) => cercaDelPunto.includes(p));
        const centro = sobre(punto.lat, punto.lon, radio * 0.03);
        const rayas = primeros.flatMap((p) => {
          const fin = sobre(p.lat, p.lon, r);
          return Array.from({ length: 12 }, (_, k) => [k / 12, (k + 1) / 12].flatMap((t) => {
            const [lat, lon] = [punto.lat + (p.lat - punto.lat) * t, punto.lon + (p.lon - punto.lon) * t];
            return t === 0 ? [...centro] : t === 1 ? [...fin] : [...sobre(lat, lon, radio * 0.03)];
          })).flat();
        });
        linea(rayas, "#44403c", 1.4);
        numeros = primeros.map((p) => numero(String(entorno.cerca.indexOf(p) + 1), CLASES[p.clase].color, sobre(p.lat, p.lon, radio * 0.09), "h-5 w-5"));
      }
      for (const p of puntos ?? []) {
        const alto = radio * 0.16;
        const vara = new T.Mesh(new T.CylinderGeometry(radio * 0.028, radio * 0.028, alto, 16), new T.MeshBasicMaterial({ color: p.color }));
        vara.position.copy(sobre(p.lat, p.lon, alto / 2));
        alrededor.add(vara);
        numeros.push(rotulo(p.codigo, sobre(p.lat, p.lon, radio * 0.23)));
      }
      const borde = [punto.lat - (Math.SQRT1_2 * radio) / ESCALA, punto.lon + (Math.SQRT1_2 * radio) / kx] as const;
      if (de[indice(...borde)]) numeros.push(rotulo(`${km} km`, sobre(...borde, radio * 0.02)));
      mando.minDistance = radio * 1.5;
      const centro = sobre(punto.lat, punto.lon);
      // En una pantalla angosta se aleja para que quepa todo el círculo.
      volar(centro.clone().add(new T.Vector3(-0.9, 3.1, 2.9).multiplyScalar(radio * Math.max(1, 1.1 / camara.aspect))), centro);
    },
    ver({ agua, aire, carga }) {
      grupos.MDC.visible = agua && !carga;
      grupos.AIRE.visible = aire && !carga;
      grupos.CARGA.visible = carga;
      pedir();
    },
    girar(si) {
      mando.autoRotate = si && !quieto;
      pedir();
    },
    enfocar(municipio) {
      const m = centros.find((x) => x.nombre === municipio);
      mando.minDistance = CERCA;
      if (!m) return volar(INICIO.camara, INICIO.centro);
      const lejos = Math.max(48, Math.sqrt(m.celdas) * 0.62);
      volar(new T.Vector3(m.lugar.x - lejos * 0.25, m.lugar.y + lejos * 0.75, m.lugar.z + lejos * 0.8), new T.Vector3(m.lugar.x, m.lugar.y - 1.6, m.lugar.z));
    },
    acercar(factor) {
      const d = camara.position.clone().sub(mando.target);
      volar(mando.target.clone().add(d.setLength(Math.min(230, Math.max(mando.minDistance, d.length() * factor)))), mando.target.clone());
    },
    cerrar() {
      cancelAnimationFrame(cuadro);
      medida.disconnect();
      mando.dispose();
      mundo.traverse((o) => {
        const x = o as InstanceType<typeof T.Mesh>;
        x.geometry?.dispose();
        for (const m of [x.material].flat()) m?.dispose();
      });
      dibujo.dispose();
      dibujo.domElement.remove();
      [...centros, ...columnasCarga, ...numeros].forEach(({ el }) => el.remove());
    },
  };
}
