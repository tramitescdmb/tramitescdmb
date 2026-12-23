import { expect, it } from "vitest";
import { nombresDeHojas } from "./excel";

it("los nombres de las hojas son válidos para Excel y no se repiten", () => {
  const largos = nombresDeHojas(["Promedio de PM2.5, por mes del año", "Promedio de PM2.5, por mes del año", "NO3/NO2: [prueba]", "Resumen", ""]);
  expect(new Set(largos.map((n) => n.toLowerCase())).size).toBe(5);
  expect(largos.every((n) => n.length <= 31 && !/[\\/?*[\]:]/.test(n))).toBe(true);
  expect(largos[3]).toBe("Resumen (2)");
});
