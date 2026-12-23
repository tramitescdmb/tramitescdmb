import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
const { aplicarRetencion } = await import("./sgdea-respaldo");

afterEach(() => vi.restoreAllMocks());

it("una copia vencida que no se puede borrar se informa y no impide borrar las demás", async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "copias-"));
  const nombres = ["20261201-013000", "20261202-013000", "20261221-013000", "20261222-013000", "20261223-013000"];
  for (const n of nombres) {
    await fs.mkdir(path.join(base, n));
    await fs.utimes(path.join(base, n), new Date(0), new Date(0));
  }
  const rm = fs.rm.bind(fs);
  vi.spyOn(fs, "rm").mockImplementation(async (ruta, o) => {
    if (String(ruta).endsWith("20261202-013000")) throw new Error("EACCES");
    return rm(ruta, o);
  });
  expect(await aplicarRetencion(base)).toEqual(["20261202-013000"]);
  expect((await fs.readdir(base)).sort()).toEqual(nombres.slice(1));
  await rm(base, { recursive: true });
});
