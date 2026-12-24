import { PALETAS_SGDEA, type PaletaSgdea } from "@/lib/tema-sgdea";

/** Paletas completas del SGDEA que también se ofrecen en el SIC (mismo id de CSS en globals.css, mismos colores). */
function paletaDelSgdea<const Id extends string>(id: Id, paleta: PaletaSgdea, nombre?: string) {
  const p = PALETAS_SGDEA.find((x) => x.id === paleta)!;
  return { id, nombre: nombre ?? p.nombre, muestra: p.muestra, acento: p.acento, paletaSgdea: paleta };
}

/**
 * Colores del menú lateral que cada persona puede escoger. Es una preferencia visual del navegador:
 * se guarda en una cookie (para que el servidor pinte el color correcto desde la primera carga, sin parpadeo)
 * y no toca permisos ni la base de datos. Los colores reales viven en globals.css como variables CSS.
 */
export const TEMAS_MENU = [
  // Predeterminado: menú blanco con el verde de la Red de monitoreo.
  { id: "verde", nombre: "Verde institucional", muestra: "#038f67", acento: "#ffffff" },
  { id: "verde-oscuro", nombre: "Verde oscuro", muestra: "#035640", acento: "#85c800" },
  { id: "azul", nombre: "Azul noche", muestra: "#263257", acento: "#7dd3fc" },
  { id: "pizarra", nombre: "Gris pizarra", muestra: "#334155", acento: "#fbbf24" },
  { id: "petroleo", nombre: "Petróleo", muestra: "#134e4a", acento: "#5eead4" },
  { id: "vino", nombre: "Vino", muestra: "#5b1a2b", acento: "#fda4af" },
  { id: "grafito", nombre: "Grafito", muestra: "#262626", acento: "#85c800" },
  // Paletas completas tomadas del SGDEA (menú lateral claro, colores de botones y letra propios). El id del SIC
  // difiere del del SGDEA donde choca («verde» ya es el institucional) o donde el SGDEA usa un id interno («eme»).
  paletaDelSgdea("verde-claro", "verde", "Verde lima"),
  paletaDelSgdea("nube", "nube"),
  paletaDelSgdea("soft", "eme"),
] as const;

export type TemaMenu = (typeof TEMAS_MENU)[number]["id"];

export const TEMA_MENU_PREDETERMINADO: TemaMenu = "verde";
export const COOKIE_TEMA_MENU = "tema-menu";

export function temaMenuValido(valor: string | undefined | null): TemaMenu {
  return TEMAS_MENU.some((t) => t.id === valor) ? (valor as TemaMenu) : TEMA_MENU_PREDETERMINADO;
}
