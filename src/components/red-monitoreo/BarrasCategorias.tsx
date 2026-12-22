type Categoria = { nombre: string; rango: string; fondo: string; texto: string };
type Fila = { etiqueta: string; href?: string; cuentas: number[] };

function Leyenda({ filas, categorias }: { filas: Fila[]; categorias: readonly Categoria[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {categorias.map((c, i) =>
        filas.some((f) => f.cuentas[i] > 0) ? (
          <li key={c.nombre} className="flex items-center gap-1.5">
            <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />
            {c.nombre} ({c.rango})
          </li>
        ) : null,
      )}
    </ul>
  );
}

export function BarrasCategorias({ filas, categorias, unidad, compacta }: { filas: Fila[]; categorias: readonly Categoria[]; unidad: string; compacta?: boolean }) {
  return (
    <div>
      <ul className={compacta ? "space-y-1" : "space-y-2.5"}>
        {filas.map((f) => {
          const total = f.cuentas.reduce((s, n) => s + n, 0);
          return (
            <li key={f.etiqueta} className={compacta ? "grid grid-cols-[2.5rem_1fr_5.5rem] items-center gap-2" : undefined}>
              <p className={compacta ? "contents text-sm" : "mb-1 flex justify-between gap-3 text-sm"}>
                <span className="text-stone-800">{f.etiqueta}</span>
                <span className={`flex-none text-xs text-stone-500 ${compacta ? "order-last text-right" : ""}`}>
                  {total.toLocaleString("es-CO")} {unidad}
                </span>
              </p>
              <div className={`flex gap-0.5 overflow-hidden rounded ${compacta ? "h-5" : "h-7"}`}>
                {f.cuentas.map((n, i) =>
                  n > 0 ? (
                    <span
                      key={categorias[i].nombre}
                      title={`${categorias[i].nombre}: ${n} de ${total} ${unidad}`}
                      className="flex min-w-1 items-center justify-center overflow-hidden text-xs font-medium [print-color-adjust:exact]"
                      style={{ flexGrow: n, flexBasis: 0, backgroundColor: categorias[i].fondo, color: categorias[i].texto }}
                    >
                      {n / total >= 0.07 ? n : ""}
                    </span>
                  ) : null,
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Leyenda filas={filas} categorias={categorias} />
    </div>
  );
}

const ALTO = 220;

/** Una columna apilada por fila, de izquierda a derecha. El alto es el número de registros. */
export function ColumnasCategorias({ filas, categorias, unidad }: { filas: Fila[]; categorias: readonly Categoria[]; unidad: string }) {
  const totales = filas.map((f) => f.cuentas.reduce((s, n) => s + n, 0));
  const mayor = Math.max(...totales, 1);
  const salto = Math.ceil(filas.length / 24);
  return (
    <div>
      <ul className="flex items-end gap-0.5 sm:gap-1.5">
        {filas.map((f, j) => (
          <li key={f.etiqueta} className="flex min-w-0 flex-1 flex-col items-center">
            <span className="text-xs leading-5 tabular-nums text-stone-700">{totales[j]}</span>
            <span className="flex w-full max-w-16 flex-col-reverse gap-px overflow-hidden rounded-t" style={{ height: (totales[j] / mayor) * ALTO }}>
              {f.cuentas.map((n, i) =>
                n > 0 ? (
                  <span
                    key={categorias[i].nombre}
                    title={`${f.etiqueta}, ${categorias[i].nombre}: ${n} de ${totales[j]} ${unidad}`}
                    className="flex min-h-0.5 items-center justify-center overflow-hidden text-xs font-medium [print-color-adjust:exact]"
                    style={{ flexGrow: n, flexBasis: 0, backgroundColor: categorias[i].fondo, color: categorias[i].texto }}
                  >
                    {n < totales[j] && (n / mayor) * ALTO >= 16 ? n : ""}
                  </span>
                ) : null,
              )}
            </span>
            <span className={`min-h-5 pt-1 text-xs leading-4 whitespace-nowrap text-stone-600 ${filas.length > 14 ? "text-[11px]" : ""}`}>{j % salto === 0 ? f.etiqueta : ""}</span>
          </li>
        ))}
      </ul>
      <Leyenda filas={filas} categorias={categorias} />
    </div>
  );
}
