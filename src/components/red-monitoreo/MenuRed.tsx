"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { esRed } from "@/lib/red-monitoreo";

const VISTAS = [
  ["/red-monitoreo/tablero", "Tablero"],
  ["/red-monitoreo", "Consulta de datos"],
  ["/red-monitoreo/mineria", "Minería de datos"],
] as const;

export function MenuRed({ mineria }: { mineria: boolean }) {
  const ruta = usePathname();
  const red = useSearchParams().get("red");
  const consulta = esRed(red) ? `?red=${red}` : "";
  return (
    <nav className="-mx-1 flex flex-wrap gap-1 print:hidden" aria-label="Red de monitoreo">
      {VISTAS.filter(([href]) => mineria || href !== "/red-monitoreo/mineria").map(([href, nombre]) => (
        <Link
          key={href}
          prefetch={false}
          href={`${href}${consulta}`}
          aria-current={ruta === href ? "page" : undefined}
          className={`rounded-md px-3 py-2 text-sm font-medium ${ruta === href ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
        >
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
