"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { esRed } from "@/lib/red-monitoreo";
import { Icono } from "@/components/red-monitoreo/iconos";

const VISTAS = [
  ["/red-monitoreo/tablero", "Tablero"],
  ["/red-monitoreo/visor", "Visor"],
  ["/red-monitoreo", "Consulta de datos"],
  ["/red-monitoreo/limites", "Cumplimiento normativo"],
  ["/red-monitoreo/mineria", "Minería de datos"],
  ["/red-monitoreo/avanzado", "Análisis avanzado"],
  ["/red-monitoreo/informes", "Informes"],
  ["/red-monitoreo/estado", "Estado de la red"],
] as const;

/** Las otras pestañas de «Cumplimiento normativo», que tienen su propia dirección. */
const CUMPLIMIENTO = ["/red-monitoreo/niveles", "/red-monitoreo/rios", "/red-monitoreo/normativa"];

/** Las vistas de datos. Sincronización y ayuda van aparte, en la parte de arriba del encabezado. */
export function MenuRed({ mineria, informes }: { mineria: boolean; informes: boolean }) {
  const ruta = usePathname();
  const red = useSearchParams().get("red");
  const activa = (href: string) => (href === "/red-monitoreo/limites" && CUMPLIMIENTO.includes(ruta)) || ruta === href || (href !== "/red-monitoreo" && ruta.startsWith(`${href}/`));
  const consulta = esRed(red) ? `?red=${red}` : "";
  const oculta: Record<string, boolean> = { "/red-monitoreo/mineria": !mineria, "/red-monitoreo/avanzado": !mineria, "/red-monitoreo/informes": !informes, "/red-monitoreo/estado": !informes };
  return (
    <nav className="-mx-1 flex flex-wrap gap-1 print:hidden" aria-label="Red de monitoreo">
      {VISTAS.filter(([href]) => !oculta[href]).map(([href, nombre]) => (
        <Link
          key={href}
          prefetch={false}
          href={`${href}${consulta}`}
          aria-current={activa(href) ? "page" : undefined}
          className={`rounded-md inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium ${activa(href) ? "bg-cdmb-600 text-white" : "text-stone-700 hover:bg-stone-100"}`}
        >
          <Icono de={nombre} />
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
