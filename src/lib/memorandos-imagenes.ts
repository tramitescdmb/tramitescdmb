/** Imágenes del cuerpo de los memorandos: hasta 1 MB, PNG o JPG, guardadas en el NAS (Memorandos/<año>/imagenes). */
export const TAMANO_MAXIMO_IMAGEN_MEMORANDO = 1024 * 1024;
export const MENSAJE_IMAGEN_GRANDE = "La imagen pesa más de 1 MB. Redúzcala (por ejemplo, guárdela en JPG o con menos resolución) y vuelva a intentarlo.";

export function tipoImagen(b: Uint8Array): "png" | "jpg" | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  return null;
}

const RE_NOMBRE = /^(\d{4})-[a-f0-9-]{36}\.(png|jpg)$/;

/** Ruta en el almacenamiento de una imagen por su nombre público, o null si el nombre no es válido. */
export function rutaImagenMemorando(nombre: string): string | null {
  const m = RE_NOMBRE.exec(nombre);
  return m ? `Memorandos/${m[1]}/imagenes/${nombre}` : null;
}

export const srcImagenMemorando = (nombre: string) => `/api/memorandos/imagenes/${nombre}`;
