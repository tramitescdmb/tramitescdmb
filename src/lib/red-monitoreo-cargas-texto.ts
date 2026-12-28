import { nombreMes } from "@/lib/red-monitoreo-satelite-calculos";

/** Textos que comparten el mapa, el panel, la tabla y las interpretaciones. */
export const kilos = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("es-CO");
/** «noviembre de 2026» o «enero de 2025 a octubre de 2025». */
export const textoMeses = (r: { desde: string; hasta: string }) => (r.desde === r.hasta ? nombreMes(r.desde) : `${nombreMes(r.desde)} a ${nombreMes(r.hasta)}`);
export const cambioLluvia = ({ mm, normal }: { mm: number; normal: number }) => {
  const c = Math.round((mm / normal - 1) * 100);
  return c === 0 ? "igual a lo normal" : `${Math.abs(c)} % ${c > 0 ? "por encima" : "por debajo"} de lo normal`;
};
