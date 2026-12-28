import { describe, expect, it } from "vitest";
import { textoVence } from "@/components/gecon/LeTocaHacer";
import { anclaDelPaso } from "@/lib/gecon-avance-expediente";

describe("Le toca hacer y Paso actual (28-dic-2026)", () => {
  const limite = new Date("2026-12-30T12:00:00");
  it("dice «Vence hoy» en vez de «vencido hace 0 días»", () => {
    expect(textoVence({ limite, vencido: true, diasHabiles: 0 })).toBe("Vence hoy");
    expect(textoVence({ limite, vencido: false, diasHabiles: 0 })).toBe("Vence hoy");
    expect(textoVence({ limite, vencido: true, diasHabiles: 2 })).toBe("Vencida hace 2 días hábiles");
    expect(textoVence({ limite, vencido: false, diasHabiles: 1 })).toBe("Vence en 1 día hábil");
    expect(textoVence(null)).toBeNull();
  });

  it("el número del contrato y SECOP II llevan a su bloque; la revisión del Jefe, al grupo de Contratación", () => {
    const anclas = { porFo80: { 4: "fila-4", 36: "fila-36" }, porGrupo: { CONTRATACION: "grupo-CONTRATACION" } };
    expect(anclaDelPaso("Asignar número y fecha del contrato", anclas)).toBe("datos-contrato");
    expect(anclaDelPaso("Proceso y contrato electrónico en SECOP II", anclas)).toBe("secop-ii");
    expect(anclaDelPaso("Revisar y aprobar análisis del sector, estudio previo y anexo", anclas)).toBe("grupo-CONTRATACION");
    expect(anclaDelPaso("Expedir el registro presupuestal", anclas)).toBe("fila-36");
    expect(anclaDelPaso("Generar el memorando", anclas)).toBeNull();
  });
});
