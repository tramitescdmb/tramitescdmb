import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { avanceValido, opcionFinalizar } from "@/lib/reglas-estado";
import { puedeGestionarPaso } from "@/lib/cargos";

type Paso = { numero: number; titulo: string; responsables: string[]; esDecision: boolean; opciones: { siguientePaso: number | null; resultado: string }[] | null };
type Tramite = {
  documentosRequeridos: { orden: number; obligatorio: boolean; notas?: string | null }[];
  flujos: { codigo: string; pasos: Paso[] }[];
};

const leer = (codigo: string): Tramite => JSON.parse(readFileSync(`data/tramites/${codigo}.json`, "utf-8"));

describe("Concesión de aguas (M-DA-PR21) y Ocupación de cauces (M-DA-PR39)", () => {
  it("solo exige al radicar los requisitos que aplican a toda solicitud", () => {
    const pr21 = leer("M-DA-PR21").documentosRequeridos.filter((d) => d.obligatorio).map((d) => d.orden);
    expect(pr21).toEqual([1, 2, 3, 8]);
    const pr39 = leer("M-DA-PR39").documentosRequeridos.filter((d) => d.obligatorio).map((d) => d.orden);
    expect(pr39).toEqual([1, 2, 10, 11, 12]);
  });

  it("las decisiones llevan a un paso existente o cierran el trámite", () => {
    for (const codigo of ["M-DA-PR21", "M-DA-PR39"]) {
      for (const flujo of leer(codigo).flujos) {
        const numeros = new Set(flujo.pasos.map((p) => p.numero));
        for (const p of flujo.pasos.filter((x) => x.esDecision)) {
          for (const o of p.opciones ?? []) {
            if (o.siguientePaso != null) expect(numeros.has(o.siguientePaso)).toBe(true);
            expect(avanceValido(flujo.pasos, p.numero, o.siguientePaso, o.resultado)).toBe(true);
          }
        }
      }
    }
  });

  it("el archivo pasa por la notificación y allí se finaliza conservando el estado", () => {
    const pr21 = leer("M-DA-PR21").flujos[0]!.pasos;
    expect(pr21.find((p) => p.numero === 8)!.opciones!.find((o) => o.resultado === "ARCHIVADO")!.siguientePaso).toBe(9);
    const pr39 = leer("M-DA-PR39").flujos[0]!.pasos;
    expect(pr39.find((p) => p.numero === 6)!.opciones!.find((o) => o.resultado === "ARCHIVADO")!.siguientePaso).toBe(7);
    expect(opcionFinalizar(pr39, 7, "ARCHIVADO")).toEqual({ puede: true, resultados: [] });
  });

  it("la ventanilla de trámites ambientales puede completar la radicación de la concesión", () => {
    for (const flujo of leer("M-DA-PR21").flujos) {
      const paso1 = flujo.pasos.find((p) => p.numero === 1)!;
      expect(puedeGestionarPaso({ rol: "FUNCIONARIO", cargos: ["Servidor(a) de Ventanilla de Trámites Ambientales"] }, paso1.responsables)).toBe(true);
    }
  });
});
