import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { leerDatosBorrador, puedeRevisarBorrador, autorPuedeEditar, whereBorradoresPorRevisar } = await import("@/lib/memorandos-borradores");

describe("borrador de memorando", () => {
  it("limpia los datos: textos acotados, ids vacíos a null, folios y plazo válidos", () => {
    const d = leerDatosBorrador({ asunto: "A".repeat(600), contenido: 5, dependenciaDestinoId: "  ", usuarioDestinoId: "u1", plazoRespuestaDias: "5", folios: -3, revisoId: "r1", firmanteId: " f1 " });
    expect(d.asunto).toHaveLength(500);
    expect(d.contenido).toBe("");
    expect(d.dependenciaDestinoId).toBeNull();
    expect(d.usuarioDestinoId).toBe("u1");
    expect(d.plazoRespuestaDias).toBe(5);
    expect(d.folios).toBe(1);
    expect(d.revisoIds).toEqual(["r1"]);
    expect(d.proyectoIds).toEqual([]);
    expect(leerDatosBorrador({ revisoIds: ["a", "a", " b "], proyectoIds: ["c", 3] })).toMatchObject({ revisoIds: ["a", "b"], proyectoIds: ["c"] });
    expect(d.firmanteId).toBe("f1");
    expect(leerDatosBorrador(null).asunto).toBe("");
  });

  it("un masivo no lleva destinatario ni plazo", () => {
    const d = leerDatosBorrador({ masivo: "PLANTA", dependenciaDestinoId: "d", usuarioDestinoId: "u", plazoRespuestaDias: 5 });
    expect(d.masivo).toBe("PLANTA");
    expect(d.dependenciaDestinoId).toBeNull();
    expect(d.usuarioDestinoId).toBeNull();
    expect(d.plazoRespuestaDias).toBeNull();
    expect(leerDatosBorrador({ masivo: "OTRO" }).masivo).toBeNull();
  });

  it("lo revisa solo quien firma memorandos en la oficina del borrador (o el administrador)", () => {
    const b = { dependenciaOrigenId: "gesa" };
    expect(puedeRevisarBorrador({ firmante: true, dependenciaId: "gesa" }, b)).toBe(true);
    expect(puedeRevisarBorrador({ firmante: true, dependenciaId: "otra" }, b)).toBe(false);
    expect(puedeRevisarBorrador({ firmante: false, dependenciaId: "gesa" }, b)).toBe(false);
    expect(puedeRevisarBorrador({ firmante: true, dependenciaId: null, origenLibre: true }, b)).toBe(true);
  });

  it("bandeja «por revisar»: los de su oficina en revisión; nada para quien no firma", () => {
    expect(whereBorradoresPorRevisar({ firmante: true, dependenciaId: "gesa" })).toEqual({ estado: "EN_REVISION", dependenciaOrigenId: "gesa" });
    expect(whereBorradoresPorRevisar({ firmante: false, dependenciaId: "gesa" })).toBeNull();
    expect(whereBorradoresPorRevisar({ firmante: true, dependenciaId: null })).toBeNull();
    expect(whereBorradoresPorRevisar({ firmante: true, dependenciaId: null, origenLibre: true })).toEqual({ estado: "EN_REVISION" });
  });

  it("quien lo proyectó solo lo edita en edición o devuelto", () => {
    expect(autorPuedeEditar({ estado: "EDICION" })).toBe(true);
    expect(autorPuedeEditar({ estado: "DEVUELTO" })).toBe(true);
    for (const estado of ["EN_REVISION", "ENVIADO", "DESCARTADO"] as const) expect(autorPuedeEditar({ estado })).toBe(false);
  });
});
