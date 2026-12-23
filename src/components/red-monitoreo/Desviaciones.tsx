import { BarrasDivergentes } from "@/components/red-monitoreo/BarrasDivergentes";
import { MESES, numero, type Desviacion } from "@/lib/red-monitoreo-estadistica";
import { porcentaje, signo } from "@/lib/red-monitoreo-formato";

export function Desviaciones({ datos, unidad, lluvia }: { datos: Desviacion[]; unidad: string; lluvia?: boolean }) {
  return (
    <BarrasDivergentes
      lluvia={lluvia}
      datos={datos.map((d) => ({
        clave: `${d.anio}-${d.mes}`,
        etiqueta: `${MESES[d.mes].slice(0, 3)} ${d.anio}`,
        valor: d.cambio,
        texto: numero(d.valor),
        nota: signo(d.cambio, porcentaje(d.cambio)),
        titulo: `${MESES[d.mes]} de ${d.anio}: ${numero(d.valor)} ${unidad}; promedio de los años anteriores: ${numero(d.historico)} ${unidad}`,
      }))}
    />
  );
}
