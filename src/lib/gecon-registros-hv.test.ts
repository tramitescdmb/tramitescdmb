import { describe, expect, it } from "vitest";
import { datosDelRegistro, normalizarDatosRegistro, resumenRegistro, textoTiempo, tiempoDeExperiencia, type DatosRegistro } from "@/lib/gecon-registros-hv";
import { registrosSinDatos } from "@/lib/gecon-registros-hv-casillas";
import { archivosDeCasilla } from "@/lib/gecon-soportes";

const HOY = "2026-12-23";
const ok = (r: ReturnType<typeof normalizarDatosRegistro>) => {
  if ("error" in r) throw new Error(r.error);
  return r.datos;
};

describe("registros de la hoja de vida como en el SIGEP II", () => {
  it("educación formal: pide nivel, institución, título y fecha de grado o en curso", () => {
    expect(normalizarDatosRegistro("educacion_formal", { tipo: "FORMAL", nivel: "PROFESIONAL", institucion: "U", titulo: "" }, HOY)).toEqual({ error: "Escriba el título obtenido." });
    expect(normalizarDatosRegistro("educacion_formal", { tipo: "FORMAL", nivel: "PROFESIONAL", institucion: "U", titulo: "Ing.", fechaGrado: "2027-01-01" }, HOY)).toEqual({
      error: "La fecha de grado no puede ser posterior a hoy.",
    });
    const d = ok(normalizarDatosRegistro("educacion_formal", { tipo: "FORMAL", nivel: "MAESTRIA", institucion: "  Universidad  X ", titulo: "Magíster", enCurso: true, fechaGrado: "2020-01-01" }, HOY));
    expect(d).toEqual({ tipo: "FORMAL", nivel: "MAESTRIA", institucion: "Universidad X", titulo: "Magíster", enCurso: true, fechaGrado: null, codigoInstitucion: null, codigoPrograma: null });
    // Elegido del catálogo del MEN: quedan los códigos; un código que no es número no se guarda.
    const del = ok(normalizarDatosRegistro("educacion_formal", { tipo: "FORMAL", nivel: "PROFESIONAL", institucion: "UIS", titulo: "Ingeniería", fechaGrado: "2007-11-25", codigoInstitucion: "1204", codigoPrograma: "x1" }, HOY));
    expect(del).toMatchObject({ codigoInstitucion: "1204", codigoPrograma: null });
    expect(resumenRegistro(d)).toBe("Magíster · Universidad X · en curso");
  });

  it("no formal: ETDH exige horas; un curso informal no; el tipo debe ser de la casilla", () => {
    expect(normalizarDatosRegistro("educacion_no_formal", { tipo: "FORMAL" }, HOY)).toEqual({ error: "Elija el tipo de registro." });
    expect(normalizarDatosRegistro("educacion_no_formal", { tipo: "ETDH", titulo: "Técnico laboral", institucion: "SENA", fechaFin: "2020-05-01" }, HOY)).toEqual({
      error: "Escriba el número de horas del programa.",
    });
    const c = ok(normalizarDatosRegistro("educacion_no_formal", { tipo: "INFORMAL", titulo: "ISO 27001", institucion: "Certiprof", horas: "", fechaFin: "2025-11-25" }, HOY));
    expect(resumenRegistro(c)).toBe("ISO 27001 · Certiprof · 25/11/2025");
    expect(normalizarDatosRegistro("educacion_no_formal", { tipo: "INFORMAL", titulo: "X", institucion: "Y", fechaFin: "2025-02-30" }, HOY)).toEqual({ error: "Escriba la fecha de finalización." });
  });

  it("experiencia: retiro o trabajo actual, sin retiro antes del ingreso", () => {
    const base = { tipo: "LABORAL", entidad: "CDMB", cargo: "Ingeniero", fechaIngreso: "2024-01-10" };
    expect(normalizarDatosRegistro("experiencia", base, HOY)).toEqual({ error: "Escriba la fecha de retiro o marque «Trabajo actual»." });
    expect(normalizarDatosRegistro("experiencia", { ...base, fechaRetiro: "2023-12-31" }, HOY)).toEqual({ error: "La fecha de retiro no puede ser anterior a la de ingreso." });
    const d = ok(normalizarDatosRegistro("experiencia", { ...base, trabajoActual: true }, HOY));
    expect(resumenRegistro(d)).toBe("Ingeniero · CDMB · 10/01/2024 a hoy");
  });

  it("el tiempo de experiencia no cuenta dos veces los periodos que se cruzan", () => {
    const e = (fechaIngreso: string, fechaRetiro: string): DatosRegistro => ({ tipo: "LABORAL", entidad: "E", cargo: "C", fechaIngreso, trabajoActual: false, fechaRetiro });
    const un = tiempoDeExperiencia([e("2020-01-01", "2020-12-31")], HOY);
    expect(un.totalDias).toBe(366);
    const cruzados = tiempoDeExperiencia([e("2020-01-01", "2020-12-31"), e("2020-06-01", "2021-05-31")], HOY);
    expect(cruzados.totalDias).toBe(517);
    expect(tiempoDeExperiencia([e("2020-01-01", "2020-12-31"), e("2020-06-01", "2020-07-01")], HOY).totalDias).toBe(366);
    expect(textoTiempo({ anios: 1, meses: 0, dias: 2, totalDias: 0 })).toBe("1 año, 0 meses y 2 días");
  });

  it("los archivos de antes quedan por completar; con datos se nombran y ordenan como el SIGEP II", () => {
    const req = { nombre: "Educación formal: diplomas o actas de grado", codigoFormato: null };
    const doc = (id: string, datosSoporte: unknown, minuto: number) => ({
      id,
      nombre: req.nombre,
      storagePath: `x/scan${minuto}.pdf`,
      createdAt: new Date(2026, 11, 23, 8, minuto),
      categoria: null,
      requisito: req,
      datosSoporte,
      estadoValidacion: "PENDIENTE",
    });
    const pregrado = { tipo: "FORMAL", nivel: "PROFESIONAL", institucion: "U", titulo: "Ingeniero", enCurso: false, fechaGrado: "2007-11-25" };
    const posgrado = { tipo: "FORMAL", nivel: "ESPECIALIZACION", institucion: "U2", titulo: "Especialista", enCurso: false, fechaGrado: "2026-04-28" };
    const docs = [doc("a", pregrado, 1), doc("b", null, 2), doc("c", posgrado, 3)];
    expect(registrosSinDatos(docs).map((d) => d.id)).toEqual(["b"]);
    expect(datosDelRegistro("experiencia", pregrado)).toBeNull();
    const [formal] = archivosDeCasilla(docs);
    expect(formal!.documentos.map((x) => x.nombre)).toEqual(["Especialista · U2 · grado 28/04/2026", "Ingeniero · U · grado 25/11/2007", "Archivo 3 (sin nombre)"]);
  });
});
