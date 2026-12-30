"use client";

import type { FeatureCollection } from "geojson";
import { Trash2, Undo2 } from "lucide-react";
import { aGms } from "@/lib/coordenadas-geograficas";
import { CAPAS_CONTEXTO, type CapaContextoId } from "@/lib/capas-contexto";
import { distanciaM, formatoArea, formatoDistancia } from "@/lib/negocios-verdes-medir";
import { REDES, type Red } from "@/lib/red-monitoreo";
import { areaZona, perimetroZona, type PuntoVisor, type Zona } from "@/lib/red-monitoreo-visor";
import { UbicarPuntos } from "@/components/visor/UbicarPuntos";

type Par = [number, number];
export type ModoMedir = "zona" | "poligono" | "distancia" | "cerca";
export type CapaPoligonos = "municipios" | Exclude<CapaContextoId, "hidro" | "porh">;

const MODOS: [ModoMedir, string][] = [
  ["zona", "Dibujar zona"],
  ["poligono", "Elegir polígono"],
  ["distancia", "Distancia"],
  ["cerca", "Cerca de un punto"],
];
const AYUDA: Record<ModoMedir, string> = {
  zona: "Marque tres puntos o más sobre el mapa.",
  poligono: "Elija la capa y toque un polígono en el mapa, o búsquelo en la lista.",
  distancia: "Marque el recorrido sobre el mapa.",
  cerca: "Toque el mapa para ubicar el centro.",
};
const RADIOS = [1000, 2000, 5000, 10000];
const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900";
const BOTON = "inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40";
const opcion = (activa: boolean) => `rounded-md border px-2 py-1.5 text-xs font-medium ${activa ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`;

export function PanelMedirRed({
  modo,
  onModo,
  puntos,
  onPuntos,
  centro,
  radio,
  onRadio,
  capa,
  onCapa,
  poligonos,
  poligono,
  onPoligono,
  zona,
  dentro,
  municipios,
  onUbicar,
  onLimpiar,
  onIrA,
  titulo,
}: {
  modo: ModoMedir;
  onModo: (m: ModoMedir) => void;
  puntos: Par[];
  onPuntos: (p: Par[]) => void;
  centro: Par | null;
  radio: number;
  onRadio: (r: number) => void;
  capa: CapaPoligonos;
  onCapa: (c: CapaPoligonos) => void;
  poligonos: { nombre: string }[];
  poligono: number | null;
  onPoligono: (i: number | null) => void;
  zona: Zona | null;
  dentro: PuntoVisor[];
  municipios: FeatureCollection;
  onUbicar: (puntos: Par[]) => void;
  onLimpiar: () => void;
  onIrA: (p: PuntoVisor) => void;
  titulo: (p: PuntoVisor) => string;
}) {
  const tramos = puntos.slice(1).map((p, i) => distanciaM(puntos[i], p));
  const conVertices = modo === "zona" || modo === "distancia";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Qué medir">
        {MODOS.map(([clave, texto]) => (
          <button key={clave} type="button" aria-pressed={modo === clave} onClick={() => onModo(clave)} className={opcion(modo === clave)}>
            {texto}
          </button>
        ))}
      </div>
      <p className="text-xs text-stone-600">{AYUDA[modo]}</p>

      {modo === "poligono" ? (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-stone-600">
            Capa
            <select value={capa} onChange={(e) => onCapa(e.target.value as CapaPoligonos)} className={CAMPO}>
              <option value="municipios">Municipios</option>
              {CAPAS_CONTEXTO.filter((c) => !c.lineas).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.etiqueta} ({c.fuente})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-stone-600">
            Polígono
            <select value={poligono ?? ""} onChange={(e) => onPoligono(e.target.value === "" ? null : Number(e.target.value))} className={CAMPO}>
              <option value="">{poligonos.length ? `Elija entre ${poligonos.length.toLocaleString("es-CO")}` : "Cargando la capa"}</option>
              {poligonos.map((p, i) => (
                <option key={i} value={i}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <UbicarPuntos key={modo} destino={modo === "cerca" ? "cerca" : "medir"} municipios={municipios} onAgregar={onUbicar} />
      )}

      {modo === "cerca" && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Radio">
          {RADIOS.map((r) => (
            <button key={r} type="button" aria-pressed={radio === r} onClick={() => onRadio(r)} className={opcion(radio === r)}>
              {r / 1000} km
            </button>
          ))}
        </div>
      )}

      {(puntos.length > 0 || centro || zona) && (
        <div className="flex gap-2">
          {conVertices && (
            <button type="button" onClick={() => onPuntos(puntos.slice(0, -1))} className={BOTON}>
              <Undo2 className="h-3.5 w-3.5" aria-hidden />
              Quitar punto
            </button>
          )}
          <button type="button" onClick={onLimpiar} className={BOTON}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Limpiar
          </button>
        </div>
      )}

      {modo === "distancia" && tramos.length > 0 && (
        <p className="text-sm font-semibold text-stone-900">Distancia total: {formatoDistancia(tramos.reduce((s, t) => s + t, 0))}</p>
      )}

      {zona && (
        <>
          {zona.nombre && <p className="text-sm font-semibold text-stone-900">{zona.nombre}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-stone-500">Área</dt>
            <dd className="text-right tabular-nums">{formatoArea(areaZona(zona))}</dd>
            <dt className="text-stone-500">Perímetro</dt>
            <dd className="text-right tabular-nums">{formatoDistancia(perimetroZona(zona))}</dd>
            {(Object.keys(REDES) as Red[]).map((r) => (
              <div key={r} className="contents">
                <dt className="text-stone-500">{REDES[r].nombre}</dt>
                <dd className="text-right tabular-nums">{dentro.filter((p) => p.red === r).length}</dd>
              </div>
            ))}
          </dl>
          <ul className="divide-y divide-stone-100 text-xs">
            {dentro.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onIrA(p)} className="flex w-full justify-between gap-2 py-1 text-left hover:underline">
                  <span className="truncate">{titulo(p)}</span>
                  <span className="flex-none tabular-nums">
                    {p.texto}
                    {centro && <span className="text-stone-500"> a {formatoDistancia(distanciaM(centro, [p.lat, p.lon]))}</span>}
                  </span>
                </button>
              </li>
            ))}
            {dentro.length === 0 && <li className="py-1 text-stone-600">Ningún punto de la red queda dentro.</li>}
          </ul>
        </>
      )}

      {conVertices && puntos.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-stone-900">Coordenadas geográficas</p>
          <ol className="mt-1 space-y-0.5 text-[11px] tabular-nums text-stone-600">
            {puntos.map((p, i) => (
              <li key={i}>
                {i + 1}. {aGms(p[0], true)}, {aGms(p[1], false)}
                {modo === "distancia" && i > 0 && <span className="text-stone-900"> ({formatoDistancia(tramos[i - 1])})</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
