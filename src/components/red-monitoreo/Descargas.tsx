import { Download } from "lucide-react";
import { direccionRed, filtrosDe, type Consulta } from "@/lib/red-monitoreo-datos";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";

/** `csv`: dirección de la descarga con los filtros de la pantalla; sin ella solo queda el PDF. */
export function BotonesDescarga({ csv }: { csv?: string }) {
  return (
    <div data-guia="descargas" className="flex flex-wrap gap-2 print:hidden">
      {csv && (
        <a href={csv} className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
          <Download className="h-4 w-4" aria-hidden />
          Descargar CSV
        </a>
      )}
      <BotonImprimir />
    </div>
  );
}

export function Descargas({ consulta, estacion, descarga }: { consulta: Consulta; estacion?: string; descarga: boolean }) {
  const filtros = filtrosDe(consulta);
  return <BotonesDescarga csv={descarga ? `/api/red-monitoreo/datos?${direccionRed(estacion ? { ...filtros, estacion } : filtros)}` : undefined} />;
}
