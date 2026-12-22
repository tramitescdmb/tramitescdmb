import { describe, expect, it } from "vitest";
import { inicioDelDia, siguienteTurno, type Corrida } from "@/lib/red-monitoreo-sincronizacion";

const ahora = new Date("2026-12-22T15:00:00Z");
const hace = (minutos: number) => new Date(ahora.getTime() - minutos * 60_000);
const corrida = (c: Partial<Corrida>): Corrida => ({ id: "x", solicitadoPor: null, iniciadoEn: null, terminadoEn: null, error: null, ...c });

describe("turno de la sincronización", () => {
  it("el día empieza a las 5:00 a. m. de Bogotá", () => {
    expect(inicioDelDia(ahora).toISOString()).toBe("2026-12-22T10:00:00.000Z");
    expect(inicioDelDia(new Date("2026-12-22T09:59:00Z")).toISOString()).toBe("2026-12-21T10:00:00.000Z");
  });

  it("corre una vez al día", () => {
    expect(siguienteTurno([], ahora)).toEqual({ tipo: "programada" });
    expect(siguienteTurno([corrida({ iniciadoEn: hace(1440), terminadoEn: hace(1430) })], ahora)).toEqual({ tipo: "programada" });
    expect(siguienteTurno([corrida({ iniciadoEn: hace(200), terminadoEn: hace(195) })], ahora)).toBeNull();
  });

  it("atiende la solicitud del botón aunque ya haya corrido", () => {
    expect(siguienteTurno([corrida({ id: "b", solicitadoPor: "Prueba" }), corrida({ iniciadoEn: hace(200), terminadoEn: hace(195) })], ahora)).toEqual({ tipo: "solicitada", id: "b" });
  });

  it("no inicia dos a la vez y retoma si la anterior quedó sin cerrar", () => {
    expect(siguienteTurno([corrida({ id: "b" }), corrida({ iniciadoEn: hace(10) })], ahora)).toBeNull();
    expect(siguienteTurno([corrida({ iniciadoEn: hace(70) })], ahora)).toEqual({ tipo: "programada" });
  });

  it("después de un error espera una hora para reintentar", () => {
    expect(siguienteTurno([corrida({ iniciadoEn: hace(20), terminadoEn: hace(19), error: "ORA-12541" })], ahora)).toBeNull();
    expect(siguienteTurno([corrida({ iniciadoEn: hace(61), terminadoEn: hace(60), error: "ORA-12541" })], ahora)).toEqual({ tipo: "programada" });
  });

  it("suspende los reintentos del día después de tres errores, pero atiende el botón", () => {
    const fallidas = [70, 140, 210].map((m) => corrida({ iniciadoEn: hace(m), terminadoEn: hace(m - 1), error: "ORA-01017" }));
    expect(siguienteTurno(fallidas, ahora)).toBeNull();
    expect(siguienteTurno([corrida({ id: "b" }), ...fallidas], ahora)).toEqual({ tipo: "solicitada", id: "b" });
  });
});
