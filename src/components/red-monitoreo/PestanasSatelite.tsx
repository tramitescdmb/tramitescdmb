"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Pestanas } from "@/components/red-monitoreo/Pestanas";

const VISTAS = [
  ["/red-monitoreo/satelite", "Lluvia"],
  ["/red-monitoreo/satelite/temperatura", "Temperatura"],
  ["/red-monitoreo/satelite/viento", "Viento"],
  ["/red-monitoreo/satelite/polvo", "Polvo y aerosoles"],
];

/** Al cambiar de pestaña se conserva el mes consultado. */
export function PestanasSatelite() {
  const ruta = usePathname();
  const mes = useSearchParams().get("mes");
  const consulta = mes ? `?mes=${encodeURIComponent(mes)}` : "";
  return <Pestanas grupo="Datos satelitales" vistas={VISTAS.map(([href, nombre]) => ({ ruta: `${href}${consulta}`, nombre, activa: ruta === href }))} />;
}
