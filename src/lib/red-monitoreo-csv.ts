import { NextResponse } from "next/server";
import Papa from "papaparse";

/** Evita que Excel ejecute como fórmula un texto que venga de la base de origen. */
export const seguro = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
export const decimal = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/** CSV para Excel en español: punto y coma, coma decimal y marca UTF-8. */
export function respuestaCsv(nombre: string, fields: string[], data: (string | number)[][]) {
  return new NextResponse("\uFEFF" + Papa.unparse({ fields, data }, { delimiter: ";" }), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="red-monitoreo-${nombre}.csv"` },
  });
}
