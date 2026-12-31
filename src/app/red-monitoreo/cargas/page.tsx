import { redirect } from "next/navigation";
import { direccionRed, type Busqueda } from "@/lib/red-monitoreo-datos";

/** La carga contaminante está en la Ficha ambiental. Los enlaces que ya circulan llegan a su corriente, con los mismos filtros. */
export default async function CargasPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const sp = await searchParams;
  const uno = (k: string) => [sp[k]].flat()[0] ?? null;
  redirect(`/red-monitoreo/municipio?${direccionRed({ vista: "carga", paso: uno("rio") ? "2" : null, municipio: uno("municipio"), rio: uno("rio"), parametro: uno("parametro"), desde: uno("desde"), hasta: uno("hasta") })}`);
}
