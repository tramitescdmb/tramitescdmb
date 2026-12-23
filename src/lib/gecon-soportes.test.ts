import { describe, expect, it } from "vitest";
import { archivosDeCasilla, agruparSoportes, componerNombreSoporte, faltaNombre, faltantesDeNombre, nombreDelArchivo, nombrePropio, organizarDocumentos, tipoDeSoporte } from "./gecon-soportes";
import { ranuraPorClave, requisitoCatalogoDe } from "./gecon-solicitud";

const NO_FORMAL = ranuraPorClave("educacion_no_formal")!.nombre;
let n = 0;
function doc(clave: string, archivo: string, nombre?: string) {
  const c = requisitoCatalogoDe(ranuraPorClave(clave)!);
  const requisito = { nombre: c.nombre ?? clave, codigoFormato: c.codigoFormato ?? null, orden: 0, etapa: "PRECONTRACTUAL" as const, causalContratacionDirecta: null };
  n += 1;
  return { id: `d${n}`, nombre: nombre ?? requisito.nombre, storagePath: `Gecon/2026/ps/c1/precontractual/${archivo}`, createdAt: new Date(2026, 0, 1, 0, n), requisito };
}

describe("nombreDelArchivo", () => {
  it.each([
    ["_subidas/x/1731600000000-Curso_de_Excel_avanzado.pdf", "Curso de Excel avanzado"],
    ["a/03B_EDUCACION_NO_FORMAL_Diplomado_gestion_ambiental.pdf", "Diplomado gestión ambiental"],
    ["a/03A_EDUCACION_FORMAL_ESPECIALIZACION_EN_DERECHO.pdf", "Especialización en derecho"],
    ["a/Tecnico_laboral_SENA.pdf", "Técnico laboral SENA"],
  ])("%s", (ruta, esperado) => expect(nombreDelArchivo(ruta)).toBe(esperado));

  it.each(["a/03B_EDUCACION_NO_FORMAL_2.pdf", "a/03B_EDUCACION_NO_FORMAL.pdf", "a/scan0001.pdf", "a/CamScanner_12-03-2025_10_22.pdf", "a/IMG_20250101_WA0003.jpg", `a/${"1".repeat(90)}x.pdf`])(
    "%s no dice qué documento es",
    (ruta) => expect(nombreDelArchivo(ruta)).toBeNull()
  );
});

describe("tipoDeSoporte", () => {
  it.each([
    ["educacion_formal", "Abogada", "FORMAL"],
    ["educacion_formal", "Técnico laboral en sistemas", "ETDH"],
    ["educacion_no_formal", "Diplomado en contratación", "INFORMAL"],
    ["educacion_no_formal", "Técnico laboral en sistemas", "ETDH"],
    ["educacion_no_formal", "Certificado TOEFL", "INFORMAL"],
    ["educacion_no_formal", "Excel", "NO_FORMAL_POR_IDENTIFICAR"],
    ["educacion_no_formal", null, "NO_FORMAL_POR_IDENTIFICAR"],
    ["experiencia", "Alcaldía de Girón", "EXPERIENCIA"],
    ["experiencia", "Docente UIS", "EXPERIENCIA"],
    ["idiomas", "Certificado TOEFL", "IDIOMAS"],
    ["rut", "Curso", null],
  ])("%s · %s", (clave, nombre, tipo) => expect(tipoDeSoporte(clave, nombre)).toBe(tipo));
});

describe("agrupación de los documentos", () => {
  it("el nombre que puso una persona manda sobre el del archivo", () => {
    expect(nombrePropio(doc("educacion_no_formal", "scan1.pdf", "Curso de SIG"))).toBe("Curso de SIG");
    expect(nombrePropio(doc("educacion_no_formal", "Curso_SIG.pdf"))).toBe("Curso SIG");
  });

  it("los soportes van en el orden del SIGEP II, los títulos del más alto al más bajo, y no se pierde ninguno", () => {
    const docs = [
      doc("experiencia", "Contrato_CDMB_2024.pdf"),
      doc("educacion_no_formal", "03B_EDUCACION_NO_FORMAL_1.pdf"),
      doc("educacion_no_formal", "Curso_Excel.pdf"),
      doc("educacion_formal", "Bachiller.pdf"),
      doc("educacion_formal", "Tecnico_profesional_en_obras.pdf"),
      doc("educacion_formal", "Maestria_en_derecho.pdf"),
      doc("educacion_formal", "Ingeniero_civil.pdf"),
    ];
    const g = agruparSoportes(docs);
    expect(g.map((x) => x.clave)).toEqual(["FORMAL", "INFORMAL", "NO_FORMAL_POR_IDENTIFICAR", "EXPERIENCIA"]);
    expect(g[0]!.documentos.map((d) => d.nombre)).toEqual(["Maestría en derecho", "Ingeniero civil", "Técnico profesional en obras", "Bachiller"]);
    expect(g[2]!.documentos[0]).toMatchObject({ nombre: "Archivo 1 (sin nombre)", sinNombre: true });
    expect(g.flatMap((x) => x.documentos)).toHaveLength(docs.length);
  });

  it("el panel deja suelto lo único de su casilla y no repite el nombre de la casilla", () => {
    const docs = [doc("rut", "RUT.pdf"), doc("medico", "a.pdf"), doc("medico", "Examen_de_visiometria.pdf"), ...Array.from({ length: 10 }, (_, i) => doc("educacion_no_formal", `Curso_${i}_SIG.pdf`))];
    const { sueltos, grupos } = organizarDocumentos(docs);
    expect(sueltos.map((d) => d.id)).toEqual([docs[0]!.id]);
    expect(grupos.map((g) => g.documentos.length)).toEqual([2, 10]);
    expect(grupos[1]!.documentos.some((d) => d.nombre === NO_FORMAL)).toBe(false);
  });

  it("una casilla que no es de estudios lista sus archivos por orden de carga", () => {
    const g = archivosDeCasilla([doc("salud", "EPS_Sanitas.pdf"), doc("salud", "scan.pdf")]);
    expect(g).toHaveLength(1);
    expect(g[0]!.documentos.map((d) => d.nombre)).toEqual(["EPS Sanitas", "Archivo 2 (sin nombre)"]);
    expect(archivosDeCasilla([])).toEqual([]);
  });
});

describe("nombre obligatorio de los soportes de educación", () => {
  it.each([
    ["educacion_formal", "scan1.pdf", true],
    ["educacion_formal", "Diploma.pdf", true],
    ["educacion_formal", "Ingeniero_civil.pdf", false],
    ["educacion_no_formal", "Curso.pdf", true],
    ["educacion_no_formal", "Excel.pdf", true],
    ["educacion_no_formal", "Curso_Excel.pdf", false],
    ["experiencia", "scan1.pdf", false],
    ["rut", "scan1.pdf", false],
  ])("%s · %s", (clave, archivo, falta) => expect(faltaNombre(doc(clave, archivo))).toBe(falta));

  it("el nombre compuesto deja el documento identificado y en su grupo", () => {
    for (const [clase, tipo] of [["Curso", "INFORMAL"], ["Diplomado", "INFORMAL"], ["Seminario", "INFORMAL"], ["Taller", "INFORMAL"], ["Técnico laboral", "ETDH"], ["Conocimientos académicos", "ETDH"]] as const) {
      const d = doc("educacion_no_formal", "scan1.pdf", componerNombreSoporte("educacion_no_formal", clase, "Sistemas"));
      expect(faltaNombre(d), clase).toBe(false);
      expect(agruparSoportes([d])[0]!.clave, clase).toBe(tipo);
    }
    expect(componerNombreSoporte("educacion_no_formal", "Curso", " Curso  de Excel ")).toBe("Curso de Excel");
    expect(componerNombreSoporte("educacion_formal", "Profesional", "Ingeniería civil")).toBe("Profesional: Ingeniería civil");
  });

  it("no acepta un nombre que no dice nada ni una clase de otra casilla", () => {
    for (const malo of ["", "ab", "curso", "documento 2", "1234", "a".repeat(151)]) expect(() => componerNombreSoporte("educacion_no_formal", "Curso", malo), malo).toThrow();
    expect(() => componerNombreSoporte("educacion_formal", "Curso", "Excel")).toThrow();
  });

  it("la solicitud dice cuántos faltan por nombrar", () => {
    expect(faltantesDeNombre([doc("educacion_formal", "Abogada.pdf")])).toEqual([]);
    expect(faltantesDeNombre([doc("educacion_formal", "1.pdf"), doc("educacion_no_formal", "2.pdf")])[0]).toContain("2 archivos");
  });
});
