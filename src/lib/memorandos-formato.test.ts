import { describe, expect, it } from "vitest";
import { bloquesCuerpo, fechaLargaMemorando, formatearNumeroMemorando, leerDatosMemorando, normalizarSiglaOficina, siglaDependencia, trdSugeridaMemorando } from "@/lib/memorandos-formato";

describe("número del memorando", () => {
  it("toma la sigla del nombre de la dependencia", () => {
    expect(siglaDependencia("Oficina Asesora de Direccionamiento Estratégico Institucional - ADEI", "110")).toBe("ADEI");
    expect(siglaDependencia("Subdirección de Evaluación y Control Ambiental - SEYCA - Grupo Evaluación para la Sostenibilidad", "710")).toBe("SEYCA");
    expect(siglaDependencia("Dirección General", "100")).toBe("DG");
    expect(siglaDependencia("Oficina sin sigla", "130")).toBe("130");
  });

  it("la sigla guardada por el administrador tiene prioridad sobre la del nombre", () => {
    const nombre = "Subdirección de Evaluación y Control Ambiental - SEYCA - Grupo Evaluación para la Sostenibilidad";
    expect(siglaDependencia(nombre, "710", "SEYCA-GES")).toBe("SEYCA-GES");
    expect(siglaDependencia(nombre, "710", "  ges ")).toBe("GES");
    expect(siglaDependencia(nombre, "710", null)).toBe("SEYCA");
    expect(siglaDependencia(nombre, "710", "x")).toBe("SEYCA");
  });

  it("normaliza la sigla de la oficina: mayúsculas, sin tildes ni espacios, de 2 a 12 caracteres", () => {
    expect(normalizarSiglaOficina("adei")).toBe("ADEI");
    expect(normalizarSiglaOficina("Seyca - Ges")).toBe("SEYCA-GES");
    expect(normalizarSiglaOficina("Planeación")).toBe("PLANEACION");
    expect(normalizarSiglaOficina("Ñapa")).toBe("ÑAPA");
    expect(normalizarSiglaOficina("A")).toBeNull();
    expect(normalizarSiglaOficina("1ADEI")).toBeNull();
    expect(normalizarSiglaOficina("ADEI/2026")).toBeNull();
    expect(normalizarSiglaOficina("ABCDEFGHIJKLM")).toBeNull();
    expect(normalizarSiglaOficina("")).toBeNull();
  });

  it("sigue el formato del modelo ADEI – 054 /2026", () => {
    expect(formatearNumeroMemorando("ADEI", 54, 2026)).toBe("ADEI – 054 /2026");
    expect(formatearNumeroMemorando("SEYCA", 1234, 2026)).toBe("SEYCA – 1234 /2026");
  });
});

describe("fecha del memorando", () => {
  it("escribe la fecha en letras y en hora de Colombia", () => {
    expect(fechaLargaMemorando(new Date("2026-02-05T15:00:00Z"))).toBe("5 de febrero de 2026");
    expect(fechaLargaMemorando(new Date("2026-02-06T03:00:00Z"))).toBe("5 de febrero de 2026");
  });
});

describe("datos guardados", () => {
  it("lee los datos del formato y descarta lo incompleto", () => {
    const d = leerDatosMemorando({
      version: 1,
      consecutivo: 54,
      numero: "ADEI – 054 /2026",
      para: { nombre: "Kelly Restrepo", cargo: "Jefe Oficina de Control Interno" },
      de: { nombre: "Oscar Rodríguez", cargo: "Jefe Oficina ADEI" },
      proyecto: { nombre: "", cargo: "x" },
      oficina: "Oficina ADEI",
    });
    expect(d?.numero).toBe("ADEI – 054 /2026");
    expect(d?.ciudad).toBe("Bucaramanga");
    expect(d?.proyectos).toEqual([]);
    expect(d?.revisores).toEqual([]);
    expect(leerDatosMemorando(null)).toBeNull();
    expect(leerDatosMemorando({ numero: "x" })).toBeNull();
    expect(d?.masivo).toBeNull();
  });

  it("lee varios proyectó / revisó y también el formato viejo de una sola persona", () => {
    const base = { numero: "ADEI – 1 /2026", para: { nombre: "A", cargo: "B" }, de: { nombre: "C", cargo: "D" } };
    const viejo = leerDatosMemorando({ ...base, proyecto: { nombre: "P", cargo: "x" }, reviso: { nombre: "R", cargo: "y" } });
    expect(viejo?.proyectos).toEqual([{ nombre: "P", cargo: "x" }]);
    expect(viejo?.revisores).toEqual([{ nombre: "R", cargo: "y" }]);
    const nuevo = leerDatosMemorando({ ...base, proyectos: [{ id: "u1", nombre: "P1", cargo: "x" }, { id: "u2", nombre: "P2", cargo: "x" }, { nombre: "" }], revisores: [] });
    expect(nuevo?.proyectos).toEqual([{ id: "u1", nombre: "P1", cargo: "x" }, { id: "u2", nombre: "P2", cargo: "x" }]);
    expect(nuevo?.revisores).toEqual([]);
  });

  it("lee el grupo de un envío masivo y descarta grupos desconocidos", () => {
    const base = { numero: "ADEI – 001 /2026", para: { nombre: "FUNCIONARIOS DE PLANTA DE LA CDMB", cargo: "" }, de: { nombre: "Oscar", cargo: "Jefe" } };
    expect(leerDatosMemorando({ ...base, masivo: { grupo: "PLANTA", total: 312 } })?.masivo).toEqual({ grupo: "PLANTA", total: 312 });
    expect(leerDatosMemorando({ ...base, masivo: { grupo: "OTRO", total: 3 } })?.masivo).toBeNull();
    expect(leerDatosMemorando(base)?.para.cargo).toBe("");
  });
});

describe("cuerpo del memorando", () => {
  it("separa párrafos, negrillas y tablas", () => {
    const b = bloquesCuerpo("**1. Trámites reportados**\nAdjunto la lista:\n\n| Código | Nombre |\n|---|---|\n| 19201 | Concesión de aguas |\n\nCordialmente,");
    expect(b).toHaveLength(3);
    expect(b[0]).toEqual({
      tipo: "parrafo",
      lineas: [[{ texto: "1. Trámites reportados", negrilla: true }], [{ texto: "Adjunto la lista:", negrilla: false }]],
    });
    expect(b[1]!.tipo).toBe("tabla");
    if (b[1]!.tipo === "tabla") {
      expect(b[1]!.filas).toHaveLength(2);
      expect(b[1]!.filas[1]![0]).toEqual([{ texto: "19201", negrilla: false }]);
    }
    expect(b[2]!.tipo).toBe("parrafo");
  });

  it("un texto plano queda igual", () => {
    expect(bloquesCuerpo("Hola")).toEqual([{ tipo: "parrafo", lineas: [[{ texto: "Hola", negrilla: false }]] }]);
    expect(bloquesCuerpo("  \n ")).toEqual([]);
  });
});

describe("TRD sugerida para memorandos", () => {
  const series = [
    { id: "s1", nombre: "COMUNICACIONES OFICIALES", dependenciaId: "A", subseries: [{ id: "a1", nombre: "Comunicaciones oficiales enviadas" }, { id: "a2", nombre: "Comunicaciones Oficiales Internas" }] },
    { id: "s2", nombre: "INFORMES", dependenciaId: "A", subseries: [{ id: "a3", nombre: "Informes de gestión" }] },
    { id: "s3", nombre: "COMUNICACIONES", dependenciaId: "B", subseries: [{ id: "b1", nombre: "Memorandos" }] },
  ];
  it("elige la subserie de memorandos de la propia oficina", () => {
    expect(trdSugeridaMemorando(series, "B")).toEqual({ serieId: "s3", subserieId: "b1" });
  });
  it("si no hay memorandos, usa comunicaciones internas de esa oficina, nunca las de otra", () => {
    expect(trdSugeridaMemorando(series, "A")).toEqual({ serieId: "s1", subserieId: "a2" });
  });
  it("sin memorandos ni comunicaciones internas no preselecciona nada (ni planes ni circulares)", () => {
    const otras = [
      { id: "d1", nombre: "PLANES", dependenciaId: "D", subseries: [{ id: "x1", nombre: "Plan de acción" }] },
      { id: "d2", nombre: "CIRCULARES", dependenciaId: "D", subseries: [{ id: "x2", nombre: "Circulares informativas" }] },
    ];
    expect(trdSugeridaMemorando(otras, "D")).toBeNull();
  });
  it("sin TRD aplicable no sugiere nada", () => {
    expect(trdSugeridaMemorando(series, "C")).toBeNull();
    expect(trdSugeridaMemorando(series, null)).toBeNull();
  });
});
