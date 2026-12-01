import { beforeEach, describe, expect, it, vi } from "vitest";

const datos = vi.hoisted(() => ({
  resoluciones: [] as Record<string, unknown>[],
  visitas: [] as Record<string, unknown>[],
  etapas: [] as Record<string, unknown>[],
  filtroVisitas: null as unknown,
}));

vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f }));
vi.mock("@/lib/db", () => ({
  db: {
    sincaResolucion: { findMany: async () => datos.resoluciones },
    sincaVisita: { findMany: async (args: { where: unknown }) => ((datos.filtroVisitas = args.where), datos.visitas) },
    sincaEtapa: { findMany: async () => datos.etapas },
  },
}));

const { puntosSinca, coordenadaSinca } = await import("./visor-puntos-externos");
const { contarEtapas, coincideEtapa, SIN_ETAPA, capaTieneEtapas } = await import("./geovisor-capas-externas");

const res = (nro: number, lat: number | null = null, lon: number | null = null) => ({
  nroSolicitud: nro,
  numeroResolucion: null,
  tipoSolicitudNombre: "Concesión",
  tipoSolicitud: null,
  proyecto: "Proyecto",
  municipio: "Girón",
  estado: "Aprobada",
  fechaResolucion: null,
  lat,
  lon,
});

describe("coordenadaSinca", () => {
  it("prefiere la última visita y si no, la solicitud", () => {
    const visita = { lat: 7.302083, lon: -72.874917, fechaVisita: new Date("2015-03-04T05:00:00Z") };
    expect(coordenadaSinca({ lat: 7.1, lon: -73.1 }, visita)).toMatchObject({ lat: 7.302083, lon: -72.874917 });
    expect(coordenadaSinca({ lat: 7.1, lon: -73.1 }, visita)!.origen).toMatch(/^Visita del /);
    expect(coordenadaSinca({ lat: 7.1, lon: -73.1 }, undefined)).toEqual({ lat: 7.1, lon: -73.1, origen: "Solicitud" });
    expect(coordenadaSinca({ lat: null, lon: null }, undefined)).toBeNull();
  });
});

describe("puntosSinca", () => {
  beforeEach(() => {
    datos.resoluciones = [res(34718), res(2, 7.1, -73.1), res(3, 7.2, -73.2), res(4)];
    datos.visitas = [
      { nroSolicitud: 34718, lat: 7.302083, lon: -72.874917, fechaVisita: null },
      { nroSolicitud: 3, lat: 7.25, lon: -73.25, fechaVisita: null },
      { nroSolicitud: 999, lat: 7.0, lon: -73.0, fechaVisita: null },
    ];
    datos.etapas = [{ nroSolicitud: 34718, etapa: "SEGUIMIENTO CONCESIONES", fecha: null }];
  });

  it("un punto por solicitud del histórico, sin duplicar la que tiene ambas coordenadas", async () => {
    const { puntos } = await puntosSinca();
    expect(puntos.map((p) => p.clave)).toEqual(["34718", "2", "3"]);
    expect(puntos.find((p) => p.clave === "34718")).toMatchObject({
      lat: 7.302083,
      lon: -72.874917,
      etapa: "SEGUIMIENTO CONCESIONES",
      origenCoordenada: "Visita",
    });
    expect(puntos.find((p) => p.clave === "3")).toMatchObject({ lat: 7.25, origenCoordenada: "Visita", etapa: null });
    expect(puntos.find((p) => p.clave === "2")).toMatchObject({ lat: 7.1, origenCoordenada: "Solicitud" });
  });

  it("solo usa la última visita con coordenadas", async () => {
    await puntosSinca();
    expect(datos.filtroVisitas).toEqual({ esUltima: true, lat: { not: null }, lon: { not: null } });
  });
});

describe("filtro por etapa", () => {
  const p = (etapa: string | null | undefined) => ({ clave: "x", numero: "", tipo: "", detalle: null, municipio: null, estado: null, fecha: null, lat: 0, lon: 0, enlace: "", etapa });
  const puntos = [p("A"), p("B"), p("A"), p(null)];

  it("cuenta las etapas presentes y deja «Sin etapa» al final", () => {
    expect(contarEtapas(puntos)).toEqual([
      { valor: "A", etiqueta: "A", total: 2 },
      { valor: "B", etiqueta: "B", total: 1 },
      { valor: SIN_ETAPA, etiqueta: "Sin etapa", total: 1 },
    ]);
  });

  it("filtra por etapa, por «Sin etapa» o deja todas", () => {
    expect(puntos.filter((x) => coincideEtapa(x, "A"))).toHaveLength(2);
    expect(puntos.filter((x) => coincideEtapa(x, SIN_ETAPA))).toHaveLength(1);
    expect(puntos.filter((x) => coincideEtapa(x, ""))).toHaveLength(4);
  });

  it("solo las capas con etapa muestran el selector", () => {
    expect(capaTieneEtapas(puntos)).toBe(true);
    expect(capaTieneEtapas([p(undefined)])).toBe(false);
  });
});
