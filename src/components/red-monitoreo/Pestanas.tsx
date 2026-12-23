"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${v.activa ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
        >
          {v.nombre}
        </Link>
      ))}
    </nav>
  );
}
