import type { ReactNode } from "react";
import Link from "next/link";
import { Droplets } from "lucide-react";
import { AccesoRestringido } from "@/components/AccesoRestringido";
import { NOMBRE_INSTRUMENTOS } from "@/lib/instrumentos";
import { numero, pesosCortos } from "@/lib/tasa-retributiva";

/** DBO5 y SST conservan su color en todas las pantallas del módulo. */
export const COLOR_DBO5 = "rgb(var(--marca-400))";
export const COLOR_SST = "#4f8fd9";

export function SinAccesoTasa() {
  return <AccesoRestringido titulo={NOMBRE_INSTRUMENTOS} quien="administrador o persona autorizada" volverHref="/" volverLabel="Volver al inicio" />;
}

export function SinDatosTasa({ cargar }: { cargar: boolean }) {
  return (
    <div className="rounded-md border border-stone-200 bg-white p-8 text-center">
      <Droplets className="mx-auto h-7 w-7 text-stone-300" aria-hidden />
      <p className="mt-2 text-sm font-medium text-stone-800">Todavía no se han cargado los informes de tasa retributiva.</p>
      {cargar && (
        <Link href="/tasa-retributiva/cargar" className="mt-4 inline-flex rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
          Cargar informes
        </Link>
      )}
    </div>
  );
}

export function LeyendaParametros() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {[
        { c: COLOR_DBO5, t: "DBO5 (materia orgánica)" },
        { c: COLOR_SST, t: "SST (sólidos suspendidos)" },
      ].map((x) => (
        <li key={x.t} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: x.c }} aria-hidden />
          {x.t}
        </li>
      ))}
    </ul>
  );
}

export type Barra = { clave: string; etiqueta: string; detalle?: string; valor: number; dbo5?: number; sst?: number; href?: string };

/** Barras horizontales con el valor escrito. Si se conoce, la barra se parte en DBO5 y SST. */
export function BarrasValor({ datos, total, vacio }: { datos: Barra[]; total: number; vacio: string }) {
  if (!datos.length) return <p className="py-8 text-center text-sm text-stone-400">{vacio}</p>;
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <ul className="space-y-2">
      {datos.map((d) => {
        const partido = (d.dbo5 ?? 0) + (d.sst ?? 0) > 0;
        const pct = total > 0 ? (d.valor / total) * 100 : 0;
        const fila = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate text-stone-800" title={d.etiqueta}>{d.etiqueta}</span>
              <span className="flex-none tabular-nums text-stone-900">
                <span className="font-semibold">{pesosCortos(d.valor)}</span>
                <span className="ml-1.5 inline-block w-12 text-right text-xs text-stone-500">{pct > 0 && pct < 0.1 ? "<0,1" : numero(pct, 1)} %</span>
              </span>
            </span>
            {d.detalle && <span className="block truncate text-xs text-stone-500">{d.detalle}</span>}
            <span className="mt-1 flex h-2.5 w-full gap-0.5" title={`${d.etiqueta}: ${pesosCortos(d.valor)}`}>
              {partido ? (
                <>
                  <span className="block rounded-sm" style={{ width: `${((d.dbo5 ?? 0) / max) * 100}%`, backgroundColor: COLOR_DBO5 }} />
                  <span className="block rounded-sm" style={{ width: `${((d.sst ?? 0) / max) * 100}%`, backgroundColor: COLOR_SST }} />
                </>
              ) : (
                <span className="block rounded-sm" style={{ width: `${Math.max((d.valor / max) * 100, 0.4)}%`, backgroundColor: "rgb(var(--marca-300))" }} />
              )}
            </span>
          </>
        );
        return (
          <li key={d.clave}>
            {d.href ? (
              <Link href={d.href} className="-mx-2 block rounded px-2 py-1 hover:bg-stone-50">
                {fila}
              </Link>
            ) : (
              <div className="py-1">{fila}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Los cuatro pasos de la cuenta, en una sola franja. */
export function FormulaVisual({ pasos }: { pasos: { titulo: string; valor: ReactNode; detalle: string }[] }) {
  const signos = ["×", "×", "="];
  return (
    <ol className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] sm:items-stretch">
      {pasos.flatMap((p, i) => [
        <li key={p.titulo} className={`rounded-md border px-3 py-2.5 ${i === pasos.length - 1 ? "border-cdmb-300 bg-cdmb-100" : "border-stone-200 bg-stone-50"}`}>
          <p className="text-xs font-medium text-stone-600">{p.titulo}</p>
          <p className="mt-0.5 text-lg font-semibold leading-tight tabular-nums text-stone-900">{p.valor}</p>
          <p className="mt-0.5 text-xs leading-snug text-stone-600">{p.detalle}</p>
        </li>,
        ...(i < pasos.length - 1
          ? [
              <li key={`s${i}`} aria-hidden className="flex items-center justify-center text-xl font-semibold text-stone-400">
                {signos[i]}
              </li>,
            ]
          : []),
      ])}
    </ol>
  );
}

export type Componente = { grupo: string; nombre: string; dato: string; coeficiente: number; peso: number };

/** Cada componente del factor regional: dato, coeficiente, peso y aporte, con una barra del aporte. */
export function TablaFactor({ componentes, suma, factor, compacta = false }: { componentes: Componente[]; suma: number; factor: number; compacta?: boolean }) {
  const max = Math.max(...componentes.map((c) => Math.abs(c.coeficiente * c.peso)), 0.01);
  const ajuste = Math.abs(suma - factor) > 0.006 ? ` El resultado es ${numero(suma)}, y la norma lo limita a un valor entre 1,00 y 5,50.` : "";
  if (compacta) {
    return (
      <ul className="space-y-2 text-[13px]">
        {componentes.map((c) => {
          const aporte = c.coeficiente * c.peso;
          return (
            <li key={c.nombre}>
              <span className="flex justify-between gap-3 text-stone-800">
                {c.nombre}
                <span className="flex-none tabular-nums">{aporte < 0 ? "− " : ""}{numero(Math.abs(aporte), 3)}</span>
              </span>
              <span className="mt-0.5 block h-2">
                <span className="block h-full rounded-sm" style={{ width: `${(Math.abs(aporte) / max) * 100}%`, backgroundColor: aporte < 0 ? "#fbbf24" : "rgb(var(--marca-300))" }} />
              </span>
            </li>
          );
        })}
        {ajuste && <li className="text-xs text-stone-600">{ajuste.trim()}</li>}
      </ul>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-left text-xs font-medium text-stone-600">
            <th className="py-2 pr-3">Componente</th>
            <th className="py-2 pr-3">Dato</th>
            <th className="py-2 pr-3 text-right">Coeficiente</th>
            <th className="py-2 pr-3 text-right">Peso</th>
            <th className="w-[30%] py-2">Aporte al factor</th>
          </tr>
        </thead>
        <tbody>
          {componentes.map((c) => {
            const aporte = c.coeficiente * c.peso;
            return (
              <tr key={c.nombre} className="border-b border-stone-100">
                <td className="py-2 pr-3">
                  <span className="block text-stone-900">{c.nombre}</span>
                  <span className="block text-xs text-stone-500">{c.grupo}</span>
                </td>
                <td className="py-2 pr-3 text-stone-700">{c.dato}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{numero(c.coeficiente)}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-stone-600">{numero(Math.abs(c.peso))}</td>
                <td className="py-2">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 flex-1">
                      <span className="block h-full rounded-sm" style={{ width: `${(Math.abs(aporte) / max) * 100}%`, backgroundColor: aporte < 0 ? "#fbbf24" : "rgb(var(--marca-300))" }} />
                    </span>
                    <span className="w-14 flex-none text-right tabular-nums text-stone-900">{aporte < 0 ? "− " : ""}{numero(Math.abs(aporte), 3)}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="py-2.5 pr-3 text-sm font-semibold text-stone-900">
              Factor regional
              {ajuste && <span className="font-normal text-stone-600">.{ajuste}</span>}
            </td>
            <td className="py-2.5 text-right text-lg font-semibold tabular-nums text-stone-900">{factor.toLocaleString("es-CO", { minimumFractionDigits: 2 })}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function componentesFactor(d: {
  ica: number;
  caudalVertido: number;
  caudalRio: number;
  dbo5Relacion: number;
  dqo: number;
  cica: number;
  cr: number;
  cb: number;
  ccm: number;
  cnbi: number;
  prestador: boolean;
  avances: { cci: number; cev: number; cds: number; ccs: number };
  coefAvances: { cci: number; cev: number; cds: number; ccs: number };
  categoria: string;
  nbi: string;
}): Componente[] {
  const amb = "Variable ambiental";
  const soc = "Variable socioeconómica";
  const eco = "Avance de obras (resta)";
  return [
    { grupo: amb, nombre: "Calidad del agua de la corriente", dato: `Índice ICA ${numero(d.ica)}`, coeficiente: d.cica, peso: 0.16 },
    { grupo: amb, nombre: "Tamaño del vertimiento frente a la corriente", dato: `${numero(d.caudalVertido, 3)} de ${numero(d.caudalRio, 1)} L/s`, coeficiente: d.cr, peso: 0.16 },
    { grupo: amb, nombre: "Facilidad para degradarse", dato: `DBO5 ${numero(d.dbo5Relacion)} y DQO ${numero(d.dqo)} mg/L`, coeficiente: d.cb, peso: 0.48 },
    { grupo: soc, nombre: "Categoría del municipio", dato: d.categoria, coeficiente: d.ccm, peso: 0.1 },
    { grupo: soc, nombre: "Necesidades básicas insatisfechas", dato: d.nbi, coeficiente: d.cnbi, peso: 0.1 },
    ...(d.prestador
      ? [
          { grupo: eco, nombre: "Interceptores y emisarios", dato: `${numero(d.avances.cci)} %`, coeficiente: d.coefAvances.cci, peso: -0.25 },
          { grupo: eco, nombre: "Puntos de vertimiento eliminados", dato: `${numero(d.avances.cev)} %`, coeficiente: d.coefAvances.cev, peso: -0.25 },
          { grupo: eco, nombre: "Estudios y diseños de tratamiento", dato: `${numero(d.avances.cds)} %`, coeficiente: d.coefAvances.cds, peso: -0.1 },
          { grupo: eco, nombre: "Construcción del tratamiento", dato: `${numero(d.avances.ccs)} %`, coeficiente: d.coefAvances.ccs, peso: -0.4 },
        ]
      : []),
  ];
}
