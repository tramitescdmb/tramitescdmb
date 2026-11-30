import { describe, expect, it } from "vitest";
import { basicosDesdeContrato, basicosDesdeProveedor, documentoValido, identificacionDesdeSecop, partirNombreCompleto, resumenOtrasEntidades } from "@/lib/secop-contratista";

describe("documento para consultar SECOP II", () => {
  it("acepta cédula o NIT con puntos, espacios o dígito de verificación", () => {
    expect(documentoValido("1.098.645.423")).toBe("1098645423");
    expect(documentoValido(" 890201573-1 ")).toBe("890201573");
    expect(documentoValido("91509227")).toBe("91509227");
  });
  it("rechaza números de contrato, ID de proceso y textos", () => {
    expect(documentoValido("210-17708-8")).toBeNull();
    expect(documentoValido("CO1.BDOS.9842847")).toBeNull();
    expect(documentoValido("1234")).toBeNull();
    expect(documentoValido("Federico")).toBeNull();
  });
});

describe("tipo de identificación desde SECOP II", () => {
  it("NIT es persona jurídica; cédulas y pasaporte, natural", () => {
    expect(identificacionDesdeSecop("NIT")).toEqual({ tipoPersona: "JURIDICA", tipoIdentificacion: "NIT" });
    expect(identificacionDesdeSecop("Cédula de Ciudadanía")).toEqual({ tipoPersona: "NATURAL", tipoIdentificacion: "CC" });
    expect(identificacionDesdeSecop("Cédula de Extranjería")).toEqual({ tipoPersona: "NATURAL", tipoIdentificacion: "CE" });
    expect(identificacionDesdeSecop("Pasaporte")).toEqual({ tipoPersona: "NATURAL", tipoIdentificacion: "PA" });
    expect(identificacionDesdeSecop(undefined)).toEqual({ tipoPersona: "NATURAL", tipoIdentificacion: "CC" });
  });
});

describe("nombres y apellidos sugeridos", () => {
  it("dos palabras: uno y uno; tres: un nombre y dos apellidos; cuatro o más: dos nombres", () => {
    expect(partirNombreCompleto("Milena Sierra")).toEqual({ nombres: "Milena", apellidos: "Sierra" });
    expect(partirNombreCompleto("Federico Diaz Mantilla")).toEqual({ nombres: "Federico", apellidos: "Diaz Mantilla" });
    expect(partirNombreCompleto("Jurleth Paola Vasquez Dallos")).toEqual({ nombres: "Jurleth Paola", apellidos: "Vasquez Dallos" });
    expect(partirNombreCompleto("  LENYX   NUÑEZ VARGAS ")).toEqual({ nombres: "LENYX", apellidos: "NUÑEZ VARGAS" });
    expect(partirNombreCompleto("Cher")).toEqual({ nombres: "Cher", apellidos: "" });
  });
});

describe("datos básicos", () => {
  it("de un contrato: nombre, documento, tipo y entidad; distingue la CDMB de otras entidades", () => {
    const otra = basicosDesdeContrato(
      { proveedor_adjudicado: "ANA MARIA RUIZ PEREZ", tipodocproveedor: "Cédula de Ciudadanía", nit_entidad: "899999999", nombre_entidad: "GOBERNACIÓN DE SANTANDER", fecha_de_firma: "2025-03-04T00:00:00.000" },
      "1098000111",
    );
    expect(otra).toMatchObject({ nombre: "ANA MARIA RUIZ PEREZ", documento: "1098000111", tipoIdentificacion: "CC", fuente: "OTRA_ENTIDAD", entidad: "GOBERNACIÓN DE SANTANDER", fechaFirma: "2025-03-04" });
    expect(basicosDesdeContrato({ proveedor_adjudicado: "X Y", nit_entidad: "890201573" }, "123456")?.fuente).toBe("CDMB");
    expect(basicosDesdeContrato({ proveedor_adjudicado: "No Definido" }, "123456")).toBeNull();
  });

  it("del registro de proveedores: con correo válido, teléfono y dirección", () => {
    const b = basicosDesdeProveedor({ nombre: "CONSTRUCTORA EJEMPLO SAS", correo: "Gerencia@Ejemplo.com ", telefono: "3001234567", direccion: "Cra 27 # 10-20", municipio: "Bucaramanga" }, "900123456");
    expect(b).toMatchObject({ fuente: "PROVEEDORES", tipoPersona: "JURIDICA", tipoIdentificacion: "NIT", correo: "gerencia@ejemplo.com", telefono: "3001234567", ciudad: "Bucaramanga" });
    expect(basicosDesdeProveedor({ nombre: "Pedro Gómez", correo: "No Provisto" }, "13743564")).toMatchObject({ tipoIdentificacion: "CC", correo: null });
  });

  it("resume hasta tres contratos con otras entidades", () => {
    const filas = Array.from({ length: 5 }, (_, i) => ({ nombre_entidad: `Entidad ${i}`, fecha_de_firma: "2026-01-0" + (i + 1) }));
    expect(resumenOtrasEntidades(filas)).toHaveLength(3);
    expect(resumenOtrasEntidades([{}])[0]).toEqual({ entidad: "Entidad sin nombre", fechaFirma: null, objeto: null });
  });
});
