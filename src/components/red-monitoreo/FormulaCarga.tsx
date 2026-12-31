import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { sinLimite } from "@/lib/red-monitoreo-interpretacion";
import { CargaAdmisible, LeyendaBarras } from "@/components/red-monitoreo/CargaAdmisible";

type Punto = { codigo: string; caudal: number; concentracion: number; menorQue: boolean; kg: number; admite: number | null; objetivo: number | null; norma: string | null; corriente: string };

/** Las dos cuentas de un punto, lo que lleva y lo que admite, con sus datos y de qué tabla y campo sale cada uno. Al final, la comparación. */
export function FormulaCarga({ punto, interno }: { punto: Punto; interno: boolean }) {
  const base = (tabla: string, campo: string) => (interno ? <><code className="font-semibold text-stone-900">{tabla}</code><br /><code>{campo}</code></> : "Base institucional de la CDMB");
  const caudal = { signo: "", rotulo: "Caudal medido", valor: numero(punto.caudal), unidad: "L/s", origen: base("mdc_datoscampo", "valor_dca («Caudal»)") };
  const factor = { signo: "×", rotulo: "Paso a kg por día", valor: "0,0864", unidad: "0,0036 × 24 h", origen: "Decreto 1553 de 2024, artículo 2.2.9.7.2.1" };
  const menor = punto.menorQue ? "< " : "";
  const cuentas = [
    { titulo: "Carga medida", explica: "Con la concentración determinada por el laboratorio.", piezas: [caudal, { signo: "×", rotulo: "DBO5 medida", valor: `${menor}${numero(punto.concentracion)}`, unidad: "mg/L", origen: base("mdc_resultmue", "valor_rem («DBO5»)") }, factor, { signo: "=", rotulo: "Carga medida", valor: `${menor}${kilos(punto.kg)}`, unidad: "kg/día", origen: "La calcula el SIC" }] },
    ...(punto.admite === null || punto.objetivo === null
      ? []
      : [{ titulo: "Carga máxima", explica: "La misma cuenta, con la DBO5 máxima que fija el objetivo de calidad.", piezas: [{ ...caudal, rotulo: "El mismo caudal" }, { signo: "×", rotulo: "DBO5 máxima", valor: numero(punto.objetivo), unidad: "mg/L", origen: `Objetivo de calidad, ${punto.norma}` }, factor, { signo: "=", rotulo: "Máximo", valor: kilos(punto.admite), unidad: "kg/día", origen: "La calcula el SIC" }] }]),
  ];
  return (
    <div className="space-y-4">
      {cuentas.map((c) => (
        <div key={c.titulo} className="print:break-inside-avoid">
          <h4 className="text-sm font-semibold text-stone-900">{c.titulo} <span className="font-normal text-stone-600">{c.explica}</span></h4>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
            {c.piezas.map((x, i) => (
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
        </div>
      ))}
      <div className="print:break-inside-avoid">
        <h4 className="text-sm font-semibold text-stone-900">Comparación</h4>
        {punto.admite === null ? (
          <p className="mt-1.5 rounded-md border border-stone-300 bg-stone-50 px-3 py-2.5 text-sm text-stone-800 [print-color-adjust:exact]">{sinLimite(punto)}</p>
        ) : (
          <>
            <div className="mb-1 mt-1.5"><LeyendaBarras /></div>
            <CargaAdmisible puntos={[{ codigo: punto.codigo, carga: punto.kg, admite: punto.admite, exceso: punto.kg - punto.admite, menorQue: punto.menorQue }]} detalle={() => punto.corriente} />
          </>
        )}
      </div>
    </div>
  );
}
