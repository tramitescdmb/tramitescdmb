"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { moduloDeRuta } from "@/components/SidebarNav";

/** Nombre de lo que está abierto en el encabezado del celular: el módulo o, fuera de ellos, el SIC. */
export function MarcaMovil({ logoUrl }: { logoUrl: string | null }) {
  const modulo = moduloDeRuta(usePathname() ?? "");
  return (
    <Link prefetch={false} href={modulo?.href ?? "/"} className="flex min-w-0 items-center gap-2.5 font-semibold text-white">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="CDMB" className="h-8 w-auto flex-none rounded bg-white p-0.5" />
      ) : (
        <span className="flex h-8 w-8 flex-none items-center justify-center rounded bg-white text-sm font-bold text-cdmb-700">C</span>
      )}
      <span className="truncate">{modulo?.label ?? "SIC CDMB"}</span>
    </Link>
  );
}
