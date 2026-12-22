import { describe, expect, it } from "vitest";
import { faltaVisitaParaCompletar, pasoDeRegistroVisita, visitaRegistradaParaPaso } from "@/lib/temas-visita";

// Concesión de aguas (M-DA-PR21): programar en el 4, visita en el 6.
const pr21 = [
  { numero: 3, titulo: "ELABORAR AUTO DE INICIO DEL TRÁMITE" },
  { numero: 4, titulo: "NOTIFICAR EL AUTO DE TRÁMITE, ENTREGAR EL AVISO Y PROGRAMAR VISITA" },
  { numero: 5, titulo: "PUBLICAR AVISOS DEL TRÁMITE DE LA CONCESIÓN DE AGUA" },
  { numero: 6, titulo: "REALIZAR VISITA TÉCNICA Y ELABORAR CONCEPTO TÉCNICO" },
  { numero: 7, titulo: "REVISAR Y DAR VISTO BUENO AL CONCEPTO TÉCNICO" },
  { numero: 8, titulo: "ELABORAR RESOLUCIÓN", esDecision: true },
];

describe("hoja de visita en el paso de visita", () => {
  it("la hoja registrada antes de tiempo queda en el paso de «realizar visita»", () => {
    expect(pasoDeRegistroVisita(pr21, 4)).toBe(6);
    expect(pasoDeRegistroVisita(pr21, 5)).toBe(6);
    expect(pasoDeRegistroVisita(pr21, 6)).toBe(6);
    expect(pasoDeRegistroVisita(pr21, 7)).toBe(7);
  });

  it("el paso de visita no se completa sin hoja", () => {
    const paso6 = pr21.find((p) => p.numero === 6);
    expect(faltaVisitaParaCompletar(pr21, paso6, [])).toBe(true);
    expect(faltaVisitaParaCompletar(pr21, paso6, [{ pasoNumero: 6 }])).toBe(false);
    // Hojas anteriores al cambio, anotadas en el 4 o el 5, cuentan para el 6.
    expect(faltaVisitaParaCompletar(pr21, paso6, [{ pasoNumero: 5 }])).toBe(false);
    expect(faltaVisitaParaCompletar(pr21, paso6, [{ pasoNumero: 7 }])).toBe(true);
  });

  it("no aplica a otros pasos ni a decisiones", () => {
    expect(faltaVisitaParaCompletar(pr21, pr21.find((p) => p.numero === 4), [])).toBe(false);
    expect(faltaVisitaParaCompletar(pr21, pr21.find((p) => p.numero === 7), [])).toBe(false);
    expect(faltaVisitaParaCompletar(pr21, { numero: 9, titulo: "VISITA Y DECISIÓN", esDecision: true }, [])).toBe(false);
  });

  it("con dos pasos de visita, la hoja del primero no cubre el segundo", () => {
    const pasos = [
      { numero: 2, titulo: "REALIZAR VISITA DE VERIFICACIÓN" },
      { numero: 3, titulo: "OTRO" },
      { numero: 4, titulo: "REALIZAR VISITA DE SEGUIMIENTO" },
    ];
    expect(visitaRegistradaParaPaso(pasos, [{ pasoNumero: 2 }], 4)).toBe(false);
    expect(visitaRegistradaParaPaso(pasos, [{ pasoNumero: 3 }], 4)).toBe(true);
  });
});
