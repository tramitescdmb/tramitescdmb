import { describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ paginas: [] as unknown[][], total: 0, creadas: [] as unknown[], ops: [] as string[] }));

vi.mock("@/lib/db", () => ({
  db: {
    sincaEtapa: { findMany: async () => [{ nroSolicitud: 10, etapa: "VISITA TECNICA", fecha: new Date("2026-06-01T00:00:00Z") }] },
    sincaSolicitudEstudio: {
      deleteMany: () => (estado.ops.push("borrar"), "op"),
      createMany: ({ data }: { data: unknown[] }) => (estado.ops.push("crear"), estado.creadas.push(...data), "op"),
    },
    $transaction: async (ops: unknown[]) => ops,
  },
}));

vi.mock("@/lib/sinca", () => ({
  listarSolicitudes: async ({ page }: { page: number }) => ({
    data: estado.paginas[page - 1] ?? [],
    last_page: estado.paginas.length,
    total: estado.total,
    current_page: page,
    per_page: 500,
  }),
}));

const m = await import("./sinca-estudio");
const HOY = new Date("2026-12-04T12:00:00Z");

describe("rangos de actividad", () => {
  it("clasifica por años desde el último movimiento", () => {
    expect(m.rangoActividad(new Date("2026-03-01"), HOY)).toBe("u1");
    expect(m.rangoActividad(new Date("2025-06-01"), HOY)).toBe("1a2");
    expect(m.rangoActividad(new Date("2022-01-01"), HOY)).toBe("2a5");
    expect(m.rangoActividad(new Date("2018-01-01"), HOY)).toBe("5a10");
    expect(m.rangoActividad(new Date("2008-01-01"), HOY)).toBe("10m");
    expect(m.rangoActividad(null, HOY)).toBe("10m");
  });
  it("«En gestión» son los dos primeros rangos", () => {
    expect(m.categoriaEstudio(new Date("2025-06-01"), HOY)).toBe("gestion");
    expect(m.categoriaEstudio(new Date("2024-06-01"), HOY)).toBe("rezago");
    expect(m.categoriaEstudio(null, HOY)).toBe("rezago");
  });
  it("filtro de actividad por defecto es «En gestión»", () => {
    expect(m.actividadFiltro(undefined)).toBe("gestion");
    expect(m.actividadFiltro("5a10")).toBe("5a10");
    expect(m.actividadFiltro("otra")).toBe("gestion");
  });
  it("antigüedad legible", () => {
    expect(m.antiguedad(new Date("2026-11-30T12:00:00Z"), HOY)).toBe("4 días");
    expect(m.antiguedad(new Date("2014-01-01"), HOY)).toBe("12 años");
  });
});

describe("filaEstudio", () => {
  it("toma los metadatos sin correo, teléfono ni dirección", () => {
    const f = m.filaEstudio(
      {
        nrosolicitud_sol: 10,
        estado_sol: { label: "Estudio", value: "E" },
        tipo_solicitud: "(CA) CONCESIONES DE AGUAS",
        fecharecibido_sol: "2018-05-02 00:00:00",
        proyecto_sol: " Captación quebrada ",
        municipio: "PIEDECUESTA",
        correo_sol: "x@y.co",
        telefono_sol: "300",
        direccion_sol: "Calle 1",
        cantidad_interesado: "2",
      },
      { etapa: "VISITA TECNICA", fecha: new Date("2026-06-01T00:00:00Z") }
    )!;
    expect(f).toMatchObject({ nroSolicitud: 10, tipoSolicitudCodigo: "CA", proyecto: "Captación quebrada", cantidadInteresados: 2, ultimaEtapa: "VISITA TECNICA" });
    expect(f.ultimoMovimiento).toEqual(new Date("2026-06-01T00:00:00Z"));
    expect(JSON.stringify(f)).not.toMatch(/x@y|Calle 1|"300"/);
  });
  it("sin etapa usa la fecha de recibido", () => {
    const f = m.filaEstudio({ nrosolicitud_sol: 5, fecharecibido_sol: "2010-01-01" })!;
    expect(f.ultimoMovimiento).toEqual(f.fechaRecibido);
  });
});

describe("cargarSolicitudesEstudio", () => {
  it("solo guarda las de Estudio y reemplaza la tabla", async () => {
    estado.paginas = [[
      { nrosolicitud_sol: 10, estado_sol: { label: "Estudio" } },
      { nrosolicitud_sol: 11, estado_sol: { label: "Aprobada" } },
      { nrosolicitud_sol: 12, estado_sol: { label: "ESTUDIO" }, fecharecibido_sol: "2009-01-01" },
    ]];
    estado.total = 3;
    const r = await m.cargarSolicitudesEstudio();
    expect(r).toMatchObject({ ok: true, enEstudio: 2, conEtapa: 1 });
    expect(estado.ops).toEqual(["borrar", "crear"]);
  });
  it("no cambia nada si la lectura queda incompleta", async () => {
    estado.ops = [];
    estado.paginas = [[{ nrosolicitud_sol: 10, estado_sol: { label: "Estudio" } }]];
    estado.total = 100;
    const r = await m.cargarSolicitudesEstudio();
    expect(r.ok).toBe(false);
    expect(estado.ops).toEqual([]);
  });
});
