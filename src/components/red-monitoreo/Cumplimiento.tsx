import type { ReactNode } from "react";
import { FICHA_CUMPLIMIENTO } from "@/lib/red-monitoreo-fichas";
import { TituloVista } from "@/components/red-monitoreo/Marco";
import { Pestanas } from "@/components/red-monitoreo/Pestanas";

/** Encabezado de las vistas que comparan lo medido con la norma. Los episodios solo salen a quien puede descargar. */
export function EncabezadoCumplimiento({ vista, episodios, acciones }: { vista: keyof typeof FICHA_CUMPLIMIENTO; episodios: boolean; acciones?: ReactNode }) {
  const { limites, niveles, rios, normativa } = FICHA_CUMPLIMIENTO;
  const { titulo, objeto, descripcion } = FICHA_CUMPLIMIENTO[vista];
  return (
    <>
      <Pestanas grupo="Cumplimiento normativo" vistas={[limites, ...(episodios ? [niveles] : []), rios, normativa].map(({ ruta, titulo }) => ({ ruta, nombre: titulo }))} />
      <TituloVista titulo={titulo} muestra={objeto} alcance={descripcion} acciones={acciones} />
    </>
  );
}
