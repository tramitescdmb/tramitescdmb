"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PestanasAvanzado({ vistas }: { vistas: { ruta: string; nombre: string }[] }) {
  const ruta = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 border-b border-stone-200 print:hidden" aria-label="Análisis avanzado">
      {vistas.map((v) => (
        <Link
          key={v.ruta}
          prefetch={false}
          href={v.ruta}
          aria-current={ruta === v.ruta ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${ruta === v.ruta ? "border-cdmb-600 text-cdmb-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}
        >
          {v.nombre}
        </Link>
      ))}
    </nav>
  );
}
