import type { Rango } from "@/lib/red-monitoreo";

/** Año y mes (1 a 12) de una fecha «AAAA-MM» o «AAAA-MM-DD». */
export const partes = (f: string) => ({ anio: Number(f.slice(0, 4)), mes: Number(f.slice(5, 7)) });

/** «2025-11-01» como «01/11/2025»; un mes, «11/2025». */
export const texto = (f: string) => f.split("-").reverse().join("/");

/** El mes está entre los límites y, si se sabe cuáles tienen datos, es uno de ellos. */
export function hayMes(mes: string, limites: Rango, conDatos?: Set<string>): boolean {
  return mes >= limites.desde.slice(0, 7) && mes <= limites.hasta.slice(0, 7) && (!conDatos || conDatos.has(mes));
}

/** El primer o el último día del mes, sin salirse de los límites. */
export function fechaDelMes(anio: number, mes: number, extremo: "desde" | "hasta", limites: Rango): string {
  const dia = extremo === "desde" ? 1 : new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const f = `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  return f < limites.desde ? limites.desde : f > limites.hasta ? limites.hasta : f;
}
