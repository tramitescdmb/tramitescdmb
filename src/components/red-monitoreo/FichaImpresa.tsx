import type { Partes } from "@/lib/red-monitoreo-partes";
import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import type { Rango } from "@/lib/red-monitoreo";
import type { Bloque } from "@/lib/red-monitoreo-detalle";
import { EXTERNAS_VISTA, ORIGEN, partesDetalle } from "@/lib/red-monitoreo-origen";
import type { FilaMunicipio, Panorama } from "@/lib/red-monitoreo-panorama";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import type { Calculo } from "@/lib/red-monitoreo-sustento";
import { TarjetaTablero } from "@/components/tablero";
import { CargaLugar } from "@/components/red-monitoreo/CargaLugar";
import { TarjetaDetalle } from "@/components/red-monitoreo/DetalleMunicipio";
import { EncabezadoImpreso } from "@/components/red-monitoreo/EncabezadoInforme";
import { CumplimientoPuntos, InterpretacionLugar, UltimaMedicion } from "@/components/red-monitoreo/FichaPartes";
import { Icono } from "@/components/red-monitoreo/iconos";
import { MapaMunicipio } from "@/components/red-monitoreo/MapaMunicipio";
import { CuerpoOrigen } from "@/components/red-monitoreo/OrigenDatos";
import type { DatoPanel } from "@/components/red-monitoreo/PanoramaVista";
import { Sustento } from "@/components/red-monitoreo/Sustento";

/** En toda la jurisdicción hay más de cien puntos evaluados: el PDF trae los de menor cumplimiento. */
const MAX_PUNTOS = 20;

type Props = { p: Panorama; f: FilaMunicipio; periodo: Rango | null; cifras: DatoPanel[]; lecturas: Record<ClaveVista, Partes | null>; fechas: Record<ClaveVista, string>; detalle: Bloque[]; sismos: ReactNode; calculos: Calculo[]; interno: boolean };

/** La ficha del lugar elegido, para el PDF: el mapa fijo, las cifras y todos los resultados seguidos. En pantalla no sale. */
export function FichaImpresa({ p, f, periodo, cifras, lecturas, fechas, detalle, sismos, calculos, interno }: Props): ReactNode {
  const m = f.municipio || null;
  const lugar = m ?? "la jurisdicción";
  const de = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (m ? x.municipio === m : x.municipio));
  const puntos = de(p.puntos);
  const focos = de(p.focos);
  const evaluados = de(p.prioridades);
  const categorias = [...new Map(puntos.map((x) => [x.categoria.nombre, x.categoria])).values()];
  const carga = { lugar, puntos, lectura: lecturas.carga, interno, conMunicipio: !m };
  return (
    <div className="hidden space-y-5 print:block">
      <EncabezadoImpreso filas={[[m ? "Municipio" : "Territorio", m ?? "Jurisdicción de la CDMB, 13 municipios"], ["Periodo", fechas.relieve.replace("Datos usados: ", "")], ["Fuentes", `Red de monitoreo de la CDMB, NASA IMERG, NASA FIRMS, IDEAM${sismos ? ", USGS, Observatorio Sismológico" : ""}`]]} />
      <div className="grid grid-cols-2 gap-5">
        <TarjetaTablero icon={MapPin} titulo={m ? "Red de monitoreo en el municipio" : "Red de monitoreo en la jurisdicción"}>
          <MapaMunicipio municipio={m} puntos={puntos} focos={focos} />
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 border border-stone-900 bg-white" aria-hidden />Estación de aire</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-stone-900 bg-white" aria-hidden />Punto de agua</li>
            {focos.length > 0 && <li className="flex items-center gap-1.5"><svg viewBox="0 0 8 7" className="h-3 w-3" aria-hidden><path d="M4,0l4,7h-8z" fill="#c2410c" /></svg>Punto de calor</li>}
            {categorias.map((c) => (
              <li key={c.nombre} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />{c.nombre}</li>
            ))}
          </ul>
        </TarjetaTablero>
        <dl className="grid auto-rows-fr gap-2">
          {cifras.map((d) => (
            <div key={d.rotulo} className="flex overflow-hidden rounded-md border border-stone-200 bg-white">
              <span className="w-2 flex-none [print-color-adjust:exact]" style={{ backgroundColor: d.color?.fondo ?? "#d6d3c9" }} aria-hidden />
              <div className="grid flex-1 grid-cols-[11rem_minmax(0,1fr)] items-center gap-x-4 px-4 py-2">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-stone-600"><Icono de={d.icono} className="h-4 w-4 text-cdmb-600" />{d.rotulo}</dt>
                  <dd className="text-xl font-semibold leading-tight tabular-nums text-stone-900">{d.valor}</dd>
                </div>
                <dd className="text-xs leading-snug text-stone-600">{d.detalle}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
      <InterpretacionLugar lugar={lugar} lecturas={lecturas} fechas={fechas} />
      <CargaLugar parte="comparacion" {...carga} />
      {puntos.some((x) => x.carga) && <CargaLugar parte="calculo" {...carga} />}
      {evaluados.length > 0 && p.rangoAgua && <CumplimientoPuntos lugar={lugar} municipio={m} evaluados={evaluados} rango={p.rangoAgua} periodo={periodo} max={m ? Infinity : MAX_PUNTOS} />}
      {m && <UltimaMedicion lugar={lugar} puntos={puntos} />}
      {sismos}
      {detalle.map((b) => <TarjetaDetalle key={b.nombre} bloque={b.filas.length > MAX_PUNTOS ? { ...b, filas: b.filas.slice(0, MAX_PUNTOS), nota: [`Se presentan ${MAX_PUNTOS} de ${b.filas.length} filas, las primeras en el orden de la tabla.`, b.nota].filter(Boolean).join(" ") } : b} />)}
      {/* Sale en el PDF solo si «Sustento técnico» está abierto en la pantalla. */}
      <div className="hidden border-t border-stone-300 pt-4 group-has-[[data-sustento]_details[open]]/ficha:block">
        <h2 className="mb-3 text-lg font-semibold text-stone-900">Sustento técnico</h2>
        <Sustento interno={interno} calculos={calculos} />
        <div className="mt-6 border-t border-stone-200 pt-6">
          <CuerpoOrigen partes={partesDetalle(detalle)} externas={EXTERNAS_VISTA.relieve} sin={calculos.flatMap((x) => x.formulas.map((y) => y.latex))} />
          {Boolean(sismos) && <CuerpoOrigen partes={[["Sismos", ORIGEN.sismos()], ["Movimiento del suelo", ORIGEN.sismosMovimiento()]]} />}
        </div>
      </div>
    </div>
  );
}
