import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto } from "@/lib/red-monitoreo-formato";

type Punto = { codigo: string; fecha: string; caudal: number; concentracion: number; menorQue: boolean; kg: number };

/** La fórmula de la carga armada con los datos de un punto: cada cifra dice qué es y de qué tabla y campo sale. */
export function FormulaCarga({ punto, interno }: { punto: Punto; interno: boolean }) {
  const base = (tabla: string, campo: string) => (interno ? <><code className="font-semibold text-stone-900">{tabla}</code><br /><code>{campo}</code></> : "Base institucional de la CDMB");
  const piezas = [
    { signo: "", rotulo: "Caudal", valor: numero(punto.caudal), unidad: "L/s", origen: base("mdc_datoscampo", "valor_dca («Caudal»)") },
    { signo: "×", rotulo: "Concentración de DBO5", valor: `${punto.menorQue ? "< " : ""}${numero(punto.concentracion)}`, unidad: "mg/L", origen: base("mdc_resultmue", "valor_rem («DBO5»)") },
    { signo: "×", rotulo: "Paso a kg por día", valor: "0,0864", unidad: "0,0036 × 24 h", origen: "Decreto 1553 de 2024, artículo 2.2.9.7.2.1" },
    { signo: "=", rotulo: "Carga contaminante", valor: `${punto.menorQue ? "< " : ""}${kilos(punto.kg)}`, unidad: "kg/día", origen: "La calcula el SIC" },
  ];
  return (
    <figure>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {piezas.map((x, i) => (
          <div key={x.rotulo} className={`flex items-start gap-2 rounded-md border px-3 py-2.5 [print-color-adjust:exact] ${i === 3 ? "border-cdmb-200 bg-cdmb-200 text-cdmb-950" : "border-stone-200 bg-white"}`}>
            {x.signo && <span className="text-2xl font-semibold leading-tight text-stone-500" aria-hidden>{x.signo}</span>}
            <div className="min-w-0">
              <p className="text-xs font-medium">{x.rotulo}</p>
              <p className="text-2xl font-semibold leading-tight tabular-nums text-stone-900">{x.valor} <span className="text-sm font-medium">{x.unidad}</span></p>
              <p className="mt-1 break-words text-[11px] leading-snug text-stone-600">{x.origen}</p>
            </div>
          </div>
        ))}
      </div>
      <figcaption className="mt-1.5 text-xs text-stone-600">Datos de {punto.codigo}, {fechaTexto(punto.fecha)}.</figcaption>
    </figure>
  );
}
