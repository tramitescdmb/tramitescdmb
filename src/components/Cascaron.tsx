"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ProveedorMenuModulo } from "@/components/MenuModulo";
import { esSitioPublicoNV } from "@/lib/negocios-verdes";
import { productoDeRuta } from "@/lib/tema-sgdea";

function esRutaPublica(pathname: string) {
  return (
    pathname === "/pqrsd" ||
    pathname.startsWith("/pqrsd/") ||
    pathname === "/solicitud-ambiental" ||
    pathname.startsWith("/solicitud-ambiental/") ||
    pathname.startsWith("/verificar/") ||
    pathname === "/validar-firma"
  );
}

function esRutaRedMonitoreo(pathname: string) {
  return pathname === "/red-monitoreo" || pathname.startsWith("/red-monitoreo/");
}

function esRutaAmbiente(pathname: string) {
  return pathname === "/ambiente" || pathname.startsWith("/ambiente/");
}

export function Cascaron({
  navBar,
  barraSuperior,
  encabezadoPublico,
  pie,
  children,
}: {
  navBar: ReactNode;
  barraSuperior: ReactNode;
  encabezadoPublico: ReactNode;
  pie: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const producto = productoDeRuta(pathname);

  // El layout raíz no se vuelve a pintar al navegar: el producto (SIC o SGDEA) se actualiza aquí, antes de pintar.
  useLayoutEffect(() => {
    document.documentElement.dataset.producto = producto;
  }, [producto]);

  // Negocios Verdes conserva el aspecto de su plataforma anterior: el sitio público trae su propio
  // encabezado y pie, y el panel interno su propio menú lateral (con enlace de regreso al SIC).
  if (esRutaRedMonitoreo(pathname) || esRutaAmbiente(pathname) || esSitioPublicoNV(pathname) || pathname === "/negocios-verdes/admin" || pathname.startsWith("/negocios-verdes/admin/")) {
    return (
      <main id="contenido" tabIndex={-1} className="flex w-full min-w-0 flex-1 flex-col">
        {children}
      </main>
    );
  }

  if (esRutaPublica(pathname)) {
    return (
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="print:hidden">{encabezadoPublico}</div>
        <main
          id="contenido"
          tabIndex={-1}
          className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 lg:py-8 print:max-w-none print:p-0 ${
            pathname === "/validar-firma" ? "max-w-6xl" : "max-w-3xl"
          }`}
        >
          {children}
        </main>
        <div className="print:hidden">{pie}</div>
      </div>
    );
  }

  return (
    <ProveedorMenuModulo>
    <div className="flex flex-1 flex-col lg:flex-row">
      <div className="columna-menu print:hidden lg:bg-lateral">{navBar}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        {barraSuperior}
        <main id="contenido" tabIndex={-1} className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">{children}</main>
        <div className="print:hidden">{pie}</div>
      </div>
    </div>
    </ProveedorMenuModulo>
  );
}
