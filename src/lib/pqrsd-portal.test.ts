import { describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ buildStoragePath: vi.fn(), uploadDocumentoNuevo: vi.fn() }));
vi.mock("@/lib/correspondencia", () => ({ radicarRecibida: vi.fn(), anularComunicacion: vi.fn(), RadicacionRepetidaError: class extends Error {} }));
import { asuntoDeFila, fechaDePortal, leerLibroPortal, terceroDeFila, tipoPqrsdDePortal, urlAdjuntoPermitida } from "./pqrsd-portal";

const ENCABEZADOS = [
  "No de solicitud", "Fecha de creación", "Usuario", "Tipo de solicitud", "Es anonima", "Tipo de persona", "Tipo de documento",
  "Número de identificación", "Género", "Fecha de nacimiento", "País", "Departamento", "Ciudad", "Dirección", "Barrio / Vereda",
  "Teléfono fijo", "Teléfono movil", "Correo electrónico", "Descripción de la solicitud", "Archivo adjunto", "Correo electrónico de respuesta",
  "País de respuesta", "Departamento de respuesta", "Ciudad de respuesta", "Dirección de respuesta", "Barrio / vereda de respuesta",
  "Teléfono fijo de respuesta", "Extensión de respuesta", "Teléfono movil de respuesta", "Estado", "Origen",
];

async function libro(filas: (string | number)[][]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const h = wb.addWorksheet("Peticiones quejas y reclamos");
  h.addRow(["ENTIDAD"]);
  h.addRow(["Reporte PQRDS"]);
  h.addRow(ENCABEZADOS);
  for (const f of filas) h.addRow(f);
  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

function fila(datos: Partial<Record<string, string>>): string[] {
  return ENCABEZADOS.map((e) => datos[e] ?? "");
}

describe("PQRSD del portal web", () => {
  it("lee el libro aunque los encabezados no estén en la primera fila", async () => {
    const r = await leerLibroPortal(
      await libro([
        fila({ "No de solicitud": "PQR2026-0000001-MCD", "Fecha de creación": "15 December 2026 12:57:04", Usuario: "ana@ejemplo.co", "Tipo de solicitud": "Petición", "Es anonima": "SI", "Descripción de la solicitud": "Solicito visita.\nGracias", "Archivo adjunto": "http://entidad.micolombiadigital.gov.co/sites/entidad/content/files/000285/1_a.pdf", Estado: "Abierta" }),
        fila({ "No de solicitud": "" }),
      ])
    );
    expect(r.errores).toEqual([]);
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0].numero).toBe("PQR2026-0000001-MCD");
    expect(r.filas[0].fecha?.toISOString()).toBe("2026-12-15T17:57:04.000Z");
    expect(r.filas[0].anonima).toBe(true);
    expect(r.filas[0].descripcion).toBe("Solicito visita.\nGracias");
  });

  it("rechaza un libro sin las columnas del portal", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("x").addRow(["a", "b"]);
    const r = await leerLibroPortal((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    expect(r.filas).toHaveLength(0);
    expect(r.errores[0]).toMatch(/No de solicitud/);
  });

  it("interpreta las fechas del portal en hora de Colombia", () => {
    expect(fechaDePortal("2026-12-15T12:57:04.9")?.toISOString()).toBe("2026-12-15T17:57:04.000Z");
    expect(fechaDePortal("2026/12/15 10:09:43")?.toISOString()).toBe("2026-12-15T15:09:43.000Z");
    expect(fechaDePortal("sin fecha")).toBeNull();
  });

  it("asigna el término legal por tipo y deja fuera lo que no es PQRSD", () => {
    expect(tipoPqrsdDePortal("Petición")).toBe("PETICION_GENERAL");
    expect(tipoPqrsdDePortal("Solicitud de información")).toBe("PETICION_DOCUMENTOS");
    expect(tipoPqrsdDePortal("Denuncia")).toBe("DENUNCIA");
    expect(tipoPqrsdDePortal("Agenda tu cita")).toBeNull();
  });

  it("solo acepta adjuntos de la plataforma GOV.CO y los pide por https", () => {
    expect(urlAdjuntoPermitida("http://entidad.micolombiadigital.gov.co/sites/x/content/files/1.pdf")?.href).toBe("https://entidad.micolombiadigital.gov.co/sites/x/content/files/1.pdf");
    expect(urlAdjuntoPermitida("https://micolombiadigital.gov.co.evil.com/a.pdf")).toBeNull();
    expect(urlAdjuntoPermitida("http://192.168.7.61/a.pdf")).toBeNull();
    expect(urlAdjuntoPermitida("https://user:p@entidad.micolombiadigital.gov.co/a.pdf")).toBeNull();
    expect(urlAdjuntoPermitida("file:///etc/passwd")).toBeNull();
    // Dominio propio de la entidad: solo el dominio o «www.» y rutas /sites/.
    expect(urlAdjuntoPermitida("https://www.entidad.gov.co/sites/x/content/files/1.pdf")).toBeNull();
    expect(urlAdjuntoPermitida("https://www.entidad.gov.co/sites/x/content/files/1.pdf", ["entidad.gov.co"])?.href).toBe("https://www.entidad.gov.co/sites/x/content/files/1.pdf");
    expect(urlAdjuntoPermitida("https://sgdea.entidad.gov.co/sites/x/1.pdf", ["entidad.gov.co"])).toBeNull();
    expect(urlAdjuntoPermitida("https://www.entidad.gov.co/api/otra", ["entidad.gov.co"])).toBeNull();
  });

  it("arma el peticionario con lo que trae el portal", () => {
    const base = { numero: "PQR1", fecha: null, usuario: "", tipo: "Petición", anonima: true, tipoPersona: "", tipoDocumento: "", identificacion: "", pais: "", departamento: "", ciudad: "", direccion: "", barrio: "", telefono: "", celular: "", correo: "", descripcion: "", adjunto: "", correoRespuesta: "", departamentoRespuesta: "", ciudadRespuesta: "", direccionRespuesta: "", telefonoRespuesta: "", celularRespuesta: "", estado: "Abierta", origen: "PQRDS" };
    expect(terceroDeFila(base).nombre).toBe("Anónimo");
    const conCorreo = terceroDeFila({ ...base, usuario: "ana@ejemplo.co", correoRespuesta: "ana@ejemplo.co" });
    expect(conCorreo).toMatchObject({ nombre: "ana@ejemplo.co", email: "ana@ejemplo.co", identificacion: null });
    const natural = terceroDeFila({ ...base, usuario: "Ana Pérez", tipoPersona: "Persona natural", tipoDocumento: "Cédula de ciudadanía", identificacion: "123", correo: "ana@ejemplo.co", ciudad: "Girón" });
    expect(natural).toMatchObject({ tipo: "NATURAL", tipoIdentificacion: "CC", identificacion: "123", nombre: "Ana Pérez", municipio: "Girón" });
    expect(asuntoDeFila({ ...base, descripcion: "\n  Primera línea\nsegunda" })).toBe("Petición PQR1 — Primera línea");
  });
});
