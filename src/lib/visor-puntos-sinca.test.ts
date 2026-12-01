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
    sincaResolucion: {
      findMany: async (args: { where?: { nroSolicitud?: { in: number[] }; lat?: unknown } }) => {
        const nros = args.where?.nroSolicitud?.in;
        if (nros) return datos.resoluciones.filter((r) => nros.includes(r.nroSolicitud as number));
        if (args.where?.lat) return datos.resoluciones.filter((r) => r.lat != null && r.lon != null);
        return datos.resoluciones;
      },
    },
    sincaVisita: { findMany: async (args: { where: unknown }) => ((datos.filtroVisitas = args.where), datos.visitas) },
    sincaEtapa: { findMany: async () => datos.etapas },
  },
}));

const { puntosSinca, puntosSincaVisitas } = await import("./visor-puntos-externos");
const { contarEtapas, coincideEtapa, SIN_ETAPA, capaTieneEtapas, contarMunicipios, coincideMunicipio } = await import("./geovisor-capas-externas");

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

  it("capa de visitas: solo solicitudes del histórico con última visita, en el punto de la visita", async () => {
    const { puntos } = await puntosSincaVisitas();
    expect(puntos.map((p) => p.clave).sort()).toEqual(["3", "34718"]);
    expect(puntos.find((p) => p.clave === "34718")).toMatchObject({
      lat: 7.302083,
      lon: -72.874917,
      etapa: "SEGUIMIENTO CONCESIONES",
      origenCoordenada: "Visita",
      enlace: "/historico/solicitudes/34718",
    });
    expect(puntos.find((p) => p.clave === "3")).toMatchObject({ lat: 7.25, lon: -73.25, etapa: null });
    expect(datos.filtroVisitas).toEqual({ esUltima: true, lat: { not: null }, lon: { not: null } });
  });

  it("la capa SINCA 1.0 sigue igual: coordenadas de la solicitud, sin etapa", async () => {
    const { puntos } = await puntosSinca();
    expect(puntos.map((p) => [p.clave, p.lat])).toEqual([["2", 7.1], ["3", 7.2]]);
    expect(puntos[0].etapa).toBeUndefined();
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

describe("filtro por municipio", () => {
  const p = (municipioMapa: string | undefined) => ({ clave: "x", numero: "", tipo: "", detalle: null, municipio: null, estado: null, fecha: null, lat: 0, lon: 0, enlace: "", municipioMapa });
  const puntos = [p("Girón"), p("Bucaramanga"), p("Girón"), p(undefined)];

  it("cuenta por municipio del mapa en orden alfabético", () => {
    expect(contarMunicipios(puntos)).toEqual([
      { valor: "Bucaramanga", total: 1 },
      { valor: "Girón", total: 2 },
    ]);
  });

  it("filtra por municipio o deja todos", () => {
    expect(puntos.filter((x) => coincideMunicipio(x, "Girón"))).toHaveLength(2);
    expect(puntos.filter((x) => coincideMunicipio(x, ""))).toHaveLength(4);
  });
});

describe("aplicarJurisdiccion", async () => {
  const { aplicarJurisdiccion } = await import("./geovisor-capas-externas");
  const p = (clave: string, lat: number) => ({ clave, numero: "", tipo: "T", detalle: null, municipio: null, estado: null, fecha: null, lat, lon: -73, enlace: "", etapa: "E" });
  const municipioDe = (lat: number) => (lat > 6 ? "Girón" : null);

  it("separa en una capa «por revisar» los puntos de visita fuera de la jurisdicción, sin contarlos en la principal", () => {
    const capas = aplicarJurisdiccion(
      [
        { id: "sinca", nombre: "SINCA 1.0", descripcion: "", puntos: [p("1", 7), p("2", 4)] },
        { id: "sinca-visitas", nombre: "Visitas", descripcion: "", puntos: [p("3", 7), p("4", 4), p("5", 3)] },
      ],
      municipioDe,
    );
    expect(capas.map((c) => [c.id, c.puntos.map((x) => x.clave)])).toEqual([
      ["sinca", ["1"]],
      ["sinca-visitas", ["3"]],
      ["sinca-visitas-fuera", ["4", "5"]],
    ]);
    expect(capas[1].puntos[0].municipioMapa).toBe("Girón");
    expect(capas[2].puntos[0].etapa).toBe("E");
  });

  it("no crea la capa si no hay puntos afuera", () => {
    const capas = aplicarJurisdiccion([{ id: "sinca-visitas", nombre: "Visitas", descripcion: "", puntos: [p("3", 7)] }], municipioDe);
    expect(capas.map((c) => c.id)).toEqual(["sinca-visitas"]);
  });
});
