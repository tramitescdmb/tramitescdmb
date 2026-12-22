import { calcularIca, categoriaIca, CATEGORIAS_ICA } from "@/lib/red-monitoreo";
import { MESES, type Dia } from "@/lib/red-monitoreo-estadistica";

export function CalendarioIca({ dias, parametro }: { dias: Dia[]; parametro: string }) {
  const valores = new Map(dias.map((d) => [d.fecha, d.valor]));
  const meses = [...new Set(dias.map((d) => d.fecha.slice(0, 7)))];
  const presentes = new Set<string>();
  const filas = meses.map((mes) => ({
    mes,
    celdas: Array.from({ length: new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate() }, (_, i) => {
      const fecha = `${mes}-${String(i + 1).padStart(2, "0")}`;
      const valor = valores.get(fecha);
      if (valor === undefined) return { fecha, ica: null, categoria: null };
      const ica = calcularIca(parametro, valor)!;
      const categoria = categoriaIca(ica);
      presentes.add(categoria.nombre);
      return { fecha, ica, categoria };
    }),
  }));
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0.5 text-[11px] print:border-spacing-px print:text-[8px]">
          <thead className="text-stone-500">
            <tr>
              <th scope="col" className="pr-2 text-left font-medium">
                Mes
              </th>
              {Array.from({ length: 31 }, (_, i) => (
                <th key={i} scope="col" className="min-w-6 font-medium print:min-w-0">
                  {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.mes}>
                <th scope="row" className="whitespace-nowrap pr-2 text-left font-normal text-stone-700">
                  {MESES[Number(f.mes.slice(5)) - 1].slice(0, 3)} {f.mes.slice(0, 4)}
                </th>
                {f.celdas.map((c) => (
                  <td
                    key={c.fecha}
                    title={`${c.fecha}: ${c.categoria ? `ICA del aire ${c.ica}, ${c.categoria.nombre}` : "sin dato válido"}`}
                    className="rounded-sm py-1 text-center tabular-nums [print-color-adjust:exact]"
                    style={c.categoria ? { backgroundColor: c.categoria.fondo, color: c.categoria.texto } : { backgroundColor: "#e7e5e4" }}
                  >
                    {c.ica ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {CATEGORIAS_ICA.filter((c) => presentes.has(c.nombre)).map((c) => (
          <li key={c.nombre} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />
            {c.nombre} ({c.rango})
          </li>
        ))}
      </ul>
    </div>
  );
}
