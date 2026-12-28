import { nombreMes } from "@/lib/red-monitoreo-satelite-calculos";

/** Textos que comparten el mapa, el panel, la tabla y las interpretaciones. */
export const kilos = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("es-CO");
/** «noviembre de 2026» o «enero de 2025 a octubre de 2025». */
export const textoMeses = (r: { desde: string; hasta: string }) => (r.desde === r.hasta ? nombreMes(r.desde) : `${nombreMes(r.desde)} a ${nombreMes(r.hasta)}`);
export const cambioLluvia = ({ mm, normal }: { mm: number; normal: number }) => {
  const c = Math.round((mm / normal - 1) * 100);
  return c === 0 ? "igual a lo normal" : `${Math.abs(c)} % ${c > 0 ? "por encima" : "por debajo"} de lo normal`;
};

/** El resultado de comparar lo que lleva un punto con lo que admite. Con «menor que», el margen es por lo menos la diferencia. */
export function balance({ kg, admite, menorQue = false }: { kg: number; admite: number | null; menorQue?: boolean }): string {
  if (admite === null) return "Sin objetivo de calidad comparable";
  if (kg > admite) return `Exceso de ${kilos(kg - admite)} kg/día`;
  if (admite - kg < 0.05) return menorQue ? "No pasa la que admite" : "Justo en el límite";
  return `Margen de ${menorQue ? "más de " : ""}${kilos(admite - kg)} kg/día`;
}
