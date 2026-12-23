import { NextRequest, NextResponse } from "next/server";
import { refreshSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { esSitioPublicoNV } from "@/lib/negocios-verdes";

const PUBLIC_PATHS = [
  "/login",
  "/api/auth/login",
  "/api/sinca/sincronizar",
  "/api/admin/vital/sincronizar",
  "/api/contratacion/secop/sincronizar",
  "/api/usuarios/directorio/sincronizar",
  "/api/usuarios/cargos/procesar",
  "/api/flujos/vencimientos",
  "/api/correo/alertas",
  "/api/correo/mantenimiento",
  "/api/sgdea/respaldo",
  "/api/sgdea/captura-correo",
  // Conector del portal de PQRSD: el GET entrega el programa y el POST verifica la sesión por sí mismo (la consulta previa CORS llega sin cookie).
  "/api/sgdea/pqrsd-portal/conector",
  "/api/sgdea/almacenamiento",
  "/api/sgdea/almacenamiento/medicion",
  "/api/sgdea/escaneres/red",
  "/api/sistema/aviso-falla",
  "/api/salud",
  "/robots.txt",
];
const PUBLIC_PREFIXES = ["/pqrsd", "/api/pqrsd", "/solicitud-ambiental", "/api/solicitud-ambiental", "/verificar", "/validar-firma", "/api/validar-firma", "/api/fondo-historico", "/red-monitoreo", "/api/red-monitoreo", "/api/almacen", "/api/oai", "/api/cmis", "/geo", "/acceso-oferente", "/api/acceso-oferente"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });

  if (
    PUBLIC_PATHS.includes(pathname) ||
    PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    esSitioPublicoNV(pathname) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  ) {
    return next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const resultado = token ? await refreshSessionToken(token) : null;

  if (!resultado) {
    const loginUrl = new URL("/login", req.url);
    const esLectura = req.method === "GET" || req.method === "HEAD";
    if (esLectura && pathname !== "/") loginUrl.searchParams.set("next", pathname);
    const res = NextResponse.redirect(loginUrl, esLectura ? 307 : 303);
    if (token) res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  const res = next();
  res.cookies.set(SESSION_COOKIE_NAME, resultado.nuevoToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: resultado.maxAge,
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
