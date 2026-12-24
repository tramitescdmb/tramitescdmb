import type { Tabla } from "@/components/red-monitoreo/panel/PiezaPanel";

/** Cuatro decimales, los de la base de origen: los promedios no salen con quince. */
export const redondo = (n: number) => Math.round(n * 1e4) / 1e4;

/** Excel no admite más de 31 letras, estos signos ni dos hojas con el mismo nombre. */
export function nombresDeHojas(titulos: string[]): string[] {
  const usados = new Set(["resumen"]);
  return titulos.map((t) => {
    const limpio = t.replace(/[\\/?*[\]:]/g, " ").replace(/^'+|'+$/g, "").replace(/\s+/g, " ").trim() || "Hoja";
    for (let i = 1; ; i++) {
      const fin = i === 1 ? "" : ` (${i})`;
      const n = limpio.slice(0, 31 - fin.length).trim() + fin;
      if (!usados.has(n.toLowerCase())) {
        usados.add(n.toLowerCase());
        return n;
      }
    }
  });
}

/** Una hoja por pieza, con los datos tal como están filtrados, y una de resumen. */
export async function descargarExcel(titulo: string, resumen: [string, string][], hojas: ({ nombre: string } & Tabla)[]): Promise<void> {
  const mod = await import("exceljs");
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const libro = new ExcelJS.Workbook();
  const nombres = nombresDeHojas(hojas.map((h) => h.nombre));
  const portada = libro.addWorksheet("Resumen");
  portada.addRows([...resumen, [], ["Hoja", "Contenido"], ...hojas.map((h, i) => [nombres[i], h.nombre])]);
  portada.getColumn(1).width = 34;
  portada.getColumn(2).width = 70;
  portada.getRow(resumen.length + 2).font = { bold: true };
  hojas.forEach((h, i) => {
    const hoja = libro.addWorksheet(nombres[i], { views: [{ state: "frozen", ySplit: 1 }] });
    hoja.addRow(h.columnas).font = { bold: true };
    hoja.addRows(h.filas.map((f) => f.map((v) => (typeof v === "number" ? redondo(v) : v))));
    h.columnas.forEach((c, k) => {
      hoja.getColumn(k + 1).width = Math.min(45, Math.max(12, c.length + 2, ...h.filas.slice(0, 200).map((f) => (typeof f[k] === "string" ? f[k].length + 2 : 0))));
    });
  });
  const url = URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const archivo = titulo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
  Object.assign(document.createElement("a"), { href: url, download: `${archivo || "tablero"}.xlsx` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
