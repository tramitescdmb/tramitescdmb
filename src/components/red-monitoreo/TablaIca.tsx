import { calcularIca, categoriaIca, CATEGORIAS_ICA, diaRepresentativo, diasEntre, parametroDe, sumarDias } from "@/lib/red-monitoreo";
import { FICHAS_CONSULTA } from "@/lib/red-monitoreo-fichas";
import type { EstacionRed, Punto } from "@/lib/red-monitoreo-datos";
import { Icono } from "@/components/red-monitoreo/iconos";

const LETRAS = ["D", "L", "M", "M", "J", "V", "S"];

export function TablaIca({
  parametro,
  estaciones,
  series,
  desde,
  hasta,
}: {
  parametro: string;
  estaciones: EstacionRed[];
  series: Map<string, Punto[]>;
  desde: string;
  hasta: string;
}) {
  const fechas = Array.from({ length: diasEntre(desde, hasta) }, (_, i) => sumarDias(desde, i));
  return (
    <section className="break-inside-avoid rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
      <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
        <Icono de="Índice de calidad del aire" className="h-5 w-5 text-cdmb-600" />
        Índice de calidad del aire (ICA, Resolución 2254 de 2017), {parametroDe("AIRE", parametro)?.exposicion ?? "24 horas"}
      </h2>
      <p className="mt-1 text-xs text-stone-600">{FICHAS_CONSULTA.tablaIca}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-separate border-spacing-0.5 text-sm">
          <thead>
            <tr className="text-xs text-stone-500">
              <th scope="col" className="pr-3 text-left font-medium">
                Estación
              </th>
              {fechas.map((f) => (
                <th key={f} scope="col" className="min-w-9 text-center font-medium" title={f}>
                  <span className="block">{LETRAS[new Date(f).getUTCDay()]}</span>
                  {Number(f.slice(8))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {estaciones.map((e) => {
              const porFecha = new Map((series.get(e.id) ?? []).map((p) => [p.fecha, p]));
              return (
                <tr key={e.id}>
                  <th scope="row" className="whitespace-nowrap pr-3 text-left font-normal text-stone-800">
                    {e.nombre}
                  </th>
                  {fechas.map((f) => {
                    const p = porFecha.get(f);
                    const ica = p && diaRepresentativo(p.horas) ? calcularIca(parametro, p.valor) : null;
                    if (ica === null) {
                      return (
                        <td key={f} className="rounded bg-stone-100 py-1 text-center text-xs text-stone-500">
                          ND
                        </td>
                      );
                    }
                    const cat = categoriaIca(ica);
                    return (
                      <td
                        key={f}
                        title={cat.nombre}
                        className="rounded py-1 text-center font-medium [print-color-adjust:exact]"
                        style={{ backgroundColor: cat.fondo, color: cat.texto }}
                      >
                        {ica}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {CATEGORIAS_ICA.map((c) => (
          <li key={c.nombre} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />
            {c.rango}: {c.nombre}
          </li>
        ))}
        <li>ND: no disponible (sin dato o con menos de 18 horas válidas)</li>
      </ul>
    </section>
  );
}
