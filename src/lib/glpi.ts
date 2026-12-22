// Mesa de Ayuda (GLPI): abre casos por la API REST, con el token de aplicación del cliente de API «SIC CDMB» y el token
// del usuario de integración (`sic.integracion`, sin contraseña). Se configura en el entorno de la VM:
//   GLPI_URL        dirección de la API, p. ej. http://192.168.7.80/apirest.php (basta http://192.168.7.80)
//   GLPI_APP_TOKEN  token de aplicación del cliente de API
//   GLPI_USER_TOKEN token de API del usuario de integración
// Sin las tres, el SIC no llama a GLPI. Los tokens nunca salen en mensajes ni en el historial.

export type ConfigGlpi = { url: string; appToken: string; userToken: string };

export type CasoGlpi = {
  titulo: string;
  /** HTML sencillo (párrafos); GLPI lo limpia. */
  contenido: string;
  /** 1 = incidencia, 2 = requerimiento. */
  tipo?: 1 | 2;
  /** 1 (muy baja) a 5 (muy alta). */
  urgencia?: 1 | 2 | 3 | 4 | 5;
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const TIEMPO_MAXIMO_MS = 10_000;
const LARGO_TITULO = 250;

export class ErrorGlpi extends Error {}

export function configGlpi(env: Record<string, string | undefined> = process.env): ConfigGlpi | null {
  const url = env.GLPI_URL?.trim().replace(/\/+$/, "");
  const appToken = env.GLPI_APP_TOKEN?.trim();
  const userToken = env.GLPI_USER_TOKEN?.trim();
  if (!url || !appToken || !userToken) return null;
  return { url: /\/apirest\.php$/i.test(url) ? url : `${url}/apirest.php`, appToken, userToken };
}

async function leer(res: Response): Promise<unknown> {
  const texto = await res.text().catch(() => "");
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

/** GLPI responde los errores como ["ERROR_…", "mensaje"]. */
function detalle(cuerpo: unknown, status: number): string {
  if (Array.isArray(cuerpo) && cuerpo.length > 0) return `HTTP ${status}: ${cuerpo.map((x) => String(x)).join(" · ").slice(0, 300)}`;
  return `HTTP ${status}`;
}

async function llamar(f: Fetch, url: string, init: RequestInit, que: string): Promise<Response> {
  try {
    return await f(url, { ...init, signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS), cache: "no-store" });
  } catch (e) {
    const aTiempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ErrorGlpi(aTiempo ? `GLPI no respondió a tiempo (${que}).` : `No hubo conexión con GLPI (${que}).`);
  }
}

/** Abre un caso en GLPI y devuelve su número. La sesión de la API se cierra siempre. */
export async function crearCasoGlpi(caso: CasoGlpi, cfg: ConfigGlpi, f: Fetch = fetch): Promise<{ id: number }> {
  const base = { "App-Token": cfg.appToken, "Content-Type": "application/json" };
  const inicio = await llamar(f, `${cfg.url}/initSession`, { method: "GET", headers: { ...base, Authorization: `user_token ${cfg.userToken}` } }, "inicio de sesión");
  const sesion = await leer(inicio);
  const token = sesion && typeof sesion === "object" && "session_token" in sesion ? String((sesion as { session_token: unknown }).session_token ?? "") : "";
  if (!inicio.ok || !token) throw new ErrorGlpi(`GLPI no aceptó el inicio de sesión de la API (${detalle(sesion, inicio.status)}).`);
  const conSesion = { ...base, "Session-Token": token };
  try {
    const res = await llamar(
      f,
      `${cfg.url}/Ticket`,
      {
        method: "POST",
        headers: conSesion,
        body: JSON.stringify({ input: { name: caso.titulo.slice(0, LARGO_TITULO), content: caso.contenido, type: caso.tipo ?? 2, urgency: caso.urgencia ?? 3 } }),
      },
      "creación del caso"
    );
    const cuerpo = await leer(res);
    const id = cuerpo && typeof cuerpo === "object" && "id" in cuerpo ? Number((cuerpo as { id: unknown }).id) : NaN;
    if (!res.ok || !Number.isInteger(id) || id <= 0) throw new ErrorGlpi(`GLPI no creó el caso (${detalle(cuerpo, res.status)}).`);
    return { id };
  } finally {
    await llamar(f, `${cfg.url}/killSession`, { method: "GET", headers: conSesion }, "cierre de sesión").catch(() => undefined);
  }
}
