import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ descargarDocumento: vi.fn() }));

import { alcanzarReferencias, asignadorDeNombres, csvCelda, estadoIntegridad, informeReglas, REGLAS_MIGRACION, sha256, type ResumenPaquete } from "./exportar-expediente";

describe("referencias cruzadas", () => {
  const enlaces = [
    { id: "a", respondeAId: null },
    { id: "b", respondeAId: "a" },
    { id: "c", respondeAId: "b" },
    { id: "d", respondeAId: "c" },
    { id: "z", respondeAId: null },
  ];
  it("alcanza las comunicaciones relacionadas en ambos sentidos, por nivel", () => {
    // El expediente tiene «b»: «a» es a quien responde y «c» quien le responde; «d» está a dos niveles.
    expect(alcanzarReferencias(["b"], enlaces)).toEqual([
      { id: "a", nivel: 1 },
      { id: "c", nivel: 1 },
      { id: "d", nivel: 2 },
    ]);
  });
  it("no repite las que ya están y respeta la profundidad y el tope", () => {
    expect(alcanzarReferencias(["b", "c"], enlaces).map((r) => r.id).sort()).toEqual(["a", "d"]);
    expect(alcanzarReferencias(["b"], enlaces, 1).map((r) => r.id)).toEqual(["a", "c"]);
    expect(alcanzarReferencias(["b"], enlaces, 5, 1)).toHaveLength(1);
    expect(alcanzarReferencias(["z"], enlaces)).toEqual([]);
  });
  it("soporta ciclos sin entrar en bucle", () => {
    expect(alcanzarReferencias(["x"], [{ id: "x", respondeAId: "y" }, { id: "y", respondeAId: "x" }])).toEqual([{ id: "y", nivel: 1 }]);
  });
});

describe("paquete", () => {
  it("asigna nombres únicos con su extensión", () => {
    const nombrar = asignadorDeNombres();
    const d = { nombre: "Informe: final?.pdf", storagePath: "x/informe.pdf", mimeType: "application/pdf" };
    expect(nombrar("documentos", d)).toBe("documentos/Informe_ final_.pdf");
    expect(nombrar("documentos", d)).toBe("documentos/Informe_ final_ (2).pdf");
    expect(nombrar("otra", d)).toBe("otra/Informe_ final_.pdf");
  });
  it("compara las huellas", () => {
    expect(estadoIntegridad("AB", "ab")).toBe("COINCIDE");
    expect(estadoIntegridad("ab", "cd")).toBe("DIFIERE");
    expect(estadoIntegridad(null, "cd")).toBe("SIN_HUELLA");
    expect(estadoIntegridad("ab", null)).toBe("NO_ENCONTRADO");
    expect(sha256(Buffer.from("a"))).toBe("ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb");
  });
  it("neutraliza fórmulas y escapa en el CSV", () => {
    expect(csvCelda("=SUMA(A1)")).toBe("'=SUMA(A1)");
    expect(csvCelda('a;"b"')).toBe('"a;""b"""');
    expect(csvCelda(null)).toBe("");
  });
  it("el informe lista todas las reglas con su resultado", () => {
    const r: ResumenPaquete = { documentos: 3, documentosRetirados: 1, comunicaciones: 2, referencias: 1, archivos: 5, bytes: 100, integridad: { COINCIDE: 4, SIN_HUELLA: 1, DIFIERE: 0, NO_ENCONTRADO: 0 }, copiasPreservacion: 2, nombresAjustados: 1 };
    const t = informeReglas("EXP-1", r, "2026-01-01T00:00:00.000Z", "Ana");
    for (const regla of REGLAS_MIGRACION) expect(t).toContain(`${regla.codigo} · ${regla.nombre}`);
    expect(t).toContain("4 coinciden; 1 sin huella registrada");
    expect(t).toContain("Expediente: EXP-1");
  });
});
