import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { calcularHashIndice } = await import("@/lib/expedientes-documentales");
const { textoUbicacion } = await import("@/lib/documentos-fisicos");
const { segmentoRuta, tiposPermitidos } = await import("@/lib/ubicaciones-archivo");

const electronicos = [{ ordenIndice: 1, nombre: "a.pdf", hashSha256: "abc" }];

describe("expedientes híbridos", () => {
  it("la huella del índice no cambia en expedientes sin documentos físicos", () => {
    expect(calcularHashIndice(electronicos, [])).toBe(calcularHashIndice(electronicos));
  });

  it("los documentos físicos referenciados entran a la huella y los retirados no", () => {
    const f = { orden: 1, titulo: "Plano 1", soporte: "PLANO", numeroFolios: 2 };
    const con = calcularHashIndice(electronicos, [f]);
    expect(con).not.toBe(calcularHashIndice(electronicos));
    expect(calcularHashIndice(electronicos, [{ ...f, retiradoEn: new Date() }])).toBe(calcularHashIndice(electronicos));
    expect(calcularHashIndice(electronicos, [{ ...f, titulo: "Plano 2" }])).not.toBe(con);
  });

  it("arma el camino de un lugar y limita los niveles que caben dentro de otro", () => {
    expect(segmentoRuta("CAJA", " 12 ")).toBe("Caja 12");
    expect(tiposPermitidos("ESTANTE")).toEqual(["CAJA", "CARPETA"]);
    expect(tiposPermitidos("CARPETA")).toEqual([]);
    expect(tiposPermitidos(null)).toHaveLength(6);
  });

  it("muestra el lugar y su detalle", () => {
    expect(textoUbicacion("Sede Principal › Estante 3 › Caja 12", "carpeta 4")).toBe("Sede Principal › Estante 3 › Caja 12 (carpeta 4)");
    expect(textoUbicacion(null, "carpeta 4")).toBe("carpeta 4");
    expect(textoUbicacion(null, null)).toBe("");
  });
});
