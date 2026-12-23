"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { esRed } from "@/lib/red-monitoreo";

const VISTAS = [
  ["/red-monitoreo/tablero", "Tablero"],
  ["/red-monitoreo/visor", "Visor"],
  ["/red-monitoreo", "Consulta de datos"],
  ["/red-monitoreo/niveles", "Histórico de alertas del aire"],
  ["/red-monitoreo/rios", "Ríos"],
  ["/red-monitoreo/mineria", "Minería de datos"],
  ["/red-monitoreo/avanzado", "Análisis avanzado"],
  ["/red-monitoreo/informes", "Informes"],
  ["/red-monitoreo/estado", "Estado de la red"],
  ["/red-monitoreo/sincronizacion", "Sincronización"],
  ["/red-monitoreo/ayuda", "Ayuda"],
] as const;

export function MenuRed({ mineria, informes, sincroniza }: { mineria: boolean; informes: boolean; sincroniza: boolean }) {
  const ruta = usePathname();
  const red = useSearchParams().get("red");
  const activa = (href: string) => ruta === href || (href !== "/red-monitoreo" && ruta.startsWith(`${href}/`));
  const consulta = esRed(red) ? `?red=${red}` : "";
  const oculta: Record<string, boolean> = { "/red-monitoreo/mineria": !mineria, "/red-monitoreo/avanzado": !mineria, "/red-monitoreo/informes": !informes, "/red-monitoreo/niveles": !informes, "/red-monitoreo/estado": !informes, "/red-monitoreo/sincronizacion": !sincroniza };
  return (
    <nav className="-mx-1 flex flex-wrap gap-1 print:hidden" aria-label="Red de monitoreo">
      {VISTAS.filter(([href]) => !oculta[href]).map(([href, nombre]) => (
        <Link
          key={href}
          prefetch={false}
          href={`${href}${consulta}`}
          aria-current={activa(href) ? "page" : undefined}
          className={`rounded-md px-3 py-2 text-sm font-medium ${activa(href) ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
        >
          {nombre}
        </Link>
      ))}
    </nav>
  );
}
