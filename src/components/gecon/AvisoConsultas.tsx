import { Info } from "lucide-react";
import { CONSULTAS_EN_LINEA, ENTIDADES_CERTIFICADO } from "@/lib/gecon-certificados";

/** Junto al campo de cédula o NIT: qué se va a consultar y qué no se puede consultar en línea. */
export function AvisoConsultas({ conSecop = false }: { /** La búsqueda trae además datos y contratos de GECON y SECOP II. */ conSecop?: boolean }) {
  return (
    <div role="note" className="flex gap-2 rounded-lg border border-cdmb-200 bg-cdmb-50 px-3 py-2 text-xs font-normal text-cdmb-950">
      <Info className="mt-0.5 h-4 w-4 flex-none text-cdmb-700" aria-hidden />
      <div className="space-y-1.5">
        <p className="font-semibold">Con la cédula o el NIT, GECON consulta:</p>
        <ul className="list-disc space-y-0.5 pl-4">
          {conSecop && (
            <li>
              <span className="font-medium">GECON y SECOP II:</span> nombre, datos de contacto y contratos
            </li>
          )}
          {CONSULTAS_EN_LINEA.map((c) => (
            <li key={c.fuente}>
              <span className="font-medium">{c.fuente}:</span> {c.que}
            </li>
          ))}
        </ul>
        <p>
          <span className="font-semibold">No se consultan en línea</span> y quedan sin verificar hasta que usted las confirme en el sitio oficial:{" "}
          {ENTIDADES_CERTIFICADO.filter((e) => e.clave !== "antecedentes_disciplinarios").map((e) => e.tema).join(", ")}.
        </p>
        <p>Cada consulta queda en la auditoría con su nombre, la fecha y el documento consultado.</p>
      </div>
    </div>
  );
}
