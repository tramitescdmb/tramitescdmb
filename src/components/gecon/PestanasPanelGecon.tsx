"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccionesTablero } from "@/components/inicio/SelectorTablero";

/** Vistas del Panel de GECON: una sola opción en el menú lateral, con estas pestañas, como el SGDEA. */
export const VISTAS_PANEL_GECON = [
  { href: "/contratacion/panel", label: "Pendientes" },
  { href: "/contratacion/panel/expedientes", label: "Expedientes por etapa" },
  { href: "/contratacion/panel/indicadores", label: "Indicadores" },
  { href: "/contratacion/panel/contratos", label: "Contratos y recursos" },
  { href: "/contratacion/panel/sistema", label: "Sistema" },
] as const;

export function PestanasPanelGecon({ contratos, sistema }: { contratos: boolean; sistema: boolean }) {
  const pathname = usePathname();
  // «Seguimiento CD-CPS» y «Cuentas por pagar» están en Prestación de servicios: no son vistas del Panel.
  if (!VISTAS_PANEL_GECON.some((v) => v.href === pathname)) return null;
  const visibles = VISTAS_PANEL_GECON.filter((v) => (v.label === "Contratos y recursos" ? contratos : v.label === "Sistema" ? sistema : true));
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-stone-200 bg-white px-4 py-2">
      <nav className="flex flex-wrap gap-1" aria-label="Vistas del Panel de GECON">
        {visibles.map((v) => {
          const activo = pathname === v.href;
          return (
            <Link
              key={v.href}
              prefetch={false}
              href={v.href}
              aria-current={activo ? "page" : undefined}
              className={`rounded-sm px-3 py-1.5 text-sm font-medium transition-colors ${
                activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              {v.label}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto">
        <AccionesTablero />
      </div>
    </div>
  );
}
