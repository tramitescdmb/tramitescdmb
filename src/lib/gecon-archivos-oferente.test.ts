import { describe, expect, it } from "vitest";
import {
  ARCHIVOS_OFERENTE,
  archivoDeRanura,
  archivoOferentePorNombre,
  cedulaDelZip,
  instruccionesParaOferente,
  normalizarNombreArchivo,
  soloDigitos,
} from "@/lib/gecon-archivos-oferente";
import { RANURAS_SOLICITUD, requisitoCatalogoDe } from "@/lib/gecon-solicitud";
import { REQUISITOS_CPS } from "@/lib/gecon-catalogo-cps";

describe("GECON · nombres fijos de los archivos del oferente", () => {
  it("cada casilla del oferente tiene un único nombre de archivo, y cada nombre una casilla del oferente", () => {
    const delOferente = RANURAS_SOLICITUD.filter((r) => r.delOferente).map((r) => r.clave);
    expect(ARCHIVOS_OFERENTE.map((a) => a.ranura).sort()).toEqual([...delOferente].sort());
    expect(new Set(ARCHIVOS_OFERENTE.map((a) => a.codigo)).size).toBe(ARCHIVOS_OFERENTE.length);
    for (const a of ARCHIVOS_OFERENTE) expect(a.archivo.startsWith(`${a.codigo}_`)).toBe(true);
  });

  it("sigue la numeración de la lista DOCUMENTOS CPS (el 16 es el usuario de SECOP II, no un archivo)", () => {
    expect(ARCHIVOS_OFERENTE.map((a) => a.codigo)).toEqual([
      "01", "02", "03", "03A", "03B", "03C", "03D", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13", "14", "15", "17", "18", "19", "20",
    ]);
    expect(archivoDeRanura("educacion_formal")).toBe("03A_EDUCACION_FORMAL.pdf");
    expect(archivoDeRanura("rt")).toBeNull();
  });

  it("las casillas nuevas (antecedentes y libreta militar) quedan asociadas a requisitos que existen en el catálogo", () => {
    const nombres = new Set(REQUISITOS_CPS.map((r) => r.nombre));
    for (const clave of ["antecedentes_fiscales", "antecedentes_disciplinarios", "antecedentes_judiciales", "rnmc", "antecedentes_profesion", "libreta_militar"]) {
      const r = RANURAS_SOLICITUD.find((x) => x.clave === clave)!;
      expect(r.delOferente).toBe(true);
      expect(nombres.has(requisitoCatalogoDe(r).nombre!)).toBe(true);
    }
    expect(RANURAS_SOLICITUD.find((x) => x.clave === "antecedentes_profesion")!.obligatoria).toBe("siempre");
    expect(RANURAS_SOLICITUD.find((x) => x.clave === "delitos_sexuales")!.obligatoria).toBe("siempre");
    expect(archivoOferentePorNombre("20_INHABILIDADES_DELITOS_SEXUALES.pdf")?.ranura).toBe("delitos_sexuales");
    expect(RANURAS_SOLICITUD.find((x) => x.clave === "libreta_militar")!.obligatoria).toBe("si-aplica");
    expect(RANURAS_SOLICITUD.find((x) => x.clave === "rnmc")!.obligatoria).toBe("siempre");
  });

  it("reconoce la casilla por el código, aunque cambien mayúsculas, separadores, tildes o falte el cero", () => {
    expect(archivoOferentePorNombre("03A_EDUCACION_FORMAL.pdf")?.ranura).toBe("educacion_formal");
    expect(archivoOferentePorNombre("3a educación formal.PDF")?.ranura).toBe("educacion_formal");
    expect(archivoOferentePorNombre("03A_EDUCACION_FORMAL_2.pdf")?.ranura).toBe("educacion_formal");
    expect(archivoOferentePorNombre("CC1098765432/04-antecedentes fiscales.pdf")?.ranura).toBe("antecedentes_fiscales");
    expect(archivoOferentePorNombre("10_DOCUMENTO_IDENTIDAD.pdf")?.ranura).toBe("identidad");
    expect(archivoOferentePorNombre("1_hoja de vida sigep.pdf")?.ranura).toBe("sigep");
    expect(archivoOferentePorNombre("03_HOJA_DE_VIDA.pdf")?.ranura).toBe("soportes");
    expect(archivoOferentePorNombre("19.pdf")?.ranura).toBe("informe");
  });

  it("sin código, reconoce el nombre completo; si no, deja la casilla para que la elija la Unidad Gestora", () => {
    expect(archivoOferentePorNombre("RUT.pdf")?.ranura).toBe("rut");
    expect(archivoOferentePorNombre("redam_2.pdf")?.ranura).toBe("redam");
    expect(archivoOferentePorNombre("certificacion bancaria.pdf")?.ranura).toBe("bancaria");
    expect(archivoOferentePorNombre("16_USUARIO_SECOP.pdf")).toBeNull();
    expect(archivoOferentePorNombre("03E_OTRO.pdf")).toBeNull();
    expect(archivoOferentePorNombre("2023_diploma.pdf")).toBeNull();
    expect(archivoOferentePorNombre("escaneado001.pdf")).toBeNull();
  });

  it("normaliza nombres de archivo", () => {
    expect(normalizarNombreArchivo("carpeta\\Declaración  bienes-rentas.pdf")).toBe("DECLARACION_BIENES_RENTAS");
  });

  it("lee la cédula del nombre del ZIP para avisar si es de otra persona", () => {
    expect(cedulaDelZip("CC1098765432.zip")).toBe("1098765432");
    expect(cedulaDelZip("cc 1098765432.zip")).toBe("1098765432");
    expect(cedulaDelZip("C.C. 1.098.765.432.zip")).toBe("1098765432");
    expect(cedulaDelZip("documentos.zip")).toBeNull();
    expect(soloDigitos("1.098.765.432")).toBe("1098765432");
  });

  it("las instrucciones para el oferente traen todos los nombres y el del ZIP", () => {
    const texto = instruccionesParaOferente();
    for (const a of ARCHIVOS_OFERENTE) expect(texto).toContain(`${a.archivo}.pdf`);
    expect(texto).toContain("CC1098765432.zip");
    expect(texto).toContain("SECOP II");
  });
});
