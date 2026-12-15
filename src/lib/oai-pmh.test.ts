import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import {
  crearToken,
  erroresXml,
  escaparXml,
  fechaOai,
  identificadorOai,
  leerFechaOai,
  leerToken,
  metadatosDublinCore,
  numeroDeIdentificador,
  registroXml,
  setSpecDe,
  sobreOai,
  validarSolicitudOai,
  type RegistroOai,
} from "./oai-pmh";
import { leerIdCmis, propiedadesDocumento, propiedadesExpediente } from "./cmis";

const REGISTRO: RegistroOai = {
  numero: "EXP-2026-0001",
  asunto: "Concesión <de aguas> & vertimientos",
  descripcion: null,
  fechaApertura: new Date("2026-03-02T15:00:00Z"),
  fechaCierre: null,
  actualizadoEn: new Date("2026-03-05T10:20:30.456Z"),
  dependenciaCodigo: "SEC 01",
  dependenciaNombre: "Secretaría General",
  serie: "Actas",
  palabrasClave: ["agua", "permiso"],
  estado: "ABIERTO",
};

describe("OAI-PMH", () => {
  it("escapa XML y quita caracteres de control", () => {
    expect(escaparXml('a<b>&"c\u0001')).toBe("a&lt;b&gt;&amp;&quot;c");
  });
  it("fechas en segundos y conjuntos válidos", () => {
    expect(fechaOai(new Date("2026-03-05T10:20:30.456Z"))).toBe("2026-03-05T10:20:30Z");
    expect(setSpecDe("SEC 01/a")).toBe("SEC_01_a");
  });
  it("identificadores", () => {
    expect(identificadorOai("sgdea.local", "EXP-1")).toBe("oai:sgdea.local:EXP-1");
    expect(numeroDeIdentificador("oai:sgdea.local:EXP-1", "sgdea.local")).toBe("EXP-1");
    expect(numeroDeIdentificador("oai:otro:EXP-1", "sgdea.local")).toBeNull();
  });
  it("lee fechas con las dos granularidades", () => {
    expect(leerFechaOai("2026-03-05", false)?.toISOString()).toBe("2026-03-05T00:00:00.000Z");
    expect(leerFechaOai("2026-03-05", true)?.toISOString()).toBe("2026-03-05T23:59:59.000Z");
    expect(leerFechaOai("2026-03-05T10:00:00Z", false)?.toISOString()).toBe("2026-03-05T10:00:00.000Z");
    expect(leerFechaOai("05/03/2026", false)).toBeNull();
    expect(leerFechaOai("2026-13-45", false)).toBeNull();
  });
  it("el token de continuación se recupera y rechaza basura", () => {
    const t = crearToken(50, { desde: "2026-01-01T00:00:00.000Z", hasta: null, conjunto: "A" });
    expect(leerToken(t)).toEqual({ o: 50, d: "2026-01-01T00:00:00.000Z", h: null, s: "A" });
    expect(leerToken("%%%")).toBeNull();
    expect(leerToken(Buffer.from('{"o":-1}').toString("base64url"))).toBeNull();
  });
  it("valida verbos y argumentos como el protocolo", () => {
    expect(validarSolicitudOai({}, [])[0].codigo).toBe("badVerb");
    expect(validarSolicitudOai({ verb: "Otro" }, [])[0].codigo).toBe("badVerb");
    expect(validarSolicitudOai({ verb: "Identify" }, [])).toEqual([]);
    expect(validarSolicitudOai({ verb: "Identify", x: "1" }, [])[0].codigo).toBe("badArgument");
    expect(validarSolicitudOai({ verb: "ListRecords" }, [])[0].codigo).toBe("badArgument");
    expect(validarSolicitudOai({ verb: "ListRecords", metadataPrefix: "oai_dc" }, [])).toEqual([]);
    expect(validarSolicitudOai({ verb: "ListRecords", resumptionToken: "t" }, [])).toEqual([]);
    expect(validarSolicitudOai({ verb: "ListRecords", resumptionToken: "t", set: "A" }, [])[0].codigo).toBe("badArgument");
    expect(validarSolicitudOai({ verb: "GetRecord", identifier: "x" }, [])[0].codigo).toBe("badArgument");
    expect(validarSolicitudOai({ verb: "Identify" }, ["verb"])[0].codigo).toBe("badArgument");
  });
  it("arma el registro en Dublin Core sin calificar", () => {
    const xml = registroXml(REGISTRO, "sgdea.local");
    expect(xml).toContain("<identifier>oai:sgdea.local:EXP-2026-0001</identifier>");
    expect(xml).toContain("<datestamp>2026-03-05T10:20:30Z</datestamp>");
    expect(xml).toContain("<setSpec>SEC_01</setSpec>");
    expect(xml).toContain("<dc:title>Concesión &lt;de aguas&gt; &amp; vertimientos</dc:title>");
    expect(xml).toContain("<dc:subject>Actas</dc:subject><dc:subject>agua</dc:subject>");
    expect(xml).toContain("<dc:date>2026-03-02</dc:date>");
    expect(xml).not.toContain("<dc:description>");
    expect(metadatosDublinCore(REGISTRO, "R")).toContain("<dc:publisher>R</dc:publisher>");
  });
  it("el sobre repite la solicitud y los errores llevan su código", () => {
    const xml = sobreOai("https://x/api/oai", "GetRecord", { identifier: "a&b" }, erroresXml([{ codigo: "idDoesNotExist", mensaje: "No" }]), new Date("2026-01-01T00:00:00Z"));
    expect(xml).toContain('<request verb="GetRecord" identifier="a&amp;b">https://x/api/oai</request>');
    expect(xml).toContain('<error code="idDoesNotExist">No</error>');
    expect(xml).toContain("<responseDate>2026-01-01T00:00:00Z</responseDate>");
  });
});

describe("CMIS", () => {
  it("lee identificadores de objeto", () => {
    expect(leerIdCmis("root")).toEqual({ tipo: "raiz" });
    expect(leerIdCmis("exp:abc12345")).toEqual({ tipo: "exp", id: "abc12345" });
    expect(leerIdCmis("doc:../../x")).toBeNull();
    expect(leerIdCmis("otro")).toBeNull();
  });
  it("describe expedientes como carpetas y documentos con su huella", () => {
    const e = propiedadesExpediente({ id: "abc12345", numero: "EXP-1", asunto: "A", fechaApertura: new Date(1000), updatedAt: new Date(2000), estado: "ABIERTO" });
    expect(e["cmis:baseTypeId"]).toBe("cmis:folder");
    expect(e["cmis:path"]).toBe("/EXP-1");
    const d = propiedadesDocumento({ id: "d1234567", expedienteDocumentalId: "abc12345", nombre: "a.pdf", descripcion: null, mimeType: "application/pdf", tamanoBytes: 10, hashSha256: "ff", createdAt: new Date(1000) });
    expect(d["cmis:baseTypeId"]).toBe("cmis:document");
    expect(d["cmis:contentStreamHash"]).toBe("{sha-256}ff");
    expect(d["cmis:contentStreamLength"]).toBe(10);
  });
});
