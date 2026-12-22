import { beforeEach, describe, expect, it, vi } from "vitest";

const actualizar = vi.fn((datos: unknown) => Promise.resolve(datos));
vi.mock("@/lib/db", () => ({ db: { cuentaCorreoCaptura: { update: actualizar, findMany: vi.fn() } } }));
vi.mock("@/lib/correo-microsoft", () => ({ prepararEnvio: vi.fn(async () => null) }));
const capturar = vi.fn();
vi.mock("@/lib/captura-correo", () => ({ capturarCorreo: capturar }));

const { revisarCuentaCaptura, prepararCuentaCaptura } = await import("@/lib/captura-correo-cuentas");

const cuenta = {
  id: "c1",
  correo: "ventanilla@ejemplo.org",
  activa: true,
  capturaEntrada: true,
  capturaSalida: false,
  carpetaEntrada: "Radicar recibidos",
  carpetaSalida: "Radicar enviados",
  dependenciaId: null,
  serieId: null,
  subserieId: null,
  creadaPorId: "u1",
};

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

/** Buzón simulado: carpeta vigilada con dos mensajes y su subcarpeta «Radicados». */
function buzon(opciones: { carpeta?: boolean; mensajes?: string[] } = {}) {
  const movidos: string[] = [];
  const graph = vi.fn(async (ruta: string, solicitud?: { method?: string; body?: string }) => {
    if (ruta.includes("/childFolders") && solicitud?.method === "POST") return json({ id: "radicados" });
    if (ruta.includes("totalItemCount")) return json({ totalItemCount: 3 });
    if (ruta.endsWith("/mailFolders") && solicitud?.method === "POST") return json({ id: "folder-vigilada" });
    if (ruta.includes("/folder-vigilada/childFolders")) return json({ value: [] });
    if (ruta.includes("/inbox/childFolders")) return json({ value: [] });
    if (ruta.includes("/mailFolders?")) return json({ value: opciones.carpeta === false ? [] : [{ id: "folder-vigilada", displayName: "Radicar recibidos" }] });
    if (ruta.includes("/folder-vigilada/messages?")) return json({ value: (opciones.mensajes ?? ["m1", "m2"]).map((id) => ({ id })) });
    if (ruta.endsWith("/move")) {
      movidos.push(ruta.split("/messages/")[1]!.split("/")[0]!);
      return json({});
    }
    return new Response("From: a@b.co\r\n\r\nx");
  });
  return { graph, movidos };
}

describe("revisión de cuentas de correo gestionadas", () => {
  beforeEach(() => {
    actualizar.mockClear();
    capturar.mockReset();
  });

  it("registra solo lo que hay en la carpeta vigilada y lo mueve a «Radicados»", async () => {
    capturar.mockResolvedValueOnce({ estado: "CAPTURADO" }).mockResolvedValueOnce({ estado: "REPETIDO" });
    const { graph, movidos } = buzon();
    const r = await revisarCuentaCaptura(cuenta, { graph });
    expect(r).toMatchObject({ ok: true, capturados: 1, repetidos: 1, fallidos: 0 });
    expect(movidos).toEqual(["m1", "m2"]);
    expect(graph.mock.calls.some((c) => String(c[0]).includes("/inbox/messages"))).toBe(false);
    expect(actualizar.mock.calls[0]![0]).toMatchObject({ where: { id: "c1" }, data: { ultimaRevisionOk: true } });
  });

  it("si la carpeta no existe la crea y sigue la revisión", async () => {
    capturar.mockResolvedValue({ estado: "CAPTURADO" });
    const { graph, movidos } = buzon({ carpeta: false, mensajes: [] });
    const r = await revisarCuentaCaptura(cuenta, { graph });
    expect(r.ok).toBe(true);
    expect(graph.mock.calls.some((c) => String(c[0]).endsWith("/mailFolders") && (c[1] as { method?: string } | undefined)?.method === "POST")).toBe(true);
    expect(movidos).toEqual([]);
  });

  it("si Microsoft niega el acceso lo informa", async () => {
    const r = await revisarCuentaCaptura(cuenta, { graph: vi.fn(async () => json({}, 403)) });
    expect(r.ok).toBe(false);
    expect(r.mensaje).toMatch(/Mail\.ReadWrite/);
  });

  it("un mensaje que no se puede registrar se queda en la carpeta para reintentarlo", async () => {
    capturar.mockRejectedValueOnce(new Error("falla"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { graph, movidos } = buzon({ mensajes: ["m1"] });
    const r = await revisarCuentaCaptura(cuenta, { graph });
    expect(r.fallidos).toBe(1);
    expect(movidos).toEqual([]);
  });

  it("sin correo institucional configurado informa el motivo", async () => {
    const r = await revisarCuentaCaptura(cuenta, null);
    expect(r.ok).toBe(false);
    expect(r.mensaje).toMatch(/no está configurado/);
  });

  it("preparar el buzón crea las carpetas que faltan sin leer ningún mensaje", async () => {
    const { graph } = buzon({ carpeta: false });
    const r = await prepararCuentaCaptura(cuenta, { graph });
    expect(r.ok).toBe(true);
    expect(r.carpetas[0]).toMatchObject({ nombre: "Radicar recibidos", creada: true, pendientes: 3 });
    expect(r.mensaje).toMatch(/creada/);
    expect(capturar).not.toHaveBeenCalled();
    expect(graph.mock.calls.some((c) => String(c[0]).includes("/messages"))).toBe(false);
  });
});
