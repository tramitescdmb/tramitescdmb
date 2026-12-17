import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ buildStoragePath: vi.fn(), uploadDocumentoNuevo: vi.fn() }));
vi.mock("@/lib/correspondencia", () => ({ radicarRecibida: vi.fn(), anularComunicacion: vi.fn(), RadicacionRepetidaError: class extends Error {} }));

import { diasConector, filaDesdePortal, marcadorConector, origenConectorPermitido, programaConector } from "./pqrsd-portal-conector";

describe("conector del portal de PQRSD", () => {
  it("convierte la ficha del portal en una fila del libro", () => {
    const f = filaDesdePortal({
      complaintFormID: 1291,
      trackingID: "PQR2026-0000294-MCD",
      date: "2026-12-15T12:57:04.9",
      complaintFormTypeName: "Petición",
      anonymous: false,
      firstName: "Ana",
      firstSurName: "Pérez",
      identification: "123",
      email: "ana@ejemplo.co",
      cityName: "Girón",
      description: "Solicito visita.\nGracias",
      filePath: "http://entidad.micolombiadigital.gov.co/sites/x/content/files/1_a.pdf",
      status: 1,
    });
    expect(f).toMatchObject({
      numero: "PQR2026-0000294-MCD",
      tipo: "Petición",
      usuario: "Ana Pérez",
      identificacion: "123",
      correo: "ana@ejemplo.co",
      ciudad: "Girón",
      descripcion: "Solicito visita.\nGracias",
      adjunto: "http://entidad.micolombiadigital.gov.co/sites/x/content/files/1_a.pdf",
      estado: "Abierta",
      anonima: false,
    });
    expect(f?.fecha?.toISOString()).toBe("2026-12-15T17:57:04.000Z");
  });

  it("toma el tipo por su identificador, el adjunto de la lista de archivos y el texto sin HTML", () => {
    const f = filaDesdePortal({ trackingID: "PQR1", complaintFormTypeID: 3, descriptionHtml: "Hola<br />mundo &amp; más", files: [{ name: "a.pdf", filePath: "https://x.micolombiadigital.gov.co/a.pdf" }] }, { "3": "Denuncia" });
    expect(f).toMatchObject({ tipo: "Denuncia", descripcion: "Hola\nmundo & más", adjunto: "https://x.micolombiadigital.gov.co/a.pdf" });
  });

  it("descarta lo que no trae número del portal", () => {
    expect(filaDesdePortal({ description: "x" })).toBeNull();
  });

  it("solo acepta envíos por https desde el dominio de la entidad", () => {
    expect(origenConectorPermitido("https://www.entidad.gov.co", "sic.entidad.gov.co")).toBe(true);
    expect(origenConectorPermitido("https://entidad.gov.co", "sic.entidad.gov.co")).toBe(true);
    expect(origenConectorPermitido("http://www.entidad.gov.co", "sic.entidad.gov.co")).toBe(false);
    expect(origenConectorPermitido("https://otra.gov.co", "sic.entidad.gov.co")).toBe(false);
    expect(origenConectorPermitido("https://www.entidad.gov.co.evil.com", "sic.entidad.gov.co")).toBe(false);
    expect(origenConectorPermitido("https://sic.entidad.gov.co", "sic.entidad.gov.co")).toBe(false);
    expect(origenConectorPermitido("https://www.gov.co", "entidad.gov.co")).toBe(false);
    expect(origenConectorPermitido("https://192.168.7.61", "192.168.7.61")).toBe(false);
    expect(origenConectorPermitido(null, "sic.entidad.gov.co")).toBe(false);
  });

  it("arma el marcador y un programa que no envía la clave del portal al SGDEA", () => {
    expect(marcadorConector("https://sic.entidad.gov.co")).toMatch(/^javascript:/);
    const js = programaConector("https://sic.entidad.gov.co");
    expect(() => new Function(js)).not.toThrow();
    expect(js).toContain("https://sic.entidad.gov.co/api/sgdea/pqrsd-portal/conector");
    expect(js).not.toMatch(/body:JSON\.stringify\([^)]*clave/);
  });

  it("lee todo el histórico con dias=0 y 60 días por defecto", () => {
    expect(diasConector(null)).toBe(60);
    expect(diasConector("")).toBe(60);
    expect(diasConector("abc")).toBe(60);
    expect(diasConector("-5")).toBe(60);
    expect(diasConector("0")).toBe(0);
    expect(diasConector("99999")).toBe(3650);
    const todas = programaConector("https://sic.entidad.gov.co", 0);
    expect(() => new Function(todas)).not.toThrow();
    expect(todas).toContain('"dias":0');
    expect(marcadorConector("https://sic.entidad.gov.co", 0)).toContain("conector?dias=0");
    expect(() => new Function(marcadorConector("https://sic.entidad.gov.co", 0).slice("javascript:".length))).not.toThrow();
  });
});
