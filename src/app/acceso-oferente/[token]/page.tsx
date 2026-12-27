import { revisarEnlace } from "@/lib/gecon-oferente-acceso";
import { getConfiguracionSitio } from "@/lib/config-sitio";

export const dynamic = "force-dynamic";

const inputCls =
  "w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15";

/** Público: el oferente invitado por la Unidad Gestora define su contraseña con el enlace de un solo uso (23-dic-2026). */
export default async function AccesoOferentePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  const [enlace, config] = await Promise.all([revisarEnlace(token), getConfiguracionSitio()]);
  const requisitos = [
    `Entre ${config.passwordLongitudMinima} y ${config.passwordLongitudMaxima} caracteres`,
    config.passwordRequiereMayuscula ? "una letra mayúscula" : null,
    config.passwordRequiereNumero ? "un número" : null,
    config.passwordRequiereEspecial ? "un carácter especial" : null,
  ].filter(Boolean);

  return (
    <div className="flex min-h-[calc(100vh-3rem)] items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-stone-100 bg-white p-8 shadow-soft">
        <h1 className="text-lg font-semibold tracking-tight text-stone-900">Cargue sus documentos en el SIC</h1>
        {!enlace.ok ? (
          <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{enlace.mensaje}</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-stone-600">
              Hola, {enlace.nombre}. Defina su contraseña para entrar con su correo <strong>{enlace.correo}</strong>.
            </p>
            {error && <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{String(error).slice(0, 300)}</p>}
            <form action="/api/acceso-oferente" method="post" className="mt-4 space-y-4">
              <input type="hidden" name="token" value={token} />
              <label className="block text-sm font-medium text-stone-700">
                Contraseña
                <input type="password" name="password" required autoComplete="new-password" className={`mt-1.5 ${inputCls}`} />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Repita la contraseña
                <input type="password" name="confirmacion" required autoComplete="new-password" className={`mt-1.5 ${inputCls}`} />
              </label>
              <p className="text-xs text-stone-500">Debe tener: {requisitos.join(", ")}.</p>
              <button type="submit" className="w-full rounded-xl bg-acento-200 px-4 py-2.5 text-sm font-semibold text-acento-950 hover:bg-acento-300">
                Guardar contraseña
              </button>
            </form>
            <p className="mt-4 text-xs text-stone-400">
              Sus datos personales se tratan según la política de tratamiento de datos de la CDMB (Ley 1581 de 2012); solo se usan para el proceso de
              contratación.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
