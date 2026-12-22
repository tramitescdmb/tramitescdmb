import { describe, expect, it } from "vitest";
import { configGlpi, crearCasoGlpi, ErrorGlpi } from "@/lib/glpi";

const CFG = { url: "http://glpi.local/apirest.php", appToken: "app-123", userToken: "user-456" };

type Llamada = { url: string; init: RequestInit };

function falsoGlpi(respuestas: Record<string, () => Response>) {
  const llamadas: Llamada[] = [];
  const f = async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    const clave = Object.keys(respuestas).find((k) => url.endsWith(k));
    if (!clave) throw new TypeError("fetch failed");
    return respuestas[clave]();
  };
  return { f, llamadas };
}

const json = (cuerpo: unknown, status = 200) => () => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

describe("configuración de GLPI", () => {
  it("exige la dirección y los dos tokens, y completa /apirest.php", () => {
    expect(configGlpi({})).toBeNull();
    expect(configGlpi({ GLPI_URL: "http://192.168.7.80", GLPI_APP_TOKEN: "a" })).toBeNull();
    expect(configGlpi({ GLPI_URL: "http://192.168.7.80/", GLPI_APP_TOKEN: " a ", GLPI_USER_TOKEN: "u" })).toEqual({ url: "http://192.168.7.80/apirest.php", appToken: "a", userToken: "u" });
    expect(configGlpi({ GLPI_URL: "http://192.168.7.80/apirest.php/", GLPI_APP_TOKEN: "a", GLPI_USER_TOKEN: "u" })?.url).toBe("http://192.168.7.80/apirest.php");
  });
});

describe("crearCasoGlpi", () => {
  it("inicia sesión con los tokens, crea el requerimiento y cierra la sesión", async () => {
    const { f, llamadas } = falsoGlpi({ "/initSession": json({ session_token: "ses-1" }), "/Ticket": json({ id: 4321, message: "" }, 201), "/killSession": json({}) });
    expect(await crearCasoGlpi({ titulo: "[SIC] Cuenta de dominio para contratista: Ana (123)", contenido: "<p>x</p>" }, CFG, f)).toEqual({ id: 4321 });
    expect(llamadas.map((l) => l.url)).toEqual(["http://glpi.local/apirest.php/initSession", "http://glpi.local/apirest.php/Ticket", "http://glpi.local/apirest.php/killSession"]);
    const h0 = llamadas[0].init.headers as Record<string, string>;
    expect(h0["App-Token"]).toBe("app-123");
    expect(h0.Authorization).toBe("user_token user-456");
    const h1 = llamadas[1].init.headers as Record<string, string>;
    expect(h1["Session-Token"]).toBe("ses-1");
    expect(llamadas[1].init.method).toBe("POST");
    expect(JSON.parse(String(llamadas[1].init.body))).toEqual({ input: { name: "[SIC] Cuenta de dominio para contratista: Ana (123)", content: "<p>x</p>", type: 2, urgency: 3 } });
  });

  it("si GLPI rechaza el inicio de sesión, explica el error sin mostrar los tokens", async () => {
    const { f } = falsoGlpi({ "/initSession": json(["ERROR_WRONG_APP_TOKEN_PARAMETER", "parámetro app_token incorrecto"], 400) });
    const e = await crearCasoGlpi({ titulo: "t", contenido: "c" }, CFG, f).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorGlpi);
    expect(e.message).toContain("HTTP 400: ERROR_WRONG_APP_TOKEN_PARAMETER");
    expect(e.message).not.toMatch(/app-123|user-456/);
  });

  it("si no crea el caso, igual cierra la sesión", async () => {
    const { f, llamadas } = falsoGlpi({ "/initSession": json({ session_token: "ses-1" }), "/Ticket": json(["ERROR_GLPI_ADD", "sin permiso"], 400), "/killSession": json({}) });
    await expect(crearCasoGlpi({ titulo: "t", contenido: "c" }, CFG, f)).rejects.toThrow(/no creó el caso/);
    expect(llamadas.at(-1)?.url).toMatch(/killSession$/);
  });

  it("si GLPI no está en la red, lo dice", async () => {
    const { f } = falsoGlpi({});
    await expect(crearCasoGlpi({ titulo: "t", contenido: "c" }, CFG, f)).rejects.toThrow("No hubo conexión con GLPI (inicio de sesión).");
  });
});
