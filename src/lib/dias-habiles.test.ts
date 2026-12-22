import { describe, expect, it } from "vitest";
import {
  festivosColombia,
  festivosColombiaDetalle,
  esFestivo,
  esDiaHabil,
  esFinDeSemana,
  sumarDiasHabiles,
  diasHabilesEntre,
  horasDeJornada,
} from "./dias-habiles";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe("horasDeJornada", () => {
  it("jornada continua: fin menos inicio", () => {
    expect(horasDeJornada({ inicio: "08:00", fin: "17:00" })).toBe(9);
    expect(horasDeJornada({ inicio: "07:30", fin: "16:00" })).toBe(8.5);
  });

  it("jornada partida: suma mañana y tarde (8–12 y 2–6 = 8 h)", () => {
    expect(horasDeJornada({ inicio: "08:00", fin: "12:00", inicioTarde: "14:00", finTarde: "18:00" })).toBe(8);
  });

  it("ignora un bloque de tarde incompleto o inválido", () => {
    expect(horasDeJornada({ inicio: "08:00", fin: "12:00", inicioTarde: "14:00" })).toBe(4);
    expect(horasDeJornada({ inicio: "08:00", fin: "12:00", inicioTarde: "18:00", finTarde: "14:00" })).toBe(4);
  });

  it("horas mal formadas devuelven 0 para ese bloque", () => {
    expect(horasDeJornada({ inicio: "xx", fin: "17:00" })).toBe(0);
  });
});

describe("festivosColombia", () => {
  it("incluye los festivos fijos de 2025", () => {
    const f = festivosColombia(2025);
    expect(f.has("2025-01-01")).toBe(true);
    expect(f.has("2025-05-01")).toBe(true);
    expect(f.has("2025-07-20")).toBe(true);
    expect(f.has("2025-08-07")).toBe(true);
    expect(f.has("2025-12-08")).toBe(true);
    expect(f.has("2025-12-25")).toBe(true);
  });

  it("traslada Reyes al lunes siguiente cuando no cae lunes (2026-01-06 martes → 2026-01-12)", () => {
    const f = festivosColombia(2026);
    expect(f.has("2026-01-06")).toBe(false);
    expect(f.has("2026-01-12")).toBe(true);
  });

  it("incluye Viernes Santo (Semana Santa 2025 = 18 de abril)", () => {
    expect(esFestivo(d("2025-04-18"))).toBe(true);
  });

  it("Virgen de Chiquinquirá (Ley 2578 de 2026) se corre al lunes desde 2026, y no existe antes", () => {
    expect(festivosColombia(2025).has("2025-07-14")).toBe(false);
    expect(festivosColombia(2026).has("2026-07-13")).toBe(true);
    expect(festivosColombia(2027).has("2027-07-12")).toBe(true);
    expect(festivosColombia(2027).has("2027-07-09")).toBe(false);
  });

  it("2027 tiene los 19 festivos de ley, con Semana Santa en marzo y Navidad en sábado", () => {
    expect([...festivosColombia(2027)].sort()).toEqual([
      "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26", "2027-05-01", "2027-05-10",
      "2027-05-31", "2027-06-07", "2027-07-05", "2027-07-12", "2027-07-20", "2027-08-07", "2027-08-16",
      "2027-10-18", "2027-11-01", "2027-11-15", "2027-12-08", "2027-12-25",
    ]);
  });

  it("festivosColombiaDetalle devuelve nombre y fecha en orden", () => {
    const detalle = festivosColombiaDetalle(2027);
    expect(detalle[0]).toEqual({ fecha: "2027-01-01", nombre: "Año Nuevo" });
    expect(detalle.find((f) => f.fecha === "2027-07-12")?.nombre).toBe("Virgen de Chiquinquirá");
    expect(detalle.map((f) => f.fecha)).toEqual([...detalle.map((f) => f.fecha)].sort());
  });
});

describe("esFinDeSemana / esDiaHabil", () => {
  it("sábado y domingo no son hábiles", () => {
    expect(esFinDeSemana(d("2025-01-04"))).toBe(true);
    expect(esFinDeSemana(d("2025-01-05"))).toBe(true);
    expect(esDiaHabil(d("2025-01-04"))).toBe(false);
  });

  it("un jueves normal es hábil", () => {
    expect(esDiaHabil(d("2025-01-02"))).toBe(true);
  });

  it("un festivo entre semana no es hábil", () => {
    expect(esDiaHabil(d("2025-01-01"))).toBe(false);
  });
});

describe("sumarDiasHabiles", () => {
  it("el día de partida no cuenta", () => {
    expect(sumarDiasHabiles(d("2025-01-02"), 1).toISOString().slice(0, 10)).toBe("2025-01-03");
  });

  it("salta fin de semana y el festivo de Reyes (viernes 03 + 1 hábil = martes 07, porque lun 06 es Reyes)", () => {
    expect(sumarDiasHabiles(d("2025-01-03"), 1).toISOString().slice(0, 10)).toBe("2025-01-07");
  });

  it("cuenta 10 días hábiles saltando fines de semana", () => {
    expect(sumarDiasHabiles(d("2025-01-09"), 10).toISOString().slice(0, 10)).toBe("2025-01-23");
  });
});

describe("diasHabilesEntre", () => {
  it("cero si la fecha final no es posterior", () => {
    expect(diasHabilesEntre(d("2025-01-10"), d("2025-01-10"))).toBe(0);
  });

  it("es inverso de sumarDiasHabiles", () => {
    const fin = sumarDiasHabiles(d("2025-02-03"), 15);
    expect(diasHabilesEntre(d("2025-02-03"), fin)).toBe(15);
  });
});

describe("CalendarioLaboral (jornada + días no laborados de la entidad)", () => {
  it("un día compensado de la entidad no cuenta como hábil", () => {
    const cal = { diasNoLaborables: new Set(["2025-01-15"]) };
    expect(esDiaHabil(d("2025-01-15"))).toBe(true);
    expect(esDiaHabil(d("2025-01-15"), cal)).toBe(false);
  });

  it("sumarDiasHabiles salta el día compensado", () => {
    const cal = { diasNoLaborables: new Set(["2025-01-15"]) };
    expect(sumarDiasHabiles(d("2025-01-14"), 1, cal).toISOString().slice(0, 10)).toBe("2025-01-16");
  });

  it("si la entidad labora sábados, el sábado cuenta como hábil", () => {
    const cal = { diasSemana: [1, 2, 3, 4, 5, 6] };
    expect(esDiaHabil(d("2025-01-04"))).toBe(false);
    expect(esDiaHabil(d("2025-01-04"), cal)).toBe(true);
  });

  it("si la entidad no labora viernes, el viernes no es hábil", () => {
    const cal = { diasSemana: [1, 2, 3, 4] };
    expect(esDiaHabil(d("2025-01-03"), cal)).toBe(false);
  });
});
