import { describe, expect, it } from "vitest";
import { combinarOferente, describirFuente } from "@/lib/gecon-oferente-buscar";
import type { DatosBasicosSecop } from "@/lib/secop-contratista";

const basicos = (fuente: DatosBasicosSecop["fuente"], extra: Partial<DatosBasicosSecop> = {}): DatosBasicosSecop => ({
  nombre: "ANA MARÍA PÉREZ GÓMEZ",
  documento: "1098765432",
  tipoPersona: "NATURAL",
  tipoIdentificacion: "CC",
  fuente,
  entidad: fuente === "CDMB" ? "CDMB" : fuente === "OTRA_ENTIDAD" ? "ALCALDÍA DE BUCARAMANGA" : null,
  fechaFirma: fuente === "PROVEEDORES" ? null : "2025-02-03T00:00:00.000",
  correo: null,
  telefono: null,
  direccion: null,
  ciudad: null,
  departamento: null,
  ...extra,
});

describe("buscar el oferente por documento (solicitud de prestación de servicios)", () => {
  it("si ya es contratista en GECON manda ese registro; el correo del registro de proveedores solo completa", () => {
    const r = combinarOferente("1098765432", { nombre: "Ana Pérez", correo: null }, null, basicos("PROVEEDORES", { correo: "ana@gmail.com" }), null);
    expect(r).toMatchObject({ nombre: "Ana Pérez", correo: "ana@gmail.com", fuente: "CONTRATISTA", detalle: "contratista ya registrado en GECON" });
    expect(combinarOferente("1", { nombre: "Ana", correo: "propio@x.co" }, null, basicos("PROVEEDORES", { correo: "otro@x.co" }), null).correo).toBe("propio@x.co");
  });

  it("si no, toma el nombre del contrato en SECOP II y el correo del registro de proveedores", () => {
    const r = combinarOferente("1098765432", null, basicos("CDMB"), basicos("PROVEEDORES", { correo: "ana@gmail.com" }), null);
    expect(r).toMatchObject({ nombre: "ANA MARÍA PÉREZ GÓMEZ", correo: "ana@gmail.com", fuente: "CDMB" });
    expect(r.detalle).toBe("su último contrato con la CDMB en SECOP II firmado el 2025-02-03");
    expect(combinarOferente("1", null, basicos("OTRA_ENTIDAD"), null, null).detalle).toBe("un contrato en SECOP II con ALCALDÍA DE BUCARAMANGA firmado el 2025-02-03");
    expect(combinarOferente("1", null, null, basicos("PROVEEDORES"), null)).toMatchObject({ fuente: "PROVEEDORES", detalle: "registro de proveedores de SECOP II", correo: null });
  });

  it("sin nada, no inventa datos y deja ver si SECOP II falló", () => {
    expect(combinarOferente("1", null, null, null, null)).toMatchObject({ nombre: null, correo: null, fuente: null, errorSecop: null });
    expect(combinarOferente("1", null, null, null, "tiempo agotado").errorSecop).toBe("tiempo agotado");
    expect(describirFuente("CDMB", null)).toBe("su último contrato con la CDMB en SECOP II");
  });
});
