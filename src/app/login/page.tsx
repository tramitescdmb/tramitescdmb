import Link from "next/link";
import { destinoTrasIngreso } from "@/lib/destino-login";
import { IconUser, IconLock, IconShieldCheck } from "@/components/icons";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { pqrsdPublicoVisible } from "@/lib/pqrsd-publico";
import { directorioActivoConfigurado } from "@/lib/directorio-activo";

const ERRORES: Record<string, string> = {
  "Correo y contraseña son obligatorios.": "Correo y contraseña son obligatorios.",
  "Credenciales inválidas.": "Usuario o contraseña incorrectos.",
};

const inputCls =
  "w-full rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-800 placeholder:text-stone-400 " +
  "transition-shadow focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; modo?: string; aviso?: string }>;
}) {
  const params = await searchParams;
  const error = params.error ? ERRORES[params.error] ?? params.error : null;
  const next = destinoTrasIngreso(params.next);
  // El oferente invitado entra con su correo personal (23-dic-2026); llega aquí desde el enlace de su invitación.
  const modo = params.modo === "institucional" ? "institucional" : params.modo === "oferente" || params.next?.startsWith("/contratacion/mis-documentos") ? "oferente" : "directorio-activo";
  const aviso = params.aviso ? String(params.aviso).slice(0, 200) : null;
  const config = await getConfiguracionSitio();
  const conPqrsd = await pqrsdPublicoVisible();
  const hayDirectorioActivo = directorioActivoConfigurado();

  return (
    <div className="flex min-h-[calc(100vh-3rem)] items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-stone-100 bg-white p-8 shadow-soft">
        <div className="mb-6 text-center">
          {config.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.logoUrl} alt="CDMB" className="mx-auto mb-3 h-10 w-auto" />
          ) : (
            <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-cdmb-100 text-lg font-bold text-cdmb-800">
              C
            </span>
          )}
          <h1 className="text-lg font-semibold tracking-tight text-stone-900">SIC CDMB</h1>
          <p className="text-sm text-stone-500">Ingreso de funcionarios de la CDMB</p>
        </div>

        {error && <div className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}
        {aviso && !error && <div className="mb-4 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{aviso}</div>}

        <form action="/api/auth/login" method="post" className="space-y-4">
          <input type="hidden" name="next" value={next} />

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <IconUser className="h-4 w-4 text-cdmb-600" aria-hidden />
              Usuario o correo
            </label>
            <input
              type="text"
              name="email"
              required
              autoFocus
              autoComplete="username"
              className={inputCls}
              placeholder="usuario o nombre@cdmb.gov.co"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <IconLock className="h-4 w-4 text-cdmb-600" aria-hidden />
              Contraseña
            </label>
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              className={inputCls}
              placeholder="••••••••"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-stone-700">
              <IconShieldCheck className="h-4 w-4 text-cdmb-600" aria-hidden />
              Tipo de conexión
            </label>
            <select name="modo" defaultValue={!hayDirectorioActivo && modo === "directorio-activo" ? "institucional" : modo} className={inputCls}>
              {hayDirectorioActivo && <option value="directorio-activo">Directorio activo CDMB</option>}
              <option value="oferente">Oferente invitado (correo personal)</option>
              <option value="institucional">Administrador (correo)</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-acento-200 px-4 py-2.5 text-sm font-semibold text-acento-950 shadow-sm transition-all hover:bg-acento-300 hover:shadow-md active:scale-[0.99]"
          >
            Ingresar
          </button>
        </form>

        {conPqrsd && (
          <p className="mt-5 border-t border-stone-100 pt-4 text-center text-xs text-stone-500">
            ¿Es ciudadano y quiere radicar una petición, queja, reclamo, sugerencia o denuncia?{" "}
            <Link href="/pqrsd" className="font-medium text-cdmb-700 hover:underline">
              Hágalo aquí, sin necesidad de iniciar sesión
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
