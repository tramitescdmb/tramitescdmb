import { beforeEach, describe, expect, it, vi } from "vitest";

let ocupado = false;
const transaccion = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
  const libre = !ocupado;
  if (libre) ocupado = true;
  try {
    return await fn({ $queryRaw: async () => [{ libre }] });
  } finally {
    if (libre) ocupado = false;
  }
});
vi.mock("@/lib/db", () => ({ db: { $transaction: transaccion } }));

const { lotesPorCorreo } = await import("@/lib/alertas-correo");
const { sinSimultaneos } = await import("@/lib/bloqueo-proceso");
type Alerta = import("@/lib/alertas-correo").Alerta;

const alerta = (clave: string, urgente = false): Alerta => ({ evento: "PQRSD_POR_VENCER", modulo: "SGDEA", clave, grupo: "PQRSD", texto: clave, ruta: "/", urgente });

describe("resumen de alertas por correo", () => {
  beforeEach(() => {
    ocupado = false;
  });

  it("envía un solo lote a dos usuarios con el mismo correo, sin repetir alertas y con las vencidas primero", () => {
    const lotes = lotesPorCorreo(
      new Map([
        ["u1", [alerta("a"), alerta("b", true)]],
        ["u2", [alerta("a"), alerta("c")]],
      ]),
      new Map([
        ["u1", "x@ejemplo.org"],
        ["u2", "x@ejemplo.org"],
      ]),
      new Set()
    );
    expect(lotes).toHaveLength(1);
    expect(lotes[0]!.nuevas.map((a) => a.clave)).toEqual(["b", "a", "c"]);
  });

  it("omite lo ya enviado a ese correo y a quien no tiene correo", () => {
    const porUsuario = new Map([
      ["u1", [alerta("a")]],
      ["u2", [alerta("a")]],
      ["u3", [alerta("a")]],
    ]);
    const correos = new Map([
      ["u1", "x@ejemplo.org"],
      ["u2", "y@ejemplo.org"],
    ]);
    expect(lotesPorCorreo(porUsuario, correos, new Set(["a|x@ejemplo.org"])).map((l) => l.correo)).toEqual(["y@ejemplo.org"]);
  });

  it("no ejecuta dos veces a la vez el mismo proceso y libera el bloqueo aunque falle", async () => {
    const tarea = vi.fn(() => new Promise<string>((r) => setTimeout(() => r("listo"), 10)));
    expect(await Promise.all([sinSimultaneos("p", tarea), sinSimultaneos("p", tarea)])).toEqual(["listo", null]);
    expect(tarea).toHaveBeenCalledTimes(1);
    await expect(sinSimultaneos("p", () => Promise.reject(new Error("falla")))).rejects.toThrow("falla");
    expect(await sinSimultaneos("p", tarea)).toBe("listo");
  });
});
