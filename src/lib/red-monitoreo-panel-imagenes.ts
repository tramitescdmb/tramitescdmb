import { tipoImagen } from "@/lib/memorandos-imagenes";

/** Imágenes de los bloques de texto: cada una en la carpeta de quien la subió, que es el único que la puede ver. */
export const MAX_IMAGEN = 2 * 1024 * 1024;
export const IMAGEN_GRANDE = "La imagen pesa más de 2 MB. Guárdela con menos resolución y vuelva a intentarlo.";
export const IMAGEN_OTRO_TIPO = "Solo se admiten imágenes PNG o JPG.";
export { tipoImagen };

export const NOMBRE_IMAGEN = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(png|jpg)$/;
export const rutaImagen = (usuarioId: string, nombre: string) => (NOMBRE_IMAGEN.test(nombre) && /^[\w-]+$/.test(usuarioId) ? `RedMonitoreo/informes/${usuarioId}/${nombre}` : null);
export const srcImagen = (nombre: string) => `/api/red-monitoreo/mis-informes/imagenes/${nombre}`;

/** Las imágenes de lo que se elimina que ya no usa ningún otro informe de la persona. */
export function imagenesSinUso(eliminado: string, quedan: string[]): string[] {
  const nombres = new Set([...eliminado.matchAll(/"imagen":"([a-f0-9-]+\.(?:png|jpg))"/g)].map((m) => m[1]));
  return [...nombres].filter((n) => !quedan.some((q) => q.includes(n)));
}
