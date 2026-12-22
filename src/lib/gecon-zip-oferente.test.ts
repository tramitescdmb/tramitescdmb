import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { esPdf, leerZipOferente } from "@/lib/gecon-zip-oferente";

const pdf = (texto: string) => `%PDF-1.4\n% ${texto}\n%%EOF\n`;

async function zipCon(archivos: Record<string, string>): Promise<Blob> {
  const z = new JSZip();
  for (const [ruta, contenido] of Object.entries(archivos)) z.file(ruta, contenido);
  return new Blob([await z.generateAsync({ type: "arraybuffer" })]);
}

const TODAS = ["sigep", "bienes", "soportes", "educacion_formal", "rut", "redam", "antecedentes_fiscales", "libreta_militar"];

describe("GECON · lectura del ZIP del oferente", () => {
  it("propone la casilla de cada PDF por su nombre y los ordena", async () => {
    const zip = await zipCon({
      "CC1098765432/11_RUT.pdf": pdf("rut"),
      "CC1098765432/03A_EDUCACION_FORMAL_1.pdf": pdf("pregrado"),
      "CC1098765432/03A_EDUCACION_FORMAL_2.pdf": pdf("maestría"),
      "CC1098765432/01_HOJA_DE_VIDA_SIGEP.pdf": pdf("sigep"),
      "CC1098765432/04_ANTECEDENTES_FISCALES.pdf": pdf("fiscales"),
    });
    const { archivos, ignorados } = await leerZipOferente(zip, TODAS);
    expect(ignorados).toEqual([]);
    expect(archivos.map((a) => [a.nombre, a.ranura])).toEqual([
      ["01_HOJA_DE_VIDA_SIGEP.pdf", "sigep"],
      ["03A_EDUCACION_FORMAL_1.pdf", "educacion_formal"],
      ["03A_EDUCACION_FORMAL_2.pdf", "educacion_formal"],
      ["04_ANTECEDENTES_FISCALES.pdf", "antecedentes_fiscales"],
      ["11_RUT.pdf", "rut"],
    ]);
    expect(archivos[0]!.archivo.type).toBe("application/pdf");
    expect(archivos[0]!.huella).toMatch(/^[0-9a-f]{64}$/);
  });

  it("solo carga PDF de verdad y calla los archivos del sistema", async () => {
    const zip = await zipCon({
      "__MACOSX/._11_RUT.pdf": "x",
      ".DS_Store": "x",
      "Thumbs.db": "x",
      "~$hoja.docx": "x",
      "03_HOJA_DE_VIDA.docx": "PK no es pdf",
      "17_REDAM.pdf": "<html>página guardada</html>",
      "02 declaracion bienes.PDF": pdf("bienes"),
    });
    const { archivos, ignorados } = await leerZipOferente(zip, TODAS);
    expect(archivos.map((a) => [a.nombre, a.ranura])).toEqual([["02 declaracion bienes.PDF", "bienes"]]);
    expect(ignorados).toEqual([
      { nombre: "03_HOJA_DE_VIDA.docx", motivo: "no es un PDF" },
      { nombre: "17_REDAM.pdf", motivo: "no es un PDF" },
    ]);
  });

  it("un archivo repetido o sin nombre conocido queda sin casilla, y no propone casillas que el usuario no puede cargar", async () => {
    const zip = await zipCon({
      "11_RUT.pdf": pdf("rut"),
      "rut copia.pdf": pdf("rut"),
      "escaneo001.pdf": pdf("otro"),
      "18_CERTIFICACION_BANCARIA.pdf": pdf("banco"),
    });
    const { archivos } = await leerZipOferente(zip, TODAS);
    const por = Object.fromEntries(archivos.map((a) => [a.nombre, a]));
    expect(por["11_RUT.pdf"]!.ranura).toBe("rut");
    expect(por["rut copia.pdf"]!.repetidoDe).toBe("11_RUT.pdf");
    expect(por["rut copia.pdf"]!.ranura).toBe("");
    expect(por["escaneo001.pdf"]!.ranura).toBe("");
    expect(por["18_CERTIFICACION_BANCARIA.pdf"]!.sugerida).toBeNull();
  });

  it("reconoce la firma de un PDF aunque traiga bytes antes", async () => {
    expect(await esPdf(new Blob(["\r\n%PDF-1.7"]))).toBe(true);
    expect(await esPdf(new Blob(["%PD"]))).toBe(false);
  });

  it("un archivo que no es ZIP falla al abrirse", async () => {
    await expect(leerZipOferente(new Blob(["no soy un zip"]), TODAS)).rejects.toThrow();
  });
});

describe("GECON · tamaño de los archivos del ZIP", () => {
  it("muestra KB por debajo de un mega", async () => {
    const { megas } = await import("@/lib/gecon-zip-oferente");
    expect(megas(500)).toBe("1 KB");
    expect(megas(850 * 1024)).toBe("850 KB");
    expect(megas(1.4 * 1024 * 1024)).toBe("1,4 MB");
  });
});
