import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { sha256 } from "./hash-archivo";
import { metadatosPdf } from "./metadatos-pdf";
import { estamparFirmaGecon, estamparRotulo, type FirmaRotuloPdf } from "./pdf-rotulado";
import { csvEnTexto, leerSello, radicadoEnTexto, type HuellasCopia } from "./sello-copia";
import { estadoCopia } from "./sello-copia-servidor";
import { extraerTextoPdf } from "./texto-pdf";

const ID = "cmue2rycs0003kz04ze47iuhb";
const CSV = "G-CMUE2-RYCS0-003KZ-04ZE4-7IUHB";
const firmante = {
  nombre: "Persona de Prueba", cedulaONit: null, denominacionEmpleo: null, denominacionComplemento: null, sexo: null,
  dependencia: null, fechaHora: "15 de octubre de 2026, 10:00 a. m.", hash: "a".repeat(64), cargo: "Contratista",
} satisfies FirmaRotuloPdf;

let raiz: string;
let original: Uint8Array;
let doc: { codigo: string; hashArchivo: string };

const datos = (hashArchivo: string) => ({
  numeroExpediente: "CDMB-CTO-2026-000039",
  baseUrl: "https://sic.example",
  metadatos: metadatosPdf({ tipo: "G", id: ID, baseUrl: "https://sic.example", documento: "Acta", referencia: "CDMB-CTO-2026-000039", hashArchivo }),
});

/** Lo mismo que calcula el navegador en leer-pdf-firmado.ts. */
function huellas(archivo: Uint8Array): HuellasCopia {
  const sello = leerSello(new Uint8Array(archivo));
  return {
    huella: sha256(Buffer.from(archivo)),
    sello: sello ? { huellaCuerpo: sha256(Buffer.from(sello.cuerpo)), codigo: sello.codigo } : undefined,
  };
}

beforeAll(async () => {
  process.env.SESSION_SECRET ||= "secreto-de-prueba";
  raiz = mkdtempSync(path.join(tmpdir(), "almacen-"));
  process.env.ALMACEN_LOCAL_DIR = raiz;
  const pdf = await PDFDocument.create();
  pdf.addPage();
  original = await pdf.save();
  doc = { codigo: CSV, hashArchivo: sha256(Buffer.from(original)) };
});

describe("validar la copia firmada que se descarga", () => {
  it("la copia descargada no tiene la huella del original, pero se reconoce por su sello", async () => {
    const copia = await estamparFirmaGecon(original, datos(doc.hashArchivo), [firmante]);
    expect(sha256(Buffer.from(copia))).not.toBe(doc.hashArchivo);
    expect(leerSello(new Uint8Array(copia))?.csv).toBe(CSV);
    expect(await estadoCopia(doc, huellas(copia))).toBe("COPIA_OFICIAL");
    expect(await estadoCopia(doc, huellas(original))).toBe("ORIGINAL");
  });

  it("la correspondencia firmada también lleva sello; sin firmas no", async () => {
    const rotulo = { radicado: "CDMB-E-2026-000001", tipoEtiqueta: "Enviada", fechaRadicacion: "hoy", dependencia: null, folios: 1, serieCodigo: null, ...datos(doc.hashArchivo) };
    expect(leerSello(new Uint8Array(await estamparRotulo(original, rotulo, [firmante])))?.csv).toBe(CSV);
    expect(leerSello(new Uint8Array(await estamparRotulo(original, rotulo, [])))).toBeNull();
  });

  it("rechaza la copia modificada, resellada con otro código o de otro documento", async () => {
    const copia = await estamparFirmaGecon(original, datos(doc.hashArchivo), [firmante]);
    const alterada = new Uint8Array(copia);
    alterada[200]! ^= 1;
    expect(await estadoCopia(doc, huellas(alterada))).toBe("NO_COINCIDE");
    expect(await estadoCopia(doc, huellas(Buffer.concat([copia, Buffer.from("extra")])))).toBe("NO_COINCIDE");
    expect(await estadoCopia({ codigo: "G-CMUE2-RYCS0-003KZ-04ZE4-7IUHC", hashArchivo: null }, huellas(copia))).toBe("NO_COINCIDE");
  });

  it("reconoce una copia anterior al sello mientras siga guardada", async () => {
    const antigua = Buffer.from("%PDF-1.7 copia sin sello");
    expect(await estadoCopia(doc, huellas(antigua))).toBe("NO_COINCIDE");
    const carpeta = path.join(raiz, "documentos/derivados/gecon", ID);
    mkdirSync(carpeta, { recursive: true });
    writeFileSync(path.join(carpeta, "abc-acta-firmado.pdf"), antigua);
    expect(await estadoCopia(doc, huellas(antigua))).toBe("COPIA_OFICIAL");
  });

  it("el PDF sellado se abre y su texto trae un solo CSV", async () => {
    const copia = await estamparFirmaGecon(original, datos(doc.hashArchivo), [firmante]);
    expect((await PDFDocument.load(copia)).getPageCount()).toBe(2);
    expect(csvEnTexto((await extraerTextoPdf(copia)) ?? "")).toEqual([CSV]);
  });

  it("lee el radicado de un memorando", () => {
    expect(radicadoEnTexto("Memorando 054 · Radicado CDMB-I-2026-000123 · Página 1")).toBe("CDMB-I-2026-000123");
    expect(radicadoEnTexto("sin datos")).toBeNull();
  });
});
