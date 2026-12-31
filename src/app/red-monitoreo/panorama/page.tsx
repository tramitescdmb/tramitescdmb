import { redirect } from "next/navigation";
import { direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";

/** Panorama y la Ficha ambiental son una sola pantalla. Los enlaces que ya circulan llegan al mismo tema, con los mismos filtros. */
export default async function PanoramaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const sp = await searchParams;
  const filtros = direccionRed(Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, [v].flat()[0] ?? null])));
  redirect(`/red-monitoreo/municipio${filtros ? `?${filtros}` : ""}`);
}
