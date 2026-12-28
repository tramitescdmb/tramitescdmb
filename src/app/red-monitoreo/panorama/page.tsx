import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPin, Target } from "lucide-react";
import { accesoRedMonitoreo } from "@/lib/red-monitoreo-datos";
import { ejemploIca7, MALLA, panorama, type FilaMunicipio, type Prioridad } from "@/lib/red-monitoreo-panorama";
import { cifrasPanel, subtitulo, totalJurisdiccion } from "@/lib/red-monitoreo-panorama-cifras";
import { claseAgua, conservacion, VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";
import { numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { intervalo } from "@/lib/red-monitoreo-formato";
import { nombreMes } from "@/lib/red-monitoreo-satelite-calculos";
import { sustentoPanorama } from "@/lib/red-monitoreo-sustento";
import { TarjetaTablero } from "@/components/tablero";
import { HOJA, TituloVista } from "@/components/red-monitoreo/Marco";
import { PanoramaVista } from "@/components/red-monitoreo/PanoramaVista";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { Sustento } from "@/components/red-monitoreo/Sustento";

export const metadata: Metadata = { title: "Panorama ambiental de la jurisdicción — Red de monitoreo — CDMB" };

const PRIORIDADES = 8;
const VACIO = "#f1efe8";

function Celda({ fondo, texto = "#1c1917", principal, detalle }: { fondo: string; texto?: string; principal: string; detalle?: string }) {
  return (
    <td className="rounded px-2 py-1.5 text-center tabular-nums [print-color-adjust:exact]" style={{ backgroundColor: fondo, color: texto }}>
      <span className="block text-sm font-semibold leading-tight">{principal}</span>
      {detalle && <span className="block text-[11px] leading-tight">{detalle}</span>}
    </td>
  );
}

function Fila({ f }: { f: FilaMunicipio }) {
  const color = (v: "lluvia" | "incendios" | "territorio") => VISTAS_RELIEVE[v].de!(f)?.fondo ?? VACIO;
  const cambio = f.lluvia && Math.round((f.lluvia.mm / f.lluvia.normal - 1) * 100);
  return (
    <tr>
      <th scope="row" className="whitespace-nowrap py-1 pr-3 text-left text-sm font-medium">
        <Link prefetch={false} href={f.municipio ? `/red-monitoreo/municipio?nombre=${encodeURIComponent(f.municipio)}` : "/red-monitoreo/municipio"} className={`text-stone-900 hover:underline ${f.municipio ? "" : "font-semibold"}`}>
          {f.municipio || "Jurisdicción"}
        </Link>
      </th>
      {f.aire ? <Celda fondo={f.aire.categoria.fondo} texto={f.aire.categoria.texto} principal={String(f.aire.ica)} detalle={f.aire.categoria.nombre} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin estación" />}
      {f.agua ? <Celda fondo={f.agua.categoria.fondo} texto={f.agua.categoria.texto} principal={textoIca7(f.agua.mediana)} detalle={f.agua.categoria.nombre} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin muestras" />}
      {f.agua?.evaluados ? <Celda fondo={claseAgua(f.agua.cumplen / f.agua.evaluados).fondo} principal={`${Math.floor((f.agua.cumplen / f.agua.evaluados) * 100)} %`} detalle={`${f.agua.cumplen} de ${f.agua.evaluados}`} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" detalle="Sin objetivos" />}
      {f.lluvia ? <Celda fondo={color("lluvia")} principal={`${Math.round(f.lluvia.mm)} mm`} detalle={`${cambio! > 0 ? "+" : cambio! < 0 ? "−" : ""}${Math.abs(cambio!)} %`} /> : <Celda fondo={VACIO} texto="#57534e" principal="–" />}
      <Celda fondo={color("incendios")} principal={String(f.incendios)} />
      <Celda fondo={color("territorio")} principal={`${Math.round(conservacion(f) * 100)} %`} detalle={conservacion(f) === 0 ? undefined : f.paramo > f.protegida ? "en páramo" : "en área protegida"} />
    </tr>
  );
}

function Foco({ p, i }: { p: Prioridad; i: number }) {
  const parte = Math.floor((p.cumplen / p.evaluados) * 100);
  return (
    <li className="flex gap-3 rounded-md border border-stone-200 bg-white p-3">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-semibold text-stone-900" style={{ backgroundColor: claseAgua(p.cumplen / p.evaluados).fondo }}>
        {i + 1}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold leading-snug text-stone-900">{p.nombre.includes(p.codigo) ? p.nombre : `${p.codigo} · ${p.nombre}`}</p>
        <p className="text-xs text-stone-600">
          {[p.corriente, p.municipio, `tramo ${p.tramo}, ${p.uso.toLowerCase()}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-1.5 flex items-center gap-2" title={`${p.cumplen} de ${p.evaluados} resultados cumplen`}>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
            <span className="block h-full rounded-full" style={{ width: `${parte}%`, backgroundColor: claseAgua(p.cumplen / p.evaluados).fondo }} />
          </span>
          <span className="flex-none text-xs font-semibold tabular-nums text-stone-900">{parte} % cumple</span>
        </div>
        {p.peor && (
          <p className="mt-1.5 text-xs text-stone-700">
            {p.peor.parametro}: <strong className="font-semibold text-stone-900">{numero(p.peor.valor)}</strong> frente a {p.peor.objetivo} {p.peor.unidad}
          </p>
        )}
        {p.rio && (
          <Link prefetch={false} href={`/red-monitoreo/rios?rio=${p.rio}`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
            Ver la corriente
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}

export default async function PanoramaPage() {
  const { puede, conSesion } = await accesoRedMonitoreo();
  if (!puede) return null;
  const p = await panorama();
  const total = totalJurisdiccion(p);
  const ejemplo = await ejemploIca7(p.puntos, null);
  const filas = [total, ...p.municipios];
  return (
    <div className={HOJA}>
      <TituloVista titulo="Panorama ambiental de la jurisdicción" muestra="Aire, agua, lluvia, incendios y páramos de toda la jurisdicción en una sola vista, con filtro por municipio y los últimos datos cargados." />
      <PanoramaVista
        malla={MALLA}
        nombres={p.municipios.map((f) => f.municipio)}
        puntos={p.puntos}
        municipios={p.municipios}
        cifras={Object.fromEntries(filas.map((f) => [f.municipio, cifrasPanel(p, f)]))}
        subtitulos={Object.fromEntries(filas.map((f) => [f.municipio, subtitulo(f)]))}
      />

      <TarjetaTablero icon={MapPin} titulo="Estado ambiental de la jurisdicción y sus municipios" descripcion="Cada columna usa su propia escala de color" className="print:break-inside-auto!">
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-xs">
            <thead className="align-bottom text-stone-600">
              <tr>
                <th scope="col" className="pr-3 text-left font-medium">Municipio</th>
                <th scope="col" className="min-w-24 font-medium">ICA del aire<span className="block font-normal">PM2.5, último día</span></th>
                <th scope="col" className="min-w-24 font-medium">ICA7 del agua<span className="block font-normal">valor central</span></th>
                <th scope="col" className="min-w-24 font-medium">Objetivos de calidad<span className="block font-normal">resultados que cumplen</span></th>
                <th scope="col" className="min-w-24 font-medium">Lluvia<span className="block font-normal">{p.mesLluvia ? `${nombreMes(p.mesLluvia)}, frente a lo normal` : "sin respuesta de la NASA"}</span></th>
                <th scope="col" className="min-w-20 font-medium">Incendios<span className="block font-normal">puntos en un año</span></th>
                <th scope="col" className="min-w-24 font-medium">Páramo o área protegida<span className="block font-normal">la mayor de las dos</span></th>
              </tr>
            </thead>
            <tbody>{filas.map((f) => <Fila key={f.municipio} f={f} />)}</tbody>
          </table>
        </div>
        {p.rangoAgua && <p className="mt-3 text-xs text-stone-600">Agua: muestras de {intervalo(p.rangoAgua.desde, p.rangoAgua.hasta)}. Incendios: {intervalo(p.rangoIncendios.desde, p.rangoIncendios.hasta)}. Lluvia estimada por satélite (NASA IMERG) y ajustada con las normales del IDEAM.</p>}
      </TarjetaTablero>

      {p.prioridades.length > 0 && p.rangoAgua && (
        <TarjetaTablero
          icon={Target}
          titulo="Puntos de la jurisdicción con menor cumplimiento de los objetivos de calidad"
          descripcion={intervalo(p.rangoAgua.desde, p.rangoAgua.hasta)}
          detalle={
            <Presentacion
              item={{
                algoritmo: "Ordenamiento por porcentaje de cumplimiento del objetivo de calidad del tramo",
                mide: "Resultados de laboratorio y de campo que cumplen el objetivo de su tramo, sobre los evaluados. Debajo, el parámetro más alejado de su objetivo.",
                objetivo: "Señalar en qué tramos conviene concentrar primero las visitas de control y seguimiento.",
              }}
            />
          }
        >
          <ol className="grid gap-3 md:grid-cols-2">{p.prioridades.slice(0, PRIORIDADES).map((x, i) => <Foco key={x.id} p={x} i={i} />)}</ol>
        </TarjetaTablero>
      )}
      <Plegado opcional titulo="Sustento técnico: fórmulas, tablas y campos de cada cifra">
        <Sustento interno={conSesion} calculos={sustentoPanorama(p, total, ejemplo)} />
      </Plegado>
    </div>
  );
}
