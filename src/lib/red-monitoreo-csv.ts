import { NextResponse } from "next/server";
import Papa from "papaparse";

/** Evita que Excel ejecute como fórmula un texto que venga de la base de origen. */
export const seguro = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
export const decimal = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

type Filas = (string | number)[][];

const cabeceras = (nombre: string) => ({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="red-monitoreo-${nombre}.csv"` });

/** CSV para Excel en español: punto y coma, coma decimal y marca UTF-8. */
export function respuestaCsv(nombre: string, fields: string[], data: Filas) {
  return new NextResponse("\uFEFF" + Papa.unparse({ fields, data }, { delimiter: ";" }), { headers: cabeceras(nombre) });
}

/** El mismo CSV, enviado por partes a medida que salen de la base. */
export function respuestaCsvPorPartes(nombre: string, fields: string[], partes: AsyncGenerator<Filas>) {
  const texto = new TextEncoder();
  const cuerpo = new ReadableStream<Uint8Array>({
    start: (salida) => salida.enqueue(texto.encode("\uFEFF" + Papa.unparse([fields], { delimiter: ";" }))),
    async pull(salida) {
      const { done, value } = await partes.next();
      if (done) salida.close();
      else salida.enqueue(texto.encode("\r\n" + Papa.unparse(value, { delimiter: ";" })));
    },
    cancel: async () => void (await partes.return(undefined)),
  });
  return new NextResponse(cuerpo, { headers: cabeceras(nombre) });
}
