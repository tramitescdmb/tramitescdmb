"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULOS_AMBIENTE, NOMBRE_AMBIENTE, RUTA_AMBIENTE } from "@/lib/ambiente";

export function MenuAmbiente() {
  const ruta = usePathname();
  return (
    <nav aria-label={NOMBRE_AMBIENTE} className="-mx-2 flex flex-wrap gap-x-1 sm:mx-0">
      {MODULOS_AMBIENTE.map((m) => {
        const href = `${RUTA_AMBIENTE}/${m.clave}`;
        const activo = ruta === href;
        return (
          <Link key={m.clave} prefetch={false} href={href} aria-current={activo ? "page" : undefined} className={`flex-none rounded-md px-2 py-1.5 text-[15px] sm:px-3 font-medium ${activo ? "bg-cdmb-100 text-cdmb-900" : "text-cdmb-700 hover:bg-cdmb-50"}`}>
            {m.nombre}
          </Link>
        );
      })}
    </nav>
  );
}
