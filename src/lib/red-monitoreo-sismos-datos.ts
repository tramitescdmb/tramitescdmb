/** El resumen que envía el observatorio se guarda completo en la carpeta de la Red, en el almacén; cada envío reemplaza al anterior. */
import fs from "fs/promises";
import { cache } from "react";
import { almacenLocal, rutaFisica } from "@/lib/almacen";
import { CARPETA_RED, escribir } from "@/lib/red-monitoreo-carpeta";
import { leerEnvio, type EnvioSismos } from "@/lib/red-monitoreo-sismos";

const ruta = () => rutaFisica("documentos", `${CARPETA_RED}/Sismologia/sismos.json`);

export async function guardarSismos(envio: EnvioSismos) {
  if (!almacenLocal()) throw new Error("No hay almacén local configurado.");
  await escribir(ruta(), JSON.stringify(envio));
}

export const leerSismos = cache(async (): Promise<EnvioSismos | null> => {
  if (!almacenLocal()) return null;
  try {
    return leerEnvio(JSON.parse(await fs.readFile(ruta(), "utf8")));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.error("[red-monitoreo] No se pudo leer el resumen de sismos:", e);
    return null;
  }
});
