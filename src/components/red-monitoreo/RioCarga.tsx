import type { PuntoCarga, TramoCarga } from "@/lib/red-monitoreo-cargas";

const ANCHO = 1040;
const MARGEN = 60;
const EJE = 150;
const MEDIO = 72;
// Otros colores que las barras: que la carga baje entre dos puntos no quiere decir que el río cumpla.
export const SUBE = "#f0c75e";
export const BAJA = "#a3c8e4";
const SIN = "#d9d5c9";
const kg = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("es-CO");

/** La corriente como una franja que se ensancha con los kilogramos por día que lleva en cada punto. */
export function RioCarga({ puntos, tramos, mayor }: { puntos: PuntoCarga[]; tramos: TramoCarga[]; mayor: TramoCarga | null }) {
  const tope = Math.max(...puntos.map((p) => p.carga)) || 1;
  const x = (i: number) => MARGEN + (i * (ANCHO - 2 * MARGEN)) / (puntos.length - 1);
  const medio = (p: PuntoCarga) => 3 + (p.carga / tope) * MEDIO;
  return (
    <svg viewBox={`0 0 ${ANCHO} 300`} className="h-auto w-full [print-color-adjust:exact]" role="img" aria-label={`Carga en cada punto, de aguas arriba a aguas abajo: ${puntos.map((p) => `${p.codigo} ${kg(p.carga)} kg por día`).join(", ")}`}>
      {tramos.map((t, i) => {
        const [x1, x2, a, b] = [x(i), x(i + 1), medio(t.de), medio(t.a)];
        const c = (x1 + x2) / 2;
        const forma = `M${x1},${EJE - a} C${c},${EJE - a} ${c},${EJE - b} ${x2},${EJE - b} L${x2},${EJE + b} C${c},${EJE + b} ${c},${EJE + a} ${x1},${EJE + a} Z`;
        return <path key={t.a.codigo} d={forma} fill={t.cambio === null ? SIN : t.cambio > 0 ? SUBE : BAJA} stroke={t === mayor ? "#c2410c" : "none"} strokeWidth={2} />;
      })}
      {puntos.map((p, i) => {
        const m = medio(p);
        return (
          <g key={p.codigo}>
            <line x1={x(i)} x2={x(i)} y1={EJE - m} y2={EJE + m} stroke="#57534e" strokeWidth={1.5} />
            <text x={x(i)} y={EJE - m - 10} textAnchor="middle" fontSize={15} fontWeight={600} fill="#1c1917">
              {p.menorQue ? `< ${kg(p.carga)}` : kg(p.carga)}
            </text>
            <text x={x(i)} y={EJE + MEDIO + 30} textAnchor="middle" fontSize={13} fontWeight={600} fill="#1c1917">
              {p.codigo}
            </text>
          </g>
        );
      })}
      {tramos.map((t, i) => (
        <text key={t.a.codigo} x={(x(i) + x(i + 1)) / 2} y={EJE + MEDIO + 52} textAnchor="middle" fontSize={12.5} fontWeight={t === mayor ? 700 : 400} fill={t.cambio === null ? "#78716c" : t.cambio > 0 ? "#9a3412" : "#1d4f7c"}>
          {t.cambio === null ? t.motivo : `${t.cambio > 0 ? "+" : "−"}${kg(Math.abs(t.cambio))}`}
        </text>
      ))}
    </svg>
  );
}
