import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { proxy } from "./proxy";

const CLAVE = "clave-de-prueba-para-la-sesion-0123456789";
const token = (segundos: number) => {
  const ahora = Math.floor(Date.now() / 1000);
  return new SignJWT({ userId: "u", loginAt: ahora }).setProtectedHeader({ alg: "HS256" }).setExpirationTime(ahora + segundos).sign(new TextEncoder().encode(CLAVE));
};
const pedir = (ruta: string, cookie?: string) => proxy(new NextRequest(`http://localhost${ruta}`, { headers: cookie ? { cookie: `${SESSION_COOKIE_NAME}=${cookie}` } : {} }));

describe("sesión en la red de monitoreo, que también es pública", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = CLAVE;
  });

  it("trabajar en ella renueva la sesión", async () => {
    for (const ruta of ["/red-monitoreo/mis-informes/constructor?red=AIRE", "/api/red-monitoreo/mis-informes"]) {
      const res = await pedir(ruta, await token(60));
      expect(res.cookies.get(SESSION_COOKIE_NAME)?.maxAge).toBe(30 * 60);
    }
  });

  it("sin sesión, o con ella vencida, sigue abierta y no crea ninguna", async () => {
    for (const cookie of [undefined, await token(-10)]) {
      const res = await pedir("/red-monitoreo/tablero", cookie);
      expect(res.status).toBe(200);
      expect(res.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    }
  });

  it("«Mis informes» pide ingresar y vuelve a lo que estaba armado", async () => {
    const ruta = "/red-monitoreo/mis-informes/constructor?red=AIRE&estacion=AIRE%3A1";
    for (const cookie of [undefined, await token(-10)]) {
      const destino = new URL((await pedir(ruta, cookie)).headers.get("location")!);
      expect(destino.pathname).toBe("/login");
      expect(destino.searchParams.get("next")).toBe(ruta);
    }
  });
});
