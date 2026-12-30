import Link from "next/link";
import { REDES } from "@/lib/red-monitoreo";
import { Emblema } from "@/components/red-monitoreo/Emblema";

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
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[13px] font-medium ${p.clave === actual ? "bg-cdmb-200 text-cdmb-950" : "bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
        >
          <Emblema de={p.nombre} />
          {p.nombre}
        </Link>
      ))}
    </nav>
  );
}
