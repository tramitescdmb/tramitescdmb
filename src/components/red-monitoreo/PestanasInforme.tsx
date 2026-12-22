import Link from "next/link";
import { REDES } from "@/lib/red-monitoreo";

const PESTANAS = [
  { clave: "AIRE", nombre: REDES.AIRE.nombre, href: "/red-monitoreo/informes?red=AIRE" },
  { clave: "MDC", nombre: REDES.MDC.nombre, href: "/red-monitoreo/informes?red=MDC" },
  { clave: "SEMANAL", nombre: "Reporte semanal del aire", href: "/red-monitoreo/informes/semanal" },
] as const;

export function PestanasInforme({ actual }: { actual: (typeof PESTANAS)[number]["clave"] }) {
  return (
    <nav className="flex flex-wrap gap-2 print:hidden" aria-label="Informes">
      {PESTANAS.map((p) => (
        <Link
          key={p.clave}
          prefetch={false}
          href={p.href}
          aria-current={p.clave === actual ? "true" : undefined}
          className={`rounded-md px-4 py-2 text-sm font-medium ${p.clave === actual ? "bg-cdmb-600 text-white" : "bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
        >
          {p.nombre}
        </Link>
      ))}
    </nav>
  );
}
