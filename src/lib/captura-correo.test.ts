import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ buildStoragePath: vi.fn(), uploadDocumentoNuevo: vi.fn() }));
vi.mock("@/lib/correspondencia", () => ({ radicarRecibida: vi.fn(), radicarEnviada: vi.fn() }));

const { analizarCorreo, textoPersonas } = await import("@/lib/captura-correo");

const EML = [
  "Message-ID: <ABC123@ejemplo.org>",
  "From: =?UTF-8?Q?Mar=C3=ADa_P=C3=A9rez?= <maria.perez@ejemplo.org>",
  "To: Oficina Central <oficina@entidad.gov>, otra@entidad.gov",
  "Cc: copia@entidad.gov",
  "Date: Fri, 11 Dec 2026 10:15:00 -0500",
  "Subject: =?UTF-8?Q?Solicitud_de_informaci=C3=B3n?=",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="lim"',
  "",
  "--lim",
  "Content-Type: text/plain; charset=UTF-8",
  "",
  "Buenos días, solicito copia del informe.",
  "--lim",
  'Content-Type: application/pdf; name="informe.pdf"',
  'Content-Disposition: attachment; filename="informe.pdf"',
  "Content-Transfer-Encoding: base64",
  "",
  "JVBERi0xLjQK",
  "--lim--",
  "",
].join("\r\n");

describe("analizarCorreo", () => {
  it("extrae remitente, destinatarios, fecha, asunto, texto y adjuntos", async () => {
    const c = await analizarCorreo(Buffer.from(EML));
    expect(c.idMensaje).toBe("abc123@ejemplo.org");
    expect(c.de).toEqual({ nombre: "María Pérez", correo: "maria.perez@ejemplo.org" });
    expect(c.para.map((p) => p.correo)).toEqual(["oficina@entidad.gov", "otra@entidad.gov"]);
    expect(c.cc.map((p) => p.correo)).toEqual(["copia@entidad.gov"]);
    expect(c.fecha?.toISOString()).toBe("2026-12-11T15:15:00.000Z");
    expect(c.asunto).toBe("Solicitud de información");
    expect(c.texto).toContain("solicito copia del informe");
    expect(c.adjuntos).toEqual(["informe.pdf"]);
    expect(textoPersonas(c.para)).toBe("Oficina Central <oficina@entidad.gov>, otra@entidad.gov");
  });

  it("sin Message-ID usa la huella del archivo", async () => {
    const sin = EML.replace(/^Message-ID:.*\r\n/, "");
    const c = await analizarCorreo(Buffer.from(sin));
    expect(c.idMensaje).toBe(`sha256:${c.huella}`);
  });

  it("rechaza lo que no tiene remitente", async () => {
    await expect(analizarCorreo(Buffer.from("Subject: nada\r\n\r\ncuerpo"))).rejects.toThrow(/remitente/);
  });
});
