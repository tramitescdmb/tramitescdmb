import type { Parametro } from "@/lib/red-monitoreo";
import { carga, cargaAdmisible, muestrasCarga, PARAMETROS_CARGA, type ParametroCarga } from "@/lib/red-monitoreo-cargas";
import type { Fila } from "@/lib/red-monitoreo-panel";
import { codigoPunto } from "@/lib/red-monitoreo-rios";

/** La carga contaminante como un parámetro más del Constructor de informes. No se guarda: se calcula con el caudal y la concentración de cada muestra. */

const PREFIJO = "CARGA_";
const NOMBRES: Record<ParametroCarga, string> = { DBO5: "DBO5", SOLIDOSSUSPENDIDOS: "sólidos suspendidos", NITROGENOTOTAL: "nitrógeno total", FOSFOROTOTAL: "fósforo total" };

export const PARAMETROS_PANEL_CARGA: Parametro[] = PARAMETROS_CARGA.map((x) => ({ codigo: `${PREFIJO}${x}`, red: "MDC", nombre: `Carga contaminante de ${NOMBRES[x]}`, unidad: "kg/día", min: 0, max: 1e12, mejor: "menos" }));

/** El contaminante de una carga, o null si el parámetro no es una carga. */
export const contaminanteDe = (red: string, codigo: string): ParametroCarga | null => (red === "MDC" && codigo.startsWith(PREFIJO) ? (PARAMETROS_CARGA.find((x) => codigo === `${PREFIJO}${x}`) ?? null) : null);

export const CATEGORIAS_CARGA = [
  { nombre: "Dentro de su carga máxima", fondo: "#82c9ab" },
  { nombre: "Supera su carga máxima", fondo: "#e06c0c" },
];

/** Lo que acompaña a cada gráfica de carga, también en el PDF. */
export const NOTA_CARGA = "Kilogramos de contaminante que transporta la corriente en un día: caudal (L/s) × concentración (mg/L) × 0,0864, con el agua de una misma muestra. La carga máxima usa el objetivo de calidad del tramo. Las cargas de varios puntos no se suman.";

export type DatoCarga = { estacionId: string; codigo: string; parametro: string; fecha: string; valor: number; menorQue: boolean };

/** Las cargas de cada punto, por mes o por día, y cuántas muestras quedaron a cada lado de la carga máxima. */
export function filasCarga(datos: DatoCarga[], contaminante: ParametroCarga, porDia: boolean): (Omit<Fila, "e"> & { estacionId: string })[] {
  return [...Map.groupBy(datos, (d) => d.estacionId)].flatMap(([estacionId, suyos]) => {
    const codigo = codigoPunto(suyos[0].codigo);
    const muestras = muestrasCarga(suyos.map((d) => ({ ...d, codigo })), contaminante).map((m) => ({ ...m, carga: carga(m.caudal, m.concentracion) }));
    return [...Map.groupBy(muestras, (m) => m.fecha.slice(0, porDia ? 10 : 7))].map(([clave, ms]) => {
      const kg = ms.map((m) => m.carga);
      const conObjetivo = cargaAdmisible(ms, contaminante);
      const exceso = conObjetivo.filter((m) => m.exceso > 0).length;
      return { estacionId, clave, suma: kg.reduce((a, b) => a + b, 0), n: kg.length, max: Math.max(...kg), min: Math.min(...kg), sobre: 0, cuentas: [conObjetivo.length - exceso, exceso] };
    });
  });
}
