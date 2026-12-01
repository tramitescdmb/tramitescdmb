import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  resoluciones: [] as { nroSolicitud: number }[],
  operaciones: [] as string[],
  visitasCreadas: [] as unknown[],
  etapasCreadas: [] as unknown[],
}));

vi.mock("@/lib/db", () => ({
  db: {
    sincaResolucion: { findMany: async () => estado.resoluciones },
    sincaVisita: {
      deleteMany: () => (estado.operaciones.push("borrar-visitas"), "op"),
      createMany: ({ data }: { data: unknown[] }) => (estado.operaciones.push("crear-visitas"), estado.visitasCreadas.push(...data), "op"),
    },
    sincaEtapa: {
      deleteMany: () => (estado.operaciones.push("borrar-etapas"), "op"),
      createMany: ({ data }: { data: unknown[] }) => (estado.operaciones.push("crear-etapas"), estado.etapasCreadas.push(...data), "op"),
    },
    $transaction: async (ops: unknown[]) => ops,
  },
}));

const { gmsSinca, fechaOracle, parseArchivoVisitas, ordenarVisitas, cargarVisitasSinca } = await import("./sinca-visitas");

describe("gmsSinca", () => {
  it("convierte la solicitud 34718 (7°18'7,5'' N, -72°52'29,7'')", () => {
    expect(gmsSinca("7", "18", "7,5", false)).toBeCloseTo(7.302083, 6);
    expect(gmsSinca("-72", "52", "29.7", true)).toBeCloseTo(-72.874917, 6);
  });

  it("el signo de los grados aplica a toda la longitud y sin signo se toma occidente", () => {
    expect(gmsSinca("-73", "30", "0", true)).toBe(-73.5);
    expect(gmsSinca("73", "30", "0", true)).toBe(-73.5);
  });

  it("acepta decimales sin cero inicial como los muestra Oracle", () => {
    expect(gmsSinca("7", "0", ".5", false)).toBeCloseTo(7 + 0.5 / 3600, 9);
    expect(gmsSinca("7", "0", ",5", false)).toBeCloseTo(7 + 0.5 / 3600, 9);
  });

  it("rechaza valores inválidos sin corregirlos", () => {
    expect(gmsSinca("7", "60", "0", false)).toBeNull();
    expect(gmsSinca("7", "10", "61", false)).toBeNull();
    expect(gmsSinca("95", "0", "0", false)).toBeNull();
    expect(gmsSinca("abc", "0", "0", false)).toBeNull();
    expect(gmsSinca(null, "0", "0", false)).toBeNull();
  });
});

describe("fechaOracle", () => {
  it("lee la fecha como hora de Colombia", () => {
    expect(fechaOracle("2015-03-04 00:00:00")?.toISOString()).toBe("2015-03-04T05:00:00.000Z");
    expect(fechaOracle("2015-03-04")?.toISOString()).toBe("2015-03-04T05:00:00.000Z");
    expect(fechaOracle("04/03/2015")).toBeNull();
    expect(fechaOracle(null)).toBeNull();
  });
});

const ARCHIVO = [
  "V|34718|2014-05-02 00:00:00|7|18|7.5|-72|52|29.7|3400",
  "V|34718|2012-01-10 00:00:00|7|18|7|-72|52|29|",
  "V|500|2010-01-01 00:00:00|7|70|0|-73|0|0|",
  "V|600|2010-01-01 00:00:00|4|36|0|-74|5|0|2600",
  "E|34718|SEGUIMIENTO CONCESIONES|2016-08-01 00:00:00",
  "E|999|ARCHIVADO|",
  "SP2-0310: mensaje de sqlplus",
  "",
].join("\n");

describe("parseArchivoVisitas", () => {
  it("lee visitas y etapas, guarda lo crudo y marca las inválidas y fuera de zona", () => {
    const r = parseArchivoVisitas(ARCHIVO);
    expect(r.visitas).toHaveLength(4);
    expect(r.etapas).toEqual([
      { nroSolicitud: 34718, etapa: "SEGUIMIENTO CONCESIONES", fecha: new Date("2016-08-01T05:00:00Z") },
      { nroSolicitud: 999, etapa: "ARCHIVADO", fecha: null },
    ]);
    expect(r.ilegibles).toBe(1);

    const [v1, v2, invalida, bogota] = r.visitas;
    expect(v1).toMatchObject({ nroSolicitud: 34718, latSegundos: "7.5", lonGrados: "-72", altitud: "3400", enZona: true });
    expect(v1.lat).toBeCloseTo(7.302083, 5);
    expect(v2.altitud).toBeNull();
    expect(invalida).toMatchObject({ lat: null, lon: null, latMinutos: "70", enZona: false });
    expect(bogota.enZona).toBe(false);
    expect(bogota.lat).toBeCloseTo(4.6, 5);
  });
});

describe("ordenarVisitas", () => {
  it("pone primero la más reciente y deja al final las que no tienen fecha", () => {
    const vs = [
      { id: 1, fechaVisita: new Date("2012-01-01") },
      { id: 2, fechaVisita: null },
      { id: 3, fechaVisita: new Date("2014-01-01") },
    ];
    expect(ordenarVisitas(vs).map((v) => v.id)).toEqual([3, 1, 2]);
  });
});

describe("cargarVisitasSinca", () => {
  beforeEach(() => {
    estado.resoluciones = [{ nroSolicitud: 34718 }, { nroSolicitud: 600 }, { nroSolicitud: 1 }];
    estado.operaciones = [];
    estado.visitasCreadas = [];
    estado.etapasCreadas = [];
  });

  it("reemplaza visitas y etapas e informa el cruce con el histórico", async () => {
    const r = await cargarVisitasSinca(ARCHIVO);
    expect(r).toMatchObject({
      ok: true,
      visitasRecibidas: 4,
      visitasValidas: 3,
      visitasInvalidas: 1,
      visitasFueraDeZona: 1,
      solicitudesConVisita: 3,
      solicitudesEnHistorico: 2,
      etapasRecibidas: 2,
      etapasEnHistorico: 1,
      lineasIlegibles: 1,
    });
    expect(estado.operaciones).toEqual(["borrar-visitas", "crear-visitas", "borrar-etapas", "crear-etapas"]);
    expect(estado.visitasCreadas).toHaveLength(4);
    expect(estado.etapasCreadas).toHaveLength(2);
  });

  it("no toca nada si el archivo no trae visitas", async () => {
    const r = await cargarVisitasSinca("E|1|X|\nORA-00942: table or view does not exist");
    expect(r.ok).toBe(false);
    expect(estado.operaciones).toEqual([]);
  });

  it("sin líneas de etapa conserva las etapas cargadas antes", async () => {
    await cargarVisitasSinca("V|1|2020-01-01|7|0|0|-73|0|0|");
    expect(estado.operaciones).toEqual(["borrar-visitas", "crear-visitas"]);
  });
});
