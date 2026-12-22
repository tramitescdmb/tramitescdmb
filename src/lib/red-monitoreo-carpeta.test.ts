import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const estacion = { id: "AIRE:43", red: "AIRE", codigo: "43", nombre: "=Norte", tipo: null, municipio: "Girón", latitud: 7.1, longitud: -73.1 };
vi.mock("@/lib/db", () => ({
  db: {
    monitoreoEstacion: { findMany: async ({ where }: { where?: { red: string } }) => (!where || where.red === "AIRE" ? [estacion] : []) },
    monitoreoDato: {
      findMany: async ({ where }: { where: { parametro: string } }) =>
        where.parametro === "PM25" ? [{ estacionId: "AIRE:43", fecha: new Date("2026-10-31"), valor: 13.6, horas: 24, menorQue: false }] : [],
    },
    monitoreoRechazo: { findMany: async () => [{ estacionId: "RHC:9", parametro: "NIVEL", fecha: "2005-05-01", valor: "1.2", motivo: "Sin estación" }] },
  },
}));

import { carpetaActualizada, escribirCarpetaRed } from "./red-monitoreo-carpeta";

let raiz: string;
beforeAll(async () => {
  raiz = await fs.mkdtemp(path.join(os.tmpdir(), "red-"));
  vi.stubEnv("ALMACEN_LOCAL_DIR", raiz);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await fs.rm(raiz, { recursive: true });
});

it("escribe una carpeta por red con datos y metadatos, sin dejar temporales", async () => {
  expect(await carpetaActualizada()).toBeNull();
  await escribirCarpetaRed();
  const base = path.join(raiz, "documentos", "RedMonitoreo");
  const leer = (r: string) => fs.readFile(path.join(base, r), "utf8");
  expect(await leer("CalidadDelAire/datos/PM25.csv")).toContain("43;'=Norte;2026-10-31;13,6;24;");
  expect(await leer("CalidadDelAire/metadatos/parametros.csv")).toContain(";1;1;2026-10-31;2026-10-31");
  expect(await leer("Hidrometeorologia/metadatos/rechazados.csv")).toContain("9;;NIVEL;2005-05-01;1,2;Sin estación");
  expect((await fs.readdir(base)).sort()).toEqual(["CalidadDelAire", "CorrientesHidricas", "Hidrometeorologia"]);
  expect((await fs.readdir(base, { recursive: true })).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  expect(await carpetaActualizada()).toBeInstanceOf(Date);
});
