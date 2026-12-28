"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { esRed } from "@/lib/red-monitoreo";
import { Icono } from "@/components/red-monitoreo/iconos";

const VISTAS = [
  ["/red-monitoreo/panorama", "Panorama"],
  ["/red-monitoreo/tablero", "Tablero"],
  ["/red-monitoreo/visor", "Visor"],
  ["/red-monitoreo", "Consulta de datos"],
  ["/red-monitoreo/limites", "Cumplimiento normativo"],
  ["/red-monitoreo/mineria", "Minería de datos"],
  ["/red-monitoreo/satelite", "Datos satelitales"],
  ["/red-monitoreo/informes", "Informes"],
  ["/red-monitoreo/estado", "Estado de la red"],
] as const;

/** Las otras pestañas de «Cumplimiento normativo», que tienen su propia dirección. */
const CUMPLIMIENTO = ["/red-monitoreo/niveles", "/red-monitoreo/rios", "/red-monitoreo/cargas", "/red-monitoreo/normativa"];

/** Las vistas de datos. Sincronización y ayuda van aparte, en la parte de arriba del encabezado. */
export function MenuRed({ mineria, informes }: { mineria: boolean; informes: boolean }) {
  const ruta = usePathname();
  const red = useSearchParams().get("red");
  const activa = (href: string) => (href === "/red-monitoreo/panorama" && ruta === "/red-monitoreo/municipio") || (href === "/red-monitoreo/limites" && CUMPLIMIENTO.includes(ruta)) || (href === "/red-monitoreo/mineria" && ruta.startsWith("/red-monitoreo/avanzado")) || ruta === href || (href !== "/red-monitoreo" && ruta.startsWith(`${href}/`));
  const consulta = esRed(red) ? `?red=${red}` : "";
  const oculta: Record<string, boolean> = { "/red-monitoreo/mineria": !mineria, "/red-monitoreo/informes": !informes, "/red-monitoreo/estado": !informes };
  return (
    // Una sola fila cuando el encabezado llega a su ancho completo. Por debajo, dos filas de cuatro columnas iguales: ninguna opción queda suelta.
    <nav className="-mx-1.5 grid grid-cols-4 gap-1 min-[1152px]:flex min-[1152px]:justify-between min-[1152px]:gap-0 print:hidden" aria-label="Red de monitoreo">
      {VISTAS.filter(([href]) => !oculta[href]).map(([href, nombre]) => (
        <Link
          key={href}
          prefetch={false}
          href={`${href}${consulta}`}
          aria-current={activa(href) ? "page" : undefined}
          className={`flex flex-col items-center gap-1 rounded-md px-1 py-2 text-center text-xs font-medium leading-tight sm:flex-row sm:justify-center sm:gap-1.5 sm:px-1.5 min-[1152px]:whitespace-nowrap min-[1152px]:text-[13px] ${activa(href) ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}
        >
          <Icono de={nombre} />
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
