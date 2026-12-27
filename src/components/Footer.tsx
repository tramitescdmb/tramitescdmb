import { getConfiguracionSitio } from "@/lib/config-sitio";
import { NombreProducto } from "@/components/NombreProducto";

export async function Footer() {
  const config = await getConfiguracionSitio();
  const sellos = [
    { url: config.logoColombiaUrl, alt: "Colombia" },
    { url: config.logoPotenciaUrl, alt: "Colombia Potencia de la Vida" },
    { url: config.logoGovcoUrl, alt: "GOV.CO" },
  ].filter((s) => s.url);

  return (
    <footer className="mt-12 border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          {config.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.logoUrl} alt="CDMB" className="h-8 w-auto" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-cdmb-100 text-sm font-bold text-cdmb-800">
              C
            </span>
          )}
          <div>
            <p className="text-sm font-medium text-stone-800">
              CDMB — Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga
            </p>
            <p className="text-xs text-stone-500"><NombreProducto /></p>
          </div>
        </div>
        <p className="text-xs text-stone-400">© {new Date().getFullYear()} CDMB. Todos los derechos reservados.</p>
      </div>

      {sellos.length > 0 && (
        <div className="w-full bg-govco px-4 py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6">
            {sellos.map((s) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={s.alt} src={s.url!} alt={s.alt} className="h-7 w-auto" />
            ))}
          </div>
        </div>
      )}
    </footer>
  );
}
