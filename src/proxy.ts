import { NextRequest, NextResponse } from "next/server";
import { refreshSessionToken, SESSION_COOKIE_NAME, type ResultadoRefrescoSesion } from "@/lib/auth";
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
/** Páginas públicas que también usan los funcionarios con sesión: trabajar en ellas cuenta como actividad. */
const PUBLICAS_CON_SESION = ["/red-monitoreo", "/api/red-monitoreo", "/ambiente"];
/** Dentro de lo público, lo que es de cada persona: sin sesión pide ingresar y luego vuelve a la misma dirección, con lo elegido. */
const MIS_INFORMES = "/red-monitoreo/mis-informes";
const PUBLIC_PREFIXES = ["/pqrsd", "/api/pqrsd", "/solicitud-ambiental", "/api/solicitud-ambiental", "/verificar", "/validar-firma", "/api/validar-firma", "/api/fondo-historico", "/red-monitoreo", "/api/red-monitoreo", "/ambiente", "/api/almacen", "/api/oai", "/api/cmis", "/geo", "/acceso-oferente", "/api/acceso-oferente"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const conSesion = ({ nuevoToken, maxAge }: ResultadoRefrescoSesion) => {
    const res = next();
    res.cookies.set(SESSION_COOKIE_NAME, nuevoToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge });
    return res;
  };

  if (token && PUBLICAS_CON_SESION.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const vigente = await refreshSessionToken(token);
    if (vigente) return conSesion(vigente);
  }
  const esMisInformes = pathname === MIS_INFORMES || pathname.startsWith(`${MIS_INFORMES}/`);

  if (
    !esMisInformes &&
    (PUBLIC_PATHS.includes(pathname) ||
      PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
      esSitioPublicoNV(pathname) ||
      pathname.startsWith("/_next") ||
      pathname.startsWith("/favicon"))
  ) {
    return next();
  }

  const resultado = token ? await refreshSessionToken(token) : null;

  if (!resultado) {
    const loginUrl = new URL("/login", req.url);
    const esLectura = req.method === "GET" || req.method === "HEAD";
    if (esLectura && pathname !== "/") loginUrl.searchParams.set("next", esMisInformes ? pathname + req.nextUrl.search : pathname);
    const res = NextResponse.redirect(loginUrl, esLectura ? 307 : 303);
    if (token) res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  return conSesion(resultado);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
