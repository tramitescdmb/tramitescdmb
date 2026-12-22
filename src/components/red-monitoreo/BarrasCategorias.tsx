type Categoria = { nombre: string; rango: string; fondo: string; texto: string };
type Fila = { etiqueta: string; href?: string; cuentas: number[] };

/** Una barra por fila repartida entre categorías; el número dentro de cada tramo es la cantidad. */
export function BarrasCategorias({ filas, categorias, unidad }: { filas: Fila[]; categorias: readonly Categoria[]; unidad: string }) {
  const usadas = categorias.map((_, i) => filas.some((f) => f.cuentas[i] > 0));
  return (
    <div>
      <ul className="space-y-2.5">
        {filas.map((f) => {
          const total = f.cuentas.reduce((s, n) => s + n, 0);
          return (
            <li key={f.etiqueta}>
              <p className="mb-1 flex justify-between gap-3 text-sm">
                <span className="text-stone-800">{f.etiqueta}</span>
                <span className="flex-none text-xs text-stone-500">
                  {total.toLocaleString("es-CO")} {unidad}
                </span>
              </p>
              <div className="flex h-7 gap-0.5 overflow-hidden rounded">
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
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {categorias.map((c, i) =>
          usadas[i] ? (
            <li key={c.nombre} className="flex items-center gap-1.5">
              <span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden />
              {c.nombre} ({c.rango})
            </li>
          ) : null,
        )}
      </ul>
    </div>
  );
}
