import { nombreConUnidad, REDES } from "@/lib/red-monitoreo";
import type { Consulta } from "@/lib/red-monitoreo-datos";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { explicarParametro } from "@/lib/red-monitoreo-parametros";

const MAX_NOMBRES = 12;

/** Solo sale impreso: deja constancia de los filtros con que se generó el informe. */
export function EncabezadoInforme({ consulta: c, estaciones }: { consulta: Consulta; estaciones?: string[] }) {
  const nombres = estaciones ?? (c.elegidas.length === c.estaciones.length ? [] : c.elegidas.map((e) => e.nombre));
  return (
    <EncabezadoImpreso
      filas={[
        ["Red", REDES[c.red].nombre],
        ["Parámetro", nombreConUnidad(c.parametro)],
        ["Definición", explicarParametro(c.red, c.parametro.codigo)],
        ["Estaciones", nombres.length === 0 ? `Todas (${c.estaciones.length})` : `${nombres.slice(0, MAX_NOMBRES).join(", ")}${nombres.length > MAX_NOMBRES ? ` y ${nombres.length - MAX_NOMBRES} más` : ""}`],
        ["Periodo consultado", intervalo(c.desde, c.hasta)],
        ...(c.disponible ? [["Datos desde", fechaTexto(c.disponible.desde)], ["Último dato", fechaTexto(c.disponible.hasta)]] : []),
        ["Fuente", REDES[c.red].fuente],
      ]}
    />
  );
}

export function EncabezadoImpreso({ filas }: { filas: string[][] }) {
  return (
    <dl className="hidden grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 border-b border-stone-300 pb-3 text-xs print:grid">
      {[...filas, ["Generado", new Date().toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" })]].map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-stone-500">{k}</dt>
          <dd className="text-stone-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
