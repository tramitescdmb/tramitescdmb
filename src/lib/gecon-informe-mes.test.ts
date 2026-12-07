import { describe, expect, it } from "vitest";
import { contratistaPuedeEditar, esNumeroPlanilla, requiereMotivo, siguienteEstado } from "@/lib/gecon-informe-mes";

describe("informe del mes del CD-CPS", () => {
  it("recorre contratista, supervisor y Subdirector", () => {
    expect(siguienteEstado("PENDIENTE", "ENVIAR")).toBe("ENVIADO");
    expect(siguienteEstado("ENVIADO", "REVISAR")).toBe("REVISADO");
    expect(siguienteEstado("REVISADO", "APROBAR")).toBe("APROBADO");
  });

  it("una devolución o un rechazo vuelve al contratista, que envía otra vez", () => {
    expect(siguienteEstado("ENVIADO", "DEVOLVER")).toBe("DEVUELTO");
    expect(siguienteEstado("DEVUELTO", "ENVIAR")).toBe("ENVIADO");
    expect(siguienteEstado("REVISADO", "RECHAZAR")).toBe("RECHAZADO");
    expect(siguienteEstado("RECHAZADO", "ENVIAR")).toBe("ENVIADO");
  });

  it("no deja saltarse pasos ni tocar un mes aprobado", () => {
    expect(siguienteEstado("PENDIENTE", "REVISAR")).toBeNull();
    expect(siguienteEstado("ENVIADO", "APROBAR")).toBeNull();
    expect(siguienteEstado("ENVIADO", "ENVIAR")).toBeNull();
    for (const a of ["ENVIAR", "DEVOLVER", "REVISAR", "APROBAR", "RECHAZAR"] as const) expect(siguienteEstado("APROBADO", a)).toBeNull();
  });

  it("devolver y rechazar piden motivo; el contratista solo edita lo que está en sus manos", () => {
    expect(requiereMotivo("DEVOLVER")).toBe(true);
    expect(requiereMotivo("RECHAZAR")).toBe(true);
    expect(requiereMotivo("REVISAR")).toBe(false);
    expect(contratistaPuedeEditar("DEVUELTO")).toBe(true);
    expect(contratistaPuedeEditar("ENVIADO")).toBe(false);
    expect(contratistaPuedeEditar("APROBADO")).toBe(false);
  });

  it("número de planilla de 6 dígitos o más, como en SECOP II", () => {
    expect(esNumeroPlanilla("8812345678")).toBe(true);
    expect(esNumeroPlanilla(" 123456 ")).toBe(true);
    expect(esNumeroPlanilla("12345")).toBe(false);
    expect(esNumeroPlanilla("12-3456")).toBe(false);
    expect(esNumeroPlanilla(null)).toBe(false);
  });
});
