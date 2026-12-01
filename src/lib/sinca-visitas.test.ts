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

const { gmsSinca, fechaOracle, parseArchivoVisitas, cargarVisitasSinca } = await import("./sinca-visitas");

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

const DATOS = [
  "V|34718|2014-05-02 00:00:00|7|18|7.5|-72|52|29.7|3400|S",
  "V|34718|2012-01-10 00:00:00|7|18|7|-72|52|29||N",
  "V|500|2010-01-01 00:00:00|7|70|0|-73|0|0||S",
  "V|600|2010-01-01 00:00:00|4|36|0|-74|5|0|2600|N",
  "E|34718|SEGUIMIENTO CONCESIONES|2016-08-01 00:00:00",
  "E|999|ARCHIVADO|",
];
const ARCHIVO = [...DATOS, "", "FIN|4|2", ""].join("\n");

describe("parseArchivoVisitas", () => {
  it("lee visitas y etapas, guarda lo crudo y marca las inválidas y fuera de zona", () => {
    const r = parseArchivoVisitas(ARCHIVO);
    expect(r.visitas).toHaveLength(4);
    expect(r.etapas).toEqual([
      { nroSolicitud: 34718, etapa: "SEGUIMIENTO CONCESIONES", fecha: new Date("2016-08-01T05:00:00Z") },
      { nroSolicitud: 999, etapa: "ARCHIVADO", fecha: null },
    ]);
    expect(r.ilegibles).toBe(0);
    expect(r.fin).toEqual({ visitas: 4, etapas: 2 });

    const [v1, v2, invalida, bogota] = r.visitas;
    expect(v1).toMatchObject({ nroSolicitud: 34718, latSegundos: "7.5", lonGrados: "-72", altitud: "3400", enZona: true, esUltima: true });
    expect(v2.esUltima).toBe(false);
    expect(v1.lat).toBeCloseTo(7.302083, 5);
    expect(v2.altitud).toBeNull();
    expect(invalida).toMatchObject({ lat: null, lon: null, latMinutos: "70", enZona: false });
    expect(bogota.enZona).toBe(false);
    expect(bogota.lat).toBeCloseTo(4.6, 5);
  });

  it("cuenta como ilegibles las líneas extrañas y lo que venga después de FIN", () => {
    expect(parseArchivoVisitas([...DATOS, "SP2-0310: mensaje", "FIN|4|2"].join("\n")).ilegibles).toBe(1);
    const r = parseArchivoVisitas([...DATOS, "FIN|4|2", "V|1|2020-01-01|7|0|0|-73|0|0||S"].join("\n"));
    expect(r.fin).toBeNull();
    expect(r.ilegibles).toBe(1);
    expect(parseArchivoVisitas("V|1|2020-01-01|7|0|0|-73|0|0|").ilegibles).toBe(1);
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
      visitasUltimas: 2,
      solicitudesConVisita: 3,
      solicitudesEnHistorico: 2,
      etapasRecibidas: 2,
      etapasEnHistorico: 1,
      lineasIlegibles: 0,
    });
    expect(estado.operaciones).toEqual(["borrar-visitas", "crear-visitas", "borrar-etapas", "crear-etapas"]);
    expect(estado.visitasCreadas).toHaveLength(4);
    expect(estado.etapasCreadas).toHaveLength(2);
  });

  it.each([
    ["sin línea FIN (archivo incompleto)", DATOS.join("\n")],
    ["con cantidades que no cuadran", [...DATOS.slice(1), "FIN|4|2"].join("\n")],
    ["con mensajes de sqlplus", [...DATOS, "ORA-01555: snapshot too old", "FIN|4|2"].join("\n")],
    ["sin etapas", [DATOS[0], "FIN|1|0"].join("\n")],
    ["sin visitas", [DATOS[4], "FIN|0|1"].join("\n")],
  ])("no toca nada %s", async (_caso, contenido) => {
    const r = await cargarVisitasSinca(contenido);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no se cambió nada/);
    expect(estado.operaciones).toEqual([]);
  });
});
