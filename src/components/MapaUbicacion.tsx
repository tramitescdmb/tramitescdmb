"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { DeterminantesPunto } from "@/components/DeterminantesPunto";
import { CENTROIDE_MUNICIPIO, CENTRO_CDMB_POR_DEFECTO, type MunicipioCdmb } from "@/lib/municipios";
import {
  desdeLatLon,
  desdePlanas,
  desdeCartesianas,
  esLatLonValido,
  esPlanaColombiaAprox,
  esCartesianaValida,
  type CoordenadasCompletas,
} from "@/lib/coordenadas";
import { aGms, avisoFueraDeSantander, decimalAGms, gmsADecimal, type Hemisferio } from "@/lib/coordenadas-geograficas";

type Punto = { lat: number; lon: number };

export type MapaUbicacionHandle = {
  buscarDireccion: (direccion: string) => void;
};

export const MapaUbicacion = forwardRef<MapaUbicacionHandle, { municipio: string; prefijo?: string; inicial?: Punto | null; determinantes?: boolean }>(
  function MapaUbicacion({ municipio, prefijo = "ubicacion", inicial = null, determinantes = false }, ref) {
    const contenedorRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<import("leaflet").Map | null>(null);
    const markerRef = useRef<import("leaflet").Marker | null>(null);
    const leafletRef = useRef<typeof import("leaflet") | null>(null);

    const [punto, setPunto] = useState<Punto | null>(null);
    const [buscando, setBuscando] = useState(false);
    const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);

    const [modo, setModo] = useState<"geograficas" | "planas" | "cartesianas">("geograficas");
    const [formatoGeo, setFormatoGeo] = useState<"gms" | "decimales">("gms");
    const [latG, setLatG] = useState("");
    const [latM, setLatM] = useState("");
    const [latS, setLatS] = useState("");
    const [latH, setLatH] = useState<Hemisferio>("N");
    const [lonG, setLonG] = useState("");
    const [lonM, setLonM] = useState("");
    const [lonS, setLonS] = useState("");
    const [lonH, setLonH] = useState<Hemisferio>("O");
    const [latTexto, setLatTexto] = useState("");
    const [lonTexto, setLonTexto] = useState("");
    const [planaXTexto, setPlanaXTexto] = useState("");
    const [planaYTexto, setPlanaYTexto] = useState("");
    const [cartXTexto, setCartXTexto] = useState("");
    const [cartYTexto, setCartYTexto] = useState("");
    const [cartZTexto, setCartZTexto] = useState("");
    const [errorCoords, setErrorCoords] = useState<string | null>(null);

    const centroide = CENTROIDE_MUNICIPIO[municipio as MunicipioCdmb] ?? CENTRO_CDMB_POR_DEFECTO;

    useEffect(() => {
      let cancelado = false;
      import("leaflet").then((L) => {
        if (cancelado || !contenedorRef.current || mapRef.current) return;
        leafletRef.current = L;
        const map = L.map(contenedorRef.current).setView(centroide, 13);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(map);
        map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
          colocarPunto(e.latlng.lat, e.latlng.lng);
        });
        mapRef.current = map;
        if (inicial && esLatLonValido(inicial.lat, inicial.lon)) colocarPunto(inicial.lat, inicial.lon);
      });
      return () => {
        cancelado = true;
        mapRef.current?.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      if (!punto && mapRef.current) {
        mapRef.current.setView(centroide, 13);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [municipio]);

    function sincronizarCampos(c: CoordenadasCompletas) {
      setLatTexto(c.lat.toFixed(6));
      setLonTexto(c.lon.toFixed(6));
      const la = decimalAGms(c.lat, true);
      const lo = decimalAGms(c.lon, false);
      setLatG(String(la.grados));
      setLatM(String(la.minutos));
      setLatS(la.segundos.toFixed(2));
      setLatH(la.hemisferio);
      setLonG(String(lo.grados));
      setLonM(String(lo.minutos));
      setLonS(lo.segundos.toFixed(2));
      setLonH(lo.hemisferio);
      setPlanaXTexto(c.planaX.toFixed(2));
      setPlanaYTexto(c.planaY.toFixed(2));
      setCartXTexto(c.cartesianaX.toFixed(2));
      setCartYTexto(c.cartesianaY.toFixed(2));
      setCartZTexto(c.cartesianaZ.toFixed(2));
    }

    function colocarPunto(lat: number, lon: number) {
      setPunto({ lat, lon });
      sincronizarCampos(desdeLatLon(lat, lon));
      setErrorCoords(null);
      setErrorBusqueda(null);

      const L = leafletRef.current;
      const map = mapRef.current;
      if (!L || !map) return;

      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lon]);
      } else {
        const icono = L.divIcon({
          html: '<div style="font-size:28px;line-height:1;transform:translateY(-4px)">📍</div>',
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 24],
        });
        markerRef.current = L.marker([lat, lon], { icon: icono }).addTo(map);
      }
      map.setView([lat, lon], Math.max(map.getZoom(), 15));
    }

    function quitarPunto() {
      setPunto(null);
      setLatTexto("");
      setLonTexto("");
      setLatG("");
      setLatM("");
      setLatS("");
      setLonG("");
      setLonM("");
      setLonS("");
      setPlanaXTexto("");
      setPlanaYTexto("");
      setCartXTexto("");
      setCartYTexto("");
      setCartZTexto("");
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
    }

    async function buscarDireccion(direccion: string) {
      if (!direccion.trim()) {
        setErrorBusqueda("Debe indicarse una dirección para realizar la búsqueda.");
        return;
      }
      setBuscando(true);
      setErrorBusqueda(null);
      try {
        const consulta = `${direccion.trim()}, ${municipio}, Santander, Colombia`;
        const res = await fetch(`/api/geocodificar?q=${encodeURIComponent(consulta)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "No se encontró esa dirección.");
        colocarPunto(data.lat, data.lon);
      } catch (err) {
        setErrorBusqueda(err instanceof Error ? err.message : "No se pudo completar la búsqueda. Puede ubicarse el punto directamente en el mapa.");
      } finally {
        setBuscando(false);
      }
    }

    useImperativeHandle(ref, () => ({ buscarDireccion }));

    function usarGeograficas() {
      let lat: number | null;
      let lon: number | null;
      if (formatoGeo === "gms") {
        lat = gmsADecimal(latG, latM, latS, latH);
        lon = gmsADecimal(lonG, lonM, lonS, lonH);
      } else {
        lat = parseFloat(latTexto.replace(",", "."));
        lon = parseFloat(lonTexto.replace(",", "."));
      }
      if (lat == null || lon == null || !esLatLonValido(lat, lon)) {
        setErrorCoords(
          formatoGeo === "gms"
            ? "Deben indicarse grados, minutos (0 a 59) y segundos (0 a 59,99) válidos para la latitud y la longitud (ej. 7° 7' 9,66\" N y 73° 7' 21,87\" O)."
            : "Debe indicarse una latitud y longitud válidas en grados decimales (ej. 7.119300 y -73.122700).",
        );
        return;
      }
      setErrorCoords(null);
      colocarPunto(lat, lon);
    }

    function usarPlanas() {
      const x = parseFloat(planaXTexto.replace(",", "."));
      const y = parseFloat(planaYTexto.replace(",", "."));
      if (!esPlanaColombiaAprox(x, y)) {
        setErrorCoords("Estas coordenadas planas no parecen estar dentro de Colombia. Verifique que los valores de X e Y no estén invertidos.");
        return;
      }
      setErrorCoords(null);
      const c = desdePlanas(x, y);
      colocarPunto(c.lat, c.lon);
    }

    function usarCartesianas() {
      const x = parseFloat(cartXTexto.replace(",", "."));
      const y = parseFloat(cartYTexto.replace(",", "."));
      const z = parseFloat(cartZTexto.replace(",", "."));
      if (!esCartesianaValida(x, y, z)) {
        setErrorCoords("Deben indicarse las tres coordenadas cartesianas (X, Y, Z) en metros.");
        return;
      }
      setErrorCoords(null);
      const c = desdeCartesianas(x, y, z);
      colocarPunto(c.lat, c.lon);
    }

    const planas = punto ? desdeLatLon(punto.lat, punto.lon) : null;
    const avisoRango = punto ? avisoFueraDeSantander(punto.lat, punto.lon) : null;

    const tabClase = (activa: boolean) =>
      `rounded-md px-2.5 py-1 text-xs font-medium ${activa ? "bg-cdmb-200 text-cdmb-950" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50 hover:text-stone-900"}`;

    return (
      <div className="space-y-3">
        {buscando && (
          <p className="flex items-center gap-2 text-xs text-cdmb-700">
            <span className="h-3 w-3 flex-none animate-spin rounded-full border-2 border-cdmb-600 border-t-transparent" />
            Buscando la dirección…
          </p>
        )}
        {errorBusqueda && <p className="text-xs text-red-600">{errorBusqueda}</p>}

        <p className="text-xs text-stone-500">
          El botón &quot;Buscar en el mapa&quot; junto a la dirección anterior ubica el punto aquí.
        </p>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={tabClase(modo === "geograficas")} onClick={() => setModo("geograficas")}>
            Coordenadas geográficas
          </button>
          <button type="button" className={tabClase(modo === "planas")} onClick={() => setModo("planas")}>
            Coordenadas planas
          </button>
          <button type="button" className={tabClase(modo === "cartesianas")} onClick={() => setModo("cartesianas")}>
            Cartesianas (ECEF)
          </button>
        </div>

        {modo === "geograficas" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
              <label className="inline-flex items-center gap-1">
                <input type="radio" checked={formatoGeo === "gms"} onChange={() => setFormatoGeo("gms")} />
                Grados, minutos y segundos
              </label>
              <label className="inline-flex items-center gap-1">
                <input type="radio" checked={formatoGeo === "decimales"} onChange={() => setFormatoGeo("decimales")} />
                Grados decimales
              </label>
            </div>
            {formatoGeo === "gms" ? (
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                <FilaGms
                  titulo="Latitud"
                  g={latG}
                  m={latM}
                  s={latS}
                  h={latH}
                  opciones={["N", "S"]}
                  onG={setLatG}
                  onM={setLatM}
                  onS={setLatS}
                  onH={setLatH}
                  ejemplo={["7", "7", "9.66"]}
                />
                <FilaGms
                  titulo="Longitud"
                  g={lonG}
                  m={lonM}
                  s={lonS}
                  h={lonH}
                  opciones={["O", "E"]}
                  onG={setLonG}
                  onM={setLonM}
                  onS={setLonS}
                  onH={setLonH}
                  ejemplo={["73", "7", "21.87"]}
                />
                <BotonUsar onClick={usarGeograficas} />
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <TextoCoord label="Latitud" placeholder="ej. 7.119300" value={latTexto} onChange={setLatTexto} />
                <TextoCoord label="Longitud" placeholder="ej. -73.122700" value={lonTexto} onChange={setLonTexto} />
                <BotonUsar onClick={usarGeograficas} />
              </div>
            )}
            <span className="block text-xs text-stone-400">
              Datum MAGNA-SIRGAS / WGS84. En Santander la latitud es Norte y la longitud Oeste (negativa en decimales).
            </span>
          </div>
        )}
        {modo === "planas" && (
          <div className="flex flex-wrap items-end gap-2">
            <TextoCoord label="X (planas)" placeholder="ej. 4986456.54" value={planaXTexto} onChange={setPlanaXTexto} />
            <TextoCoord label="Y (planas)" placeholder="ej. 2344673.53" value={planaYTexto} onChange={setPlanaYTexto} />
            <BotonUsar onClick={usarPlanas} />
            <span className="text-xs text-stone-400">MAGNA-SIRGAS Origen-Nacional (EPSG:9377), en metros.</span>
          </div>
        )}
        {modo === "cartesianas" && (
          <div className="flex flex-wrap items-end gap-2">
            <TextoCoord label="X" placeholder="ej. 1837814.89" value={cartXTexto} onChange={setCartXTexto} />
            <TextoCoord label="Y" placeholder="ej. -6057588.37" value={cartYTexto} onChange={setCartYTexto} />
            <TextoCoord label="Z" placeholder="ej. 785346.56" value={cartZTexto} onChange={setCartZTexto} />
            <BotonUsar onClick={usarCartesianas} />
            <span className="text-xs text-stone-400">Geocéntricas (ECEF), en metros.</span>
          </div>
        )}
        {punto && (
          <button type="button" onClick={quitarPunto} className="text-xs text-stone-400 hover:text-red-600">
            Quitar punto
          </button>
        )}
        {errorCoords && <p className="text-xs text-red-600">{errorCoords}</p>}
        {avisoRango && <p className="rounded bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-800">{avisoRango}</p>}

        <div ref={contenedorRef} className="h-64 w-full overflow-hidden rounded-lg border border-stone-200" />

        {determinantes && punto && <DeterminantesPunto key={`${punto.lat},${punto.lon}`} lat={punto.lat} lon={punto.lon} />}

        {punto && planas && (
          <div className="space-y-0.5 rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-600">
            <p>
              <span className="font-medium">Coordenadas geográficas:</span> {aGms(planas.lat, true)}, {aGms(planas.lon, false)}{" "}
              <span className="text-stone-400">
                (decimales {planas.lat.toFixed(6)}, {planas.lon.toFixed(6)})
              </span>
            </p>
            <p>
              <span className="font-medium">Planas (MAGNA-SIRGAS Origen-Nacional):</span> X{" "}
              {planas.planaX.toLocaleString("es-CO")} m, Y {planas.planaY.toLocaleString("es-CO")} m
            </p>
            <p>
              <span className="font-medium">Cartesianas (ECEF):</span> X {planas.cartesianaX.toLocaleString("es-CO")} m,
              Y {planas.cartesianaY.toLocaleString("es-CO")} m, Z {planas.cartesianaZ.toLocaleString("es-CO")} m
            </p>
          </div>
        )}

        <input type="hidden" name={`${prefijo}Lat`} value={punto?.lat ?? ""} />
        <input type="hidden" name={`${prefijo}Lon`} value={punto?.lon ?? ""} />
      </div>
    );
  }
);

function TextoCoord({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-stone-600">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-36 rounded-md border border-stone-200 px-2 py-1.5 text-sm"
      />
    </div>
  );
}

function BotonUsar({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-md border border-stone-200 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50">
      Usar
    </button>
  );
}

function FilaGms({
  titulo,
  g,
  m,
  s,
  h,
  opciones,
  onG,
  onM,
  onS,
  onH,
  ejemplo,
}: {
  titulo: string;
  g: string;
  m: string;
  s: string;
  h: Hemisferio;
  opciones: [Hemisferio, Hemisferio];
  onG: (v: string) => void;
  onM: (v: string) => void;
  onS: (v: string) => void;
  onH: (v: Hemisferio) => void;
  ejemplo: [string, string, string];
}) {
  const cls = "rounded-md border border-stone-200 px-2 py-1.5 text-sm";
  return (
    <fieldset>
      <legend className="mb-1 block text-xs font-medium text-stone-600">{titulo}</legend>
      <div className="flex items-center gap-1 text-sm text-stone-500">
        <input aria-label={`${titulo}: grados`} value={g} onChange={(e) => onG(e.target.value)} placeholder={ejemplo[0]} inputMode="numeric" className={`w-12 ${cls}`} />
        °
        <input aria-label={`${titulo}: minutos`} value={m} onChange={(e) => onM(e.target.value)} placeholder={ejemplo[1]} inputMode="numeric" className={`w-12 ${cls}`} />
        &apos;
        <input aria-label={`${titulo}: segundos`} value={s} onChange={(e) => onS(e.target.value)} placeholder={ejemplo[2]} inputMode="decimal" className={`w-16 ${cls}`} />
        &quot;
        <select aria-label={`${titulo}: hemisferio`} value={h} onChange={(e) => onH(e.target.value as Hemisferio)} className={cls}>
          {opciones.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
