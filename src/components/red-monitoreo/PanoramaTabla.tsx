"use client";

import { MapPin } from "lucide-react";
import type { Rango } from "@/lib/red-monitoreo";
import { kilos, textoMeses } from "@/lib/red-monitoreo-cargas-texto";
import { textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { intervalo } from "@/lib/red-monitoreo-formato";
import type { FilaMunicipio } from "@/lib/red-monitoreo-panorama";
import { TablaColores } from "@/components/red-monitoreo/TablaColores";
import { claseAgua, claseCarga, conservacion, SIN_DATO, VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { TarjetaTablero } from "@/components/tablero";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { interpretarEstado } from "@/lib/red-monitoreo-interpretacion";

type Datos = { total: FilaMunicipio; municipios: FilaMunicipio[]; periodo: Rango | null; textoPeriodo: string; rangoAgua: Rango | null; rangoLluvia: Rango | null; lluviaPedida: boolean; rangoIncendios: Rango | null };

const VACIO = SIN_DATO;

function Celda({ fondo, texto = "#1c1917", principal, detalle }: { fondo: string; texto?: string; principal: string; detalle?: string }) {
  return (
    <td className="rounded px-2 py-1.5 text-center tabular-nums [print-color-adjust:exact]" style={{ backgroundColor: fondo, color: texto }}>
      <span className="block text-sm font-semibold leading-tight">{principal}</span>
      {detalle && <span className="block text-[11px] leading-tight">{detalle}</span>}
    </td>
  );
}

function Fila({ f, p, elegido, alElegir }: { f: FilaMunicipio; p: Datos; elegido: boolean; alElegir: (m: string | null) => void }) {
  const color = (v: "lluvia" | "incendios" | "territorio") => VISTAS_RELIEVE[v].de!(f, p)?.fondo ?? VACIO;
  const cambio = f.lluvia && Math.round((f.lluvia.mm / f.lluvia.normal - 1) * 100);
  return (
    <tr aria-current={elegido ? "true" : undefined} className={elegido ? "[&>*]:border-y-2 [&>*]:border-cdmb-700" : ""}>
      <th scope="row" className={`whitespace-nowrap rounded px-2 py-1 text-left text-sm ${elegido ? "bg-cdmb-200" : ""}`}>
        <button type="button" onClick={() => alElegir(f.municipio || null)} className={`text-left hover:underline ${elegido ? "font-semibold text-cdmb-950 underline underline-offset-4" : f.municipio ? "font-medium text-stone-900" : "font-semibold text-stone-900"}`}>
          {f.municipio || "Jurisdicción"}
        </button>
      </th>
      {f.aire ? <Celda fondo={f.aire.categoria.fondo} texto={f.aire.categoria.texto} principal={String(f.aire.ica)} detalle={f.aire.categoria.nombre} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin estación" />}
      {f.agua ? <Celda fondo={f.agua.categoria.fondo} texto={f.agua.categoria.texto} principal={textoIca7(f.agua.mediana)} detalle={f.agua.categoria.nombre} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin muestras" />}
      {f.agua?.evaluados ? <Celda fondo={claseAgua(f.agua.cumplen / f.agua.evaluados).fondo} principal={`${Math.floor((f.agua.cumplen / f.agua.evaluados) * 100)} %`} detalle={`${f.agua.cumplen} de ${f.agua.evaluados} resultados`} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin objetivos" />}
      {f.carga ? <Celda fondo={f.carga.evaluados ? claseCarga(f.carga.pasan / f.carga.evaluados).fondo : VACIO} principal={`${f.carga.mayor.menorQue ? "< " : ""}${kilos(f.carga.mayor.kg)}`} detalle={f.carga.evaluados ? `${f.carga.pasan} de ${f.carga.evaluados} con exceso` : "Sin objetivos"} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin caudal" />}
      {f.lluvia ? <Celda fondo={color("lluvia")} principal={`${Math.round(f.lluvia.mm)} mm`} detalle={`${cambio! > 0 ? "+" : cambio! < 0 ? "−" : ""}${Math.abs(cambio!)} %`} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" />}
      {f.incendios === null ? <Celda fondo={VACIO} texto="#57534e" principal="–" /> : <Celda fondo={color("incendios")} principal={f.incendios.toLocaleString("es-CO")} />}
      <Celda fondo={color("territorio")} principal={`${Math.round(conservacion(f) * 100)} %`} detalle={conservacion(f) === 0 ? undefined : `${f.conservacion.toLocaleString("es-CO")} ha`} />
    </tr>
  );
}

/** Los 13 municipios con todas sus cifras. Marca la fila del elegido y la columna de la vista del mapa; al tocar un nombre, queda elegido. */
export function PanoramaTabla({ p, vista, elegido, alElegir }: { p: Datos; vista: ClaveVista; elegido: string | null; alElegir: (m: string | null) => void }) {
  const columna = (v: ClaveVista) => `min-w-20 rounded px-1 py-1 font-medium ${v === vista ? "bg-cdmb-200 text-cdmb-950" : ""}`;
  return (
    <TarjetaTablero icon={MapPin} titulo="Estado ambiental de la jurisdicción y sus municipios" descripcion={`${p.textoPeriodo[0].toUpperCase()}${p.textoPeriodo.slice(1)}. Cada columna usa su propia escala de color, explicada debajo. Las del ICA y el ICA7 están encima del mapa`} className="print:break-inside-auto!">
      <Interpretacion lectura={interpretarEstado(p.municipios)} className="mb-4 rounded-md" />
      <div className="overflow-x-auto">
        <table data-ancha className="w-full border-separate border-spacing-1 text-xs">
          <thead className="align-bottom text-stone-600">
            <tr>
              <th scope="col" className="pr-3 text-left font-medium">Municipio</th>
              <th scope="col" className={columna("relieve")}>ICA del aire<span className="block font-normal">{p.periodo ? "PM2.5, día típico" : "PM2.5, último día"}</span></th>
              <th scope="col" className={columna("agua")}>ICA7 del agua<span className="block font-normal">valor central de los puntos</span></th>
              <th scope="col" className={columna("agua")}>Objetivos de calidad<span className="block font-normal">resultados que cumplen</span></th>
              <th scope="col" className={columna("carga")}>Carga contaminante<span className="block font-normal">la mayor, kg/día de DBO5</span></th>
              <th scope="col" className={columna("lluvia")}>Lluvia<span className="block font-normal">{p.rangoLluvia ? `${textoMeses(p.rangoLluvia)}, frente a lo normal` : p.lluviaPedida ? "sin respuesta de la NASA" : "sin mes completo"}</span></th>
              <th scope="col" className={columna("incendios")}>Puntos de calor<span className="block font-normal">posibles incendios</span></th>
              <th scope="col" className={columna("territorio")}>Páramo o área protegida<span className="block font-normal">parte del territorio</span></th>
            </tr>
          </thead>
          <tbody>{[p.total, ...p.municipios].map((f) => <Fila key={f.municipio} f={f} p={p} elegido={f.municipio === (elegido ?? "")} alElegir={alElegir} />)}</tbody>
        </table>
      </div>
      <TablaColores titulo="Tabla de colores de cada columna" escalas={["aire", "ica7", "agua", "carga", "lluvia", "incendios", "territorio"]} impresas={["aire", "ica7"]} className="mt-4 rounded-md border border-stone-200 px-4 py-3" />
      {p.rangoAgua && <p className="mt-3 text-xs text-stone-600">Agua: muestras de {intervalo(p.rangoAgua.desde, p.rangoAgua.hasta)}.{p.rangoIncendios && ` Puntos de calor: ${intervalo(p.rangoIncendios.desde, p.rangoIncendios.hasta)}.`} El ICA7 toma el valor central de las muestras de cada punto y luego el de todos los puntos, con el mismo peso. «Objetivos de calidad» cuenta resultados de laboratorio y de campo, no ríos. En «Carga contaminante», la cifra principal corresponde al punto con mayor carga de DBO5, el día de su muestra, y debajo se indica el número de puntos que superan su carga máxima. Lluvia estimada por satélite (NASA IMERG) y ajustada con las normales del IDEAM.</p>}
    </TarjetaTablero>
  );
}
