"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Emblema } from "@/components/red-monitoreo/Emblema";

/** Pestañas de un grupo. La activa es la de la dirección actual, salvo que la vista la indique porque comparte dirección con las demás. */
export function Pestanas({ grupo, vistas }: { grupo: string; vistas: { ruta: string; nombre: string; activa?: boolean }[] }) {
  const ruta = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 border-b border-stone-200 print:hidden" aria-label={grupo}>
      {vistas.map((v) => ({ ...v, activa: v.activa ?? ruta === v.ruta })).map((v) => (
        <Link
          key={v.ruta}
          prefetch={false}
          href={v.ruta}
          aria-current={v.activa ? "page" : undefined}
          className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-1 text-[13px] font-medium ${v.activa ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
        >
          <Emblema de={v.nombre} />
          {v.nombre}
        </Link>
      ))}
    </nav>
  );
}
