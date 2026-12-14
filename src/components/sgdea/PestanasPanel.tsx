"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccionesTablero } from "@/components/inicio/SelectorTablero";

const PESTANAS = [
  { href: "/correspondencia/panel", label: "Mi trabajo" },
  { href: "/correspondencia/panel/correspondencia", label: "Radicación" },
  { href: "/correspondencia/panel/archivo", label: "Archivo" },
  { href: "/correspondencia/panel/sistema", label: "Sistema", soloAdmin: true },
];

/** Único tablero del SGDEA: una pantalla con cuatro vistas, sin enlaces a tableros de otros módulos. */
export function PestanasPanel({ esAdmin }: { esAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-stone-200 bg-white px-4 py-2">
      <h1 className="text-sm font-semibold text-stone-800">Panel de control</h1>
      <nav className="flex flex-wrap gap-1" aria-label="Vistas del panel de control">
        {PESTANAS.filter((p) => esAdmin || !p.soloAdmin).map((p) => {
          const activo = pathname === p.href;
          return (
            <Link
              key={p.href}
              prefetch={false}
              href={p.href}
              aria-current={activo ? "page" : undefined}
              className={`rounded-sm px-3 py-1.5 text-sm font-medium transition-colors ${
                activo ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              {p.label}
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
