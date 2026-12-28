import { describe, expect, it } from "vitest";
import { carpetaObligacion, faltantesEvidencias, indiceEvidencias, nombreSinRepetir, normalizarObligaciones } from "@/lib/gecon-obligaciones";

describe("obligaciones y evidencias del mes (28-dic-2026)", () => {
  it("limpia la lista y rechaza obligaciones muy cortas", () => {
    expect(normalizarObligaciones(["  Apoyar  la mesa de ayuda ", "", "Mantener los servidores"])).toEqual({
      obligaciones: ["Apoyar la mesa de ayuda", "Mantener los servidores"],
    });
    expect(normalizarObligaciones(["corta"])).toHaveProperty("error");
    expect(normalizarObligaciones([])).toHaveProperty("error");
    expect(normalizarObligaciones("texto")).toHaveProperty("error");
  });

  it("pide evidencia o «sin actividad» en cada obligación, y las obligaciones si faltan", () => {
    const o = [
      { id: "a", orden: 1, texto: "x" },
      { id: "b", orden: 2, texto: "y" },
    ];
    expect(faltantesEvidencias([], [])).toHaveLength(1);
    expect(faltantesEvidencias(o, [{ obligacionId: "a", storagePath: "p", sinActividad: false }])).toEqual([
      "las evidencias de la obligación n.º 2 (o marcarla «sin actividad»)",
    ]);
    expect(faltantesEvidencias(o, [{ obligacionId: "a", storagePath: "p", sinActividad: false }, { obligacionId: "b", storagePath: null, sinActividad: true }])).toEqual([]);
  });

  it("arma nombres de carpeta y de archivo seguros para el ZIP", () => {
    expect(carpetaObligacion(3, "Apoyar la gestión / administración: «servidores»")).toBe("03 - Apoyar la gestion administracion servidores");
    expect(carpetaObligacion(1, "x".repeat(100)).length).toBeLessThanOrEqual(65);
    const usados = new Set<string>();
    expect([nombreSinRepetir("foto.jpg", usados), nombreSinRepetir("Foto.jpg", usados), nombreSinRepetir("a/b.pdf", usados)]).toEqual(["foto.jpg", "Foto (2).jpg", "a_b.pdf"]);
  });

  it("el índice lista cada obligación con sus archivos o su nota", () => {
    const t = indiceEvidencias({ contrato: "CD-CPS-0007-2026", contratista: "C", mes: "1" }, [{ id: "a", orden: 1, texto: "Obligación uno" }], [
      { obligacionId: "a", nombre: null, sinActividad: true, nota: "No hubo actividad" },
    ]);
    expect(t).toContain("1. Obligación uno");
    expect(t).toContain("Sin actividad este mes: No hubo actividad");
  });
});
