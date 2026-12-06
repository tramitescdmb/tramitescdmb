import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { cargaPorResponsable, filtrarFilas, fueRechazado, inicioMesColombia, ordenarFilas, responsablesParaCarga, semaforoDe } = await import(
  "@/lib/gecon-seguimiento"
);
type Fila = Parameters<typeof filtrarFilas>[0][number];

const fila = (p: Partial<Fila> & { id: string }): Fila => ({
  href: `/contratacion/expedientes/${p.id}`,
  etiqueta: p.id,
  objeto: "Apoyo profesional",
  dependenciaId: "dep1",
  dependencia: "Subdirección",
  asignados: [],
  paso: "Expedir el CDP",
  responsable: "—",
  responsables: [],
  desde: null,
  diasEnPaso: null,
  limite: null,
  semaforo: "VERDE",
  ...p,
});

describe("semáforo del paso", () => {
  it("rojo vencido, ámbar hoy o el siguiente día hábil, verde en término, gris sin término", () => {
    expect(semaforoDe({ vencido: true, diasHabiles: 0 })).toBe("ROJO");
    expect(semaforoDe({ vencido: false, diasHabiles: 0 })).toBe("AMBAR");
    expect(semaforoDe({ vencido: false, diasHabiles: 1 })).toBe("AMBAR");
    expect(semaforoDe({ vencido: false, diasHabiles: 2 })).toBe("VERDE");
    expect(semaforoDe(null)).toBe("GRIS");
  });
});

describe("contratos en curso", () => {
  const filas = [
    fila({ id: "verde", semaforo: "VERDE", limite: new Date("2026-12-10"), dependenciaId: "dep2", asignados: [{ id: "u1", nombre: "Ana" }] }),
    fila({ id: "gris", semaforo: "GRIS", paso: "Evaluar idoneidad", desde: new Date("2026-11-01") }),
    fila({ id: "rojo-reciente", semaforo: "ROJO", limite: new Date("2026-12-04") }),
    fila({ id: "rojo-viejo", semaforo: "ROJO", limite: new Date("2026-12-01") }),
    fila({ id: "ambar", semaforo: "AMBAR", limite: new Date("2026-12-07") }),
  ];

  it("ordena: vencidos (el más atrasado primero), por vencer, en término y sin término", () => {
    expect(ordenarFilas(filas).map((f) => f.id)).toEqual(["rojo-viejo", "rojo-reciente", "ambar", "verde", "gris"]);
  });

  it("filtra por dependencia, personal asignado, paso y semáforo", () => {
    expect(filtrarFilas(filas, { dependencia: "dep2" }).map((f) => f.id)).toEqual(["verde"]);
    expect(filtrarFilas(filas, { asignado: "u1" }).map((f) => f.id)).toEqual(["verde"]);
    expect(filtrarFilas(filas, { paso: "Evaluar idoneidad" }).map((f) => f.id)).toEqual(["gris"]);
    expect(filtrarFilas(filas, { semaforo: "ROJO" })).toHaveLength(2);
    expect(filtrarFilas(filas, {})).toHaveLength(5);
  });
});

describe("carga por responsable", () => {
  it("cuenta pasos, vencidos y por vencer por persona o rol; los de más vencidos primero", () => {
    const ana = { clave: "u1", nombre: "Ana", esRol: false };
    const presupuesto = { clave: "rol:GECON:PRESUPUESTO", nombre: "Rol de GECON: Presupuesto", esRol: true };
    const carga = cargaPorResponsable([
      fila({ id: "a", semaforo: "VERDE", responsables: [ana] }),
      fila({ id: "b", semaforo: "AMBAR", responsables: [ana] }),
      fila({ id: "c", semaforo: "ROJO", responsables: [presupuesto] }),
      fila({ id: "d", semaforo: "ROJO", paso: null, responsables: [ana] }),
    ]);
    expect(carga).toEqual([
      { ...presupuesto, pasos: 1, vencidos: 1, porVencer: 0 },
      { ...ana, pasos: 2, vencidos: 0, porVencer: 1 },
    ]);
  });

  it("toma las personas del paso o el rol de GECON", () => {
    const datos = {
      asignadoA: { id: "m", nombre: "Manual" },
      anterior: { id: "p", nombre: "Previo" },
      asignados: [{ id: "a", nombre: "Abogado" }],
      supervisores: [{ id: "s", nombre: "Supervisor" }],
    };
    expect(responsablesParaCarga({ asignacion: "MANUAL", cargoClave: null }, datos).map((r) => r.clave)).toEqual(["m"]);
    expect(responsablesParaCarga({ asignacion: "PERSONAL_ASIGNADO", cargoClave: null }, datos).map((r) => r.clave)).toEqual(["a"]);
    expect(responsablesParaCarga({ asignacion: "RESPONSABLE_PASO_ANTERIOR", cargoClave: null }, datos).map((r) => r.clave)).toEqual(["p"]);
    expect(responsablesParaCarga({ asignacion: "SUPERVISOR", cargoClave: null }, datos).map((r) => r.clave)).toEqual(["s"]);
    expect(responsablesParaCarga({ asignacion: "CARGO", cargoClave: "GECON:PRESUPUESTO" }, datos)).toEqual([
      { clave: "rol:GECON:PRESUPUESTO", nombre: "Rol de GECON: Presupuesto", esRol: true },
    ]);
    expect(responsablesParaCarga({ asignacion: "MANUAL", cargoClave: null }, { ...datos, asignadoA: null })).toEqual([]);
  });
});

describe("rechazos y mes", () => {
  it("el flujo rechazado termina en «Rechazar…» (PAA o CDP)", () => {
    expect(fueRechazado({ ejecuciones: [{ resultado: "Solicitudes enviadas" }, { resultado: "Rechazar: no hay disponibilidad presupuestal" }] })).toBe(true);
    expect(fueRechazado({ ejecuciones: [{ resultado: "CDP expedido" }] })).toBe(false);
    expect(fueRechazado({ ejecuciones: [] })).toBe(false);
    expect(fueRechazado(undefined)).toBe(false);
  });

  it("el mes empieza a medianoche de Colombia", () => {
    expect(inicioMesColombia(new Date("2026-12-06T22:00:00Z")).toISOString()).toBe("2026-12-01T05:00:00.000Z");
    // 1-dic a las 3:00 UTC todavía es 30-nov en Colombia.
    expect(inicioMesColombia(new Date("2026-12-01T03:00:00Z")).toISOString()).toBe("2026-11-01T05:00:00.000Z");
  });
});
