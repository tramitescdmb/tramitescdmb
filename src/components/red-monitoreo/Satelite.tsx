import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, LoaderCircle, Satellite, Search } from "lucide-react";
import { mesCorto, nombreMes, SECTORES, rosa, sumarMeses } from "@/lib/red-monitoreo-satelite-calculos";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { CampoFecha } from "@/components/red-monitoreo/SelectorFecha";
import { Rotulo } from "@/components/red-monitoreo/iconos";

/** Nombre de la pantalla, qué muestra y la descarga del mes consultado. */
export function CabeceraSatelite({ titulo, muestra, csv }: { titulo: string; muestra: string; csv?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-72">
        <TituloVista apilado titulo={titulo} muestra={muestra} />
      </div>
      <div className="flex flex-wrap gap-2 print:hidden">
        {csv && (
          <a href={csv} className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
            <Download className="h-4 w-4" aria-hidden />
            Descargar CSV
          </a>
        )}
        <BotonImprimir />
      </div>
    </div>
  );
}

/** Franja que dice de dónde salen los datos. Sin logos: el de la NASA está protegido por ley. */
export function FranjaFuente({ titulo, detalle }: { titulo: ReactNode; detalle: string }) {
  return (
    <div>
      <p className="inline-flex items-center gap-3 rounded-lg bg-sky-950 py-2 pl-2.5 pr-5 text-white [print-color-adjust:exact]">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-md bg-white/10">
          <Satellite className="h-6 w-6 text-sky-300" strokeWidth={1.5} aria-hidden />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-sm font-semibold">{titulo}</span>
          <span className="block text-xs text-sky-200">{detalle}</span>
        </span>
      </p>
    </div>
  );
}

export const Enlace = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-sky-400 underline-offset-2">
    {children}
  </a>
);

const BOTON = "inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50";

export type OpcionMunicipio = { nombre: string; sinDatos?: boolean };

/**
 * El periodo, arriba: un mes, con el anterior y el siguiente a un toque. Con `municipios` se puede escoger uno; los que no
 * tienen dato en el mes van en gris. Sin ellos, el municipio escogido se conserva para las demás pestañas.
 */
export function PeriodoMes({ ruta, mes, primero, ultimo, municipio, municipios }: { ruta: string; mes: string; primero: string; ultimo: string; municipio?: string; municipios?: OpcionMunicipio[] }) {
  const otros = municipio ? `&municipio=${encodeURIComponent(municipio)}` : "";
  const paso = (destino: string, texto: string, contenido: ReactNode) =>
    destino >= primero && destino <= ultimo ? (
      <Link prefetch={false} href={`${ruta}?mes=${destino}${otros}`} className={BOTON} aria-label={texto}>
        {contenido}
      </Link>
    ) : (
      <span className={`${BOTON} opacity-40`} aria-hidden>
        {contenido}
      </span>
    );
  return (
    <form key={`${mes}${otros}`} action={ruta} className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4 print:hidden">
      <CampoFecha name="mes" rotulo="Mes" inicial={mes} limites={{ desde: `${primero}-01`, hasta: `${ultimo}-28` }} soloMes />
      {municipios ? (
        <label className="text-xs font-medium text-stone-600">
          <Rotulo>Municipio</Rotulo>
          <select name="municipio" defaultValue={municipio ?? ""} className="mt-1 block w-full min-w-52 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900">
            <option value="">Toda la jurisdicción</option>
            {municipios.map((m) => (
              <option key={m.nombre} value={m.nombre} disabled={m.sinDatos && m.nombre !== municipio}>
                {m.nombre}
                {m.sinDatos ? " (sin registro en el mes)" : ""}
              </option>
            ))}
          </select>
        </label>
      ) : (
        municipio && <input type="hidden" name="municipio" value={municipio} />
      )}
      <button className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
        <Search className="h-4 w-4" aria-hidden />
        Consultar
      </button>
      {paso(sumarMeses(mes, -1), "Mes anterior", <><ChevronLeft className="h-4 w-4" aria-hidden />Anterior</>)}
      {paso(sumarMeses(mes, 1), "Mes siguiente", <>Siguiente<ChevronRight className="h-4 w-4" aria-hidden /></>)}
      <p className="ml-auto pb-2 text-xs text-stone-500">
        Datos desde {nombreMes(primero)} hasta {nombreMes(ultimo)}.
      </p>
    </form>
  );
}

export const SinFuente = ({ children }: { children: ReactNode }) => (
  <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
    {children}
  </p>
);

export const Consultando = ({ children }: { children: string }) => (
  <p className="flex items-center gap-2 rounded-md border border-stone-200 bg-white px-5 py-4 text-sm text-stone-600" role="status">
    <LoaderCircle className="h-4 w-4 animate-spin text-cdmb-600" aria-hidden />
    {children}
  </p>
);

export type Barra = { mes: string; valor: number; referencia?: number };

/** Cotas redondas (1, 2 o 5 por una potencia de diez) entre el mínimo y el máximo, para leer la altura de las barras. */
function cotas(minimo: number, maximo: number): number[] {
  const bruto = (maximo - minimo || 1) / 4;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 5, 10].map((k) => k * base).find((p) => p >= bruto) ?? 10 * base;
  const primera = Math.ceil(minimo / paso);
  return Array.from({ length: Math.floor(maximo / paso) - primera + 1 }, (_, i) => Number(((primera + i) * paso).toFixed(6)));
}

/** Una barra por mes; la raya negra es lo normal de ese mes. Con valores negativos, las barras bajan desde el cero. */
export function BarrasMensuales({ datos, unidad, color, colorBajo = color, decimales = 0 }: { datos: Barra[]; unidad: string; color: string; colorBajo?: string; decimales?: number }) {
  const valores = datos.flatMap((d) => [d.valor, d.referencia ?? 0]).filter(Number.isFinite);
  const [minimo, maximo] = [Math.min(0, ...valores), Math.max(0, ...valores)];
  const rango = maximo - minimo || 1;
  const ALTO = 170;
  const y = (v: number) => ((maximo - v) / rango) * ALTO;
  const texto = (v: number) => v.toLocaleString("es-CO", { maximumFractionDigits: decimales });
  const escala = cotas(minimo, maximo);
  return (
    <div className="flex gap-1.5 pt-2">
      <div className="w-8 flex-none text-right text-[10px] leading-4 tabular-nums text-stone-600">
        <div className="relative" style={{ height: ALTO }}>
          {escala.map((v) => (
            <span key={v} className="absolute right-0" style={{ top: y(v) - 8 }}>
              {texto(v)}
            </span>
          ))}
        </div>
        <p className="pt-1 whitespace-nowrap">{unidad}</p>
      </div>
      <div className="relative min-w-0 flex-1">
        {escala.map((v) => (
          <span key={v} className="absolute inset-x-0 border-t border-stone-100" style={{ top: y(v) }} aria-hidden />
        ))}
        <ul className="relative flex gap-0.5 sm:gap-1.5">
          {datos.map((d, i) => {
            const rotulo = (datos.length - 1 - i) % 3 === 0;
            return (
              <li key={d.mes} className="min-w-0 flex-1" title={`${nombreMes(d.mes)}: ${Number.isFinite(d.valor) ? `${texto(d.valor)} ${unidad}` : "sin dato"}${d.referencia !== undefined ? `; normal ${texto(d.referencia)} ${unidad}` : ""}`}>
                <div className="relative" style={{ height: ALTO }}>
                  <span className="absolute inset-x-0 border-t border-stone-300" style={{ top: y(0) }} aria-hidden />
                  {Number.isFinite(d.valor) && (
                    <span
                      className="absolute inset-x-0 mx-auto max-w-7 rounded-sm [print-color-adjust:exact]"
                      style={{ top: y(Math.max(d.valor, 0)), height: Math.max((Math.abs(d.valor) / rango) * ALTO, 1), backgroundColor: d.valor < 0 ? colorBajo : color }}
                    />
                  )}
                  {d.referencia !== undefined && <span className="absolute inset-x-0 mx-auto max-w-9 border-t-2 border-stone-900 [print-color-adjust:exact]" style={{ top: y(d.referencia) }} aria-hidden />}
                </div>
                <p className={`flex h-6 pt-1 text-[10px] leading-4 whitespace-nowrap text-stone-600 sm:text-[11px] ${i === datos.length - 1 ? "justify-end" : "justify-center"}`}>{rotulo && <span className={(datos.length - 1 - i) % 6 ? "hidden sm:inline" : ""}>{mesCorto(d.mes)}</span>}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Rosa de los vientos: cada gajo apunta a donde viene el viento y su largo es el porcentaje del tiempo. */
export function RosaViento({ sectores, titulo }: { sectores: number[]; titulo: string }) {
  const { porcentajes, dominante } = rosa(sectores);
  const R = 52;
  const mayor = Math.max(...porcentajes, 1);
  const punto = (grados: number, r: number) => {
    const a = ((grados - 90) * Math.PI) / 180;
    return `${(70 + r * Math.cos(a)).toFixed(1)} ${(70 + r * Math.sin(a)).toFixed(1)}`;
  };
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 flex-none" role="img" aria-label={`${titulo}: predomina el viento del ${SECTORES[dominante]}, ${Math.round(porcentajes[dominante])} % del tiempo`}>
      {[1, 0.5].map((f) => (
        <circle key={f} cx="70" cy="70" r={R * f} fill="none" className="stroke-stone-200" />
      ))}
      {porcentajes.map((p, i) => {
        const r = (p / mayor) * R;
        return <path key={i} d={`M70 70 L${punto(i * 45 - 19, r)} A${r} ${r} 0 0 1 ${punto(i * 45 + 19, r)} Z`} className={`${i === dominante ? "fill-cdmb-400" : "fill-cdmb-200"} [print-color-adjust:exact]`}>
          <title>{`Del ${SECTORES[i]}: ${p.toLocaleString("es-CO", { maximumFractionDigits: 0 })} %`}</title>
        </path>;
      })}
      {[["N", 0], ["E", 90], ["S", 180], ["O", 270]].map(([t, g]) => {
        const [x, yy] = punto(g as number, R + 9).split(" ");
        return (
          <text key={t} x={x} y={yy} dy="3.5" textAnchor="middle" fontSize="10" className="fill-stone-500">
            {t}
          </text>
        );
      })}
    </svg>
  );
}
