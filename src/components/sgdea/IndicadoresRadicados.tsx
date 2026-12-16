import Link from "next/link";
import type { ReactNode } from "react";
import type { ResumenRadicados } from "@/lib/sgdea-indicadores";

const n = (v: number) => v.toLocaleString("es-CO");
const pct = (parte: number, total: number) => (total > 0 ? `${Math.round((parte / total) * 100)} %` : "0 %");

type Enlaces = (filtros?: Record<string, string | undefined>) => string;

/**
 * Cifra principal del panel: número grande, rótulo y una línea que dice qué cuenta.
 * Usa solo clases que leen las variables del tema del SGDEA (marca, acento, neutros).
 */
function Kpi({
  valor,
  rotulo,
  explica,
  href,
  destacado,
  alerta,
}: {
  valor: number;
  rotulo: string;
  explica: ReactNode;
  href: string;
  destacado?: boolean;
  alerta?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`kpi-sgdea group flex min-w-0 flex-col rounded-md border bg-white px-3 py-2 transition hover:border-cdmb-400 ${
        destacado ? "border-cdmb-300 bg-cdmb-50/60" : alerta ? "border-red-300" : "border-stone-200"
      }`}
    >
      <span className="truncate text-xs font-medium text-stone-600">{rotulo}</span>
      <span
        className={`mt-1 block text-2xl font-semibold leading-none tabular-nums ${destacado ? "text-cdmb-700" : ""} ${
          alerta ? "text-red-600" : destacado ? "" : "text-stone-900"
        }`}
      >
        {n(valor)}
      </span>
      <span className="mt-1 block truncate text-[11px] text-stone-500">{explica}</span>
    </Link>
  );
}

export function IndicadoresRadicados({
  r,
  enlace,
  titulo,
  subtitulo,
}: {
  r: ResumenRadicados;
  enlace: Enlaces;
  titulo: string;
  subtitulo: string;
}) {
  const estados = [
    { clave: "abiertas", etiqueta: "En gestión", valor: r.enGestion, color: "rgb(var(--marca-600))" },
    { clave: "RESPONDIDA", etiqueta: "Respondidas", valor: r.respondidas, color: "rgb(var(--neutro-600))" },
    { clave: "ARCHIVADA", etiqueta: "Archivadas", valor: r.archivadas, color: "rgb(var(--neutro-300))" },
    { clave: "TRASLADADA_TRAMITE", etiqueta: "Trasladadas a trámite", valor: r.trasladadas, color: "rgb(var(--acento-500))" },
  ].filter((e) => e.valor > 0);

  return (
    <section className="rounded-md border border-stone-200 bg-white" aria-labelledby="kpi-radicados">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-stone-100 px-4 py-2.5">
        <h2 id="kpi-radicados" className="font-titulo text-sm font-semibold text-stone-900">
          {titulo}
        </h2>
        <p className="text-xs text-stone-500">{subtitulo}</p>
      </header>

      <div className="grid grid-cols-2 gap-2 px-4 py-3 sm:grid-cols-4 lg:grid-cols-7">
        <Kpi destacado valor={r.total} rotulo="Radicados totales" href={enlace()} explica="Recibidas y enviadas" />
        <Kpi valor={r.recibidas} rotulo="Recibidas" href={enlace({ tipo: "RECIBIDA" })} explica={`${n(r.pqrsd)} PQRSD, ${n(r.recibidasSinPqrsd)} otras`} />
        <Kpi valor={r.enviadas} rotulo="Enviadas" href={enlace({ tipo: "ENVIADA" })} explica="Oficios de salida" />
        <Kpi valor={r.pqrsd} rotulo="PQRSD" href={enlace({ pqrsd: "si" })} explica={`${pct(r.pqrsd, r.recibidas)} de las recibidas`} />
        <Kpi valor={r.enGestion} rotulo="En gestión" href={enlace({ estado: "abiertas" })} explica="Sin respuesta" />
        <Kpi
          valor={r.termino.vencidas}
          rotulo="Vencidas"
          alerta={r.termino.vencidas > 0}
          href={enlace({ vencimiento: "vencidas" })}
          explica={`${pct(r.termino.vencidas, r.enGestion)} de ${n(r.enGestion)}`}
        />
        <Kpi valor={r.respondidas} rotulo="Respondidas" href={enlace({ estado: "RESPONDIDA" })} explica={`${pct(r.respondidas, r.total)} del total`} />
      </div>

      {r.total > 0 && (
        <div className="border-t border-stone-100 px-4 py-2.5">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-stone-100" role="img" aria-label="Distribución de los radicados por estado">
            {estados.map((e) => (
              <span key={e.clave} className="h-full" style={{ width: `${(e.valor / r.total) * 100}%`, backgroundColor: e.color }} title={`${e.etiqueta}: ${n(e.valor)}`} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-stone-600">
            {estados.map((e) => (
              <li key={e.clave}>
                <Link href={enlace({ estado: e.clave })} className="inline-flex items-center gap-1.5 hover:text-stone-900">
                  <span className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: e.color }} aria-hidden />
                  {e.etiqueta}
                  <strong className="font-semibold tabular-nums text-stone-900">{n(e.valor)}</strong>
                  <span className="tabular-nums text-stone-400">{pct(e.valor, r.total)}</span>
                </Link>
              </li>
            ))}
            {r.anuladas > 0 && (
              <li className="ml-auto">
                <Link href={enlace({ estado: "ANULADA" })} className="text-stone-500 hover:text-stone-900">
                  Anulados (no se cuentan) <strong className="font-semibold tabular-nums">{n(r.anuladas)}</strong>
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Barras horizontales con enlace a la lista filtrada y porcentaje sobre el total que se indique. */
export function BarrasConEnlace({
  datos,
  total,
  vacio,
}: {
  datos: { etiqueta: string; valor: number; href: string; color?: string }[];
  total: number;
  vacio: string;
}) {
  const visibles = datos.filter((d) => d.valor > 0);
  if (visibles.length === 0) return <p className="py-6 text-center text-sm text-stone-400">{vacio}</p>;
  const max = Math.max(...visibles.map((d) => d.valor), 1);
  return (
    <ul className="space-y-3">
      {visibles.map((d) => (
        <li key={d.etiqueta}>
          <Link href={d.href} className="group block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-cdmb-400">
            <span className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate text-stone-700 group-hover:underline">{d.etiqueta}</span>
              <span className="flex-none tabular-nums">
                <strong className="font-semibold text-stone-900">{n(d.valor)}</strong>
                <span className="ml-1.5 text-xs text-stone-500">{pct(d.valor, total)}</span>
              </span>
            </span>
            <span className="block h-2 w-full overflow-hidden rounded-full bg-stone-100">
              <span
                className="block h-full rounded-full"
                style={{ width: `${Math.max((d.valor / max) * 100, 2)}%`, backgroundColor: d.color ?? "rgb(var(--marca-600))" }}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Columnas por día o por mes, con la cifra sobre cada columna que tenga datos. */
export function ColumnasTiempo({ puntos, vacio }: { puntos: { label: string; value: number }[]; vacio: string }) {
  const total = puntos.reduce((t, p) => t + p.value, 0);
  if (total === 0) return <p className="py-6 text-center text-sm text-stone-400">{vacio}</p>;
  const max = Math.max(...puntos.map((p) => p.value), 1);
  const cadaCuanto = Math.ceil(puntos.length / 10);
  return (
    <div>
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={`Radicados en el tiempo: ${n(total)} en total`}>
        {puntos.map((p) => (
          <div key={p.label} className="group relative flex h-full flex-1 flex-col items-center justify-end" title={`${p.label}: ${n(p.value)}`}>
            {p.value > 0 && <span className="mb-0.5 text-[10px] tabular-nums text-stone-600">{n(p.value)}</span>}
            <span
              className="block w-full rounded-t-sm"
              style={{ height: `${p.value > 0 ? Math.max((p.value / max) * 85, 3) : 0}%`, backgroundColor: "rgb(var(--marca-600))" }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] border-t border-stone-200 pt-1">
        {puntos.map((p, i) => (
          <span key={p.label} className="flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-stone-500">
            {i % cadaCuanto === 0 || i === puntos.length - 1 ? p.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
