import { FICHA_CUMPLIMIENTO } from "@/lib/red-monitoreo-fichas";
import { Presentacion } from "@/components/red-monitoreo/Marco";
import { Pestanas } from "@/components/red-monitoreo/Pestanas";

/** Encabezado de las vistas que comparan lo medido con la norma. Los episodios solo salen a quien puede descargar. */
export function EncabezadoCumplimiento({ vista, episodios }: { vista: keyof typeof FICHA_CUMPLIMIENTO; episodios: boolean }) {
  const { limites, niveles, rios, cargas, normativa } = FICHA_CUMPLIMIENTO;
  return (
    <>
      <Pestanas grupo="Cumplimiento normativo" vistas={[limites, ...(episodios ? [niveles] : []), rios, cargas, normativa].map(({ ruta, titulo }) => ({ ruta, nombre: titulo }))} />
      <Presentacion {...FICHA_CUMPLIMIENTO[vista]} />
    </>
  );
}
