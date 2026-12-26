"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Pestanas } from "@/components/red-monitoreo/Pestanas";

const VISTAS = [
  ["/red-monitoreo/satelite", "Lluvia"],
  ["/red-monitoreo/satelite/temperatura", "Temperatura"],
  ["/red-monitoreo/satelite/viento", "Viento"],
  ["/red-monitoreo/satelite/polvo", "Polvo y aerosoles"],
];

/** Al cambiar de pestaña se conservan el mes y el municipio consultados. */
export function PestanasSatelite() {
  const ruta = usePathname();
  const actual = useSearchParams();
  const conservar = new URLSearchParams(["mes", "municipio"].flatMap((c) => (actual.get(c) ? [[c, actual.get(c)!]] : [])));
  const consulta = conservar.size ? `?${conservar}` : "";
  return <Pestanas grupo="Datos satelitales" vistas={VISTAS.map(([href, nombre]) => ({ ruta: `${href}${consulta}`, nombre, activa: ruta === href }))} />;
}
