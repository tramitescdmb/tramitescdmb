import { TEMAS_MENU, type TemaMenu } from "@/lib/tema-menu";
import { paletaSgdeaValida, type PaletaSgdea } from "@/lib/tema-sgdea";

/**
 * Preferencias de visualización y de uso de cada persona (MoReq 8.16, 8.17 y 8.19): accesibilidad, color del
 * menú, colores del SGDEA, estado del menú y atajos de teclado. Se guardan en el perfil del usuario (Usuario.preferencias) y, para
 * que la página se pinte bien desde la primera carga, también en una cookie del navegador. Todo funciona con el
 * propio navegador (CSS, filtros SVG y la síntesis de voz del sistema): no usa librerías ni servicios externos.
 */

export const COOKIE_PREFERENCIAS = "preferencias-ui";

export const TAMANOS_TEXTO = [100, 112, 125, 150] as const;
export type TamanoTexto = (typeof TAMANOS_TEXTO)[number];

export const MODOS_COLOR = [
  { id: "normal", nombre: "Normal" },
  { id: "protanopia", nombre: "Daltonismo rojo (protanopía)" },
  { id: "deuteranopia", nombre: "Daltonismo verde (deuteranopía)" },
  { id: "tritanopia", nombre: "Daltonismo azul (tritanopía)" },
  { id: "grises", nombre: "Escala de grises" },
  { id: "invertido", nombre: "Colores invertidos (fondo oscuro)" },
] as const;
export type ModoColor = (typeof MODOS_COLOR)[number]["id"];

/** Matrices de corrección (daltonización) para el filtro SVG feColorMatrix de cada tipo de daltonismo. */
export const MATRICES_DALTONISMO: Record<"protanopia" | "deuteranopia" | "tritanopia", string> = {
  protanopia: "1 0 0 0 0  0.479 0.477 0.044 0 0  0.597 -0.689 1.091 0 0  0 0 0 1 0",
  deuteranopia: "1 0 0 0 0  0.163 0.725 0.112 0 0  0.455 -0.645 1.191 0 0  0 0 0 1 0",
  tritanopia: "0.799 0.125 0.075 0 0  0.075 0.585 0.340 0 0  0 0 1 0 0  0 0 0 1 0",
};

export const ACCIONES_ATAJO = [
  { id: "ayuda", nombre: "Ver los atajos de teclado", tecla: "k" },
  { id: "inicio", nombre: "Ir al inicio", tecla: "i" },
  { id: "contenido", nombre: "Saltar al contenido", tecla: "c" },
  { id: "menu", nombre: "Contraer o expandir el menú lateral", tecla: "m" },
  { id: "accesibilidad", nombre: "Abrir el panel de accesibilidad", tecla: "a" },
  { id: "leer", nombre: "Leer en voz alta el texto seleccionado (o detener la lectura)", tecla: "l" },
  { id: "lupa", nombre: "Encender o apagar la lupa", tecla: "z" },
  { id: "texto", nombre: "Cambiar el tamaño del texto", tecla: "t" },
  { id: "contraste", nombre: "Encender o apagar el alto contraste", tecla: "h" },
  { id: "cuenta", nombre: "Ir a «Mi cuenta»", tecla: "p" },
  { id: "volver", nombre: "Volver a la página anterior", tecla: "b" },
] as const;
export type AccionAtajo = (typeof ACCIONES_ATAJO)[number]["id"];

export type Preferencias = {
  texto: TamanoTexto;
  color: ModoColor;
  contraste: boolean;
  saturacion: boolean;
  enlaces: boolean;
  legible: boolean;
  cursor: boolean;
  sinAnimaciones: boolean;
  lupa: boolean;
  lecturaAlClic: boolean;
  velocidadVoz: number;
  temaMenu: TemaMenu | null;
  /** Colores del SGDEA escogidos por la persona; null = los de la entidad (SGDEA_PALETA). */
  paletaSgdea: PaletaSgdea | null;
  menuContraido: boolean | null;
  atajosActivos: boolean;
  atajos: Partial<Record<AccionAtajo, string>>;
};

export const PREFERENCIAS_PREDETERMINADAS: Preferencias = {
  texto: 100,
  color: "normal",
  contraste: false,
  saturacion: false,
  enlaces: false,
  legible: false,
  cursor: false,
  sinAnimaciones: false,
  lupa: false,
  lecturaAlClic: false,
  velocidadVoz: 1,
  temaMenu: null,
  paletaSgdea: null,
  menuContraido: null,
  atajosActivos: true,
  atajos: {},
};

const bool = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);

/** Normaliza lo que venga de la cookie, del perfil o del navegador: nunca falla, descarta lo desconocido. */
export function normalizarPreferencias(valor: unknown): Preferencias {
  const v = (valor && typeof valor === "object" ? valor : {}) as Record<string, unknown>;
  const d = PREFERENCIAS_PREDETERMINADAS;
  const atajos: Partial<Record<AccionAtajo, string>> = {};
  if (v.atajos && typeof v.atajos === "object") {
    for (const a of ACCIONES_ATAJO) {
      const t = (v.atajos as Record<string, unknown>)[a.id];
      if (typeof t === "string" && /^[a-z0-9]$/.test(t)) atajos[a.id] = t;
    }
  }
  const velocidad = typeof v.velocidadVoz === "number" && v.velocidadVoz >= 0.5 && v.velocidadVoz <= 2 ? Math.round(v.velocidadVoz * 10) / 10 : d.velocidadVoz;
  return {
    texto: TAMANOS_TEXTO.includes(v.texto as TamanoTexto) ? (v.texto as TamanoTexto) : d.texto,
    color: MODOS_COLOR.some((m) => m.id === v.color) ? (v.color as ModoColor) : d.color,
    contraste: bool(v.contraste, d.contraste),
    saturacion: bool(v.saturacion, d.saturacion),
    enlaces: bool(v.enlaces, d.enlaces),
    legible: bool(v.legible, d.legible),
    cursor: bool(v.cursor, d.cursor),
    sinAnimaciones: bool(v.sinAnimaciones, d.sinAnimaciones),
    lupa: bool(v.lupa, d.lupa),
    lecturaAlClic: bool(v.lecturaAlClic, d.lecturaAlClic),
    velocidadVoz: velocidad,
    temaMenu: TEMAS_MENU.some((t) => t.id === v.temaMenu) ? (v.temaMenu as TemaMenu) : null,
    paletaSgdea: paletaSgdeaValida(v.paletaSgdea) ? v.paletaSgdea : null,
    menuContraido: typeof v.menuContraido === "boolean" ? v.menuContraido : null,
    atajosActivos: bool(v.atajosActivos, d.atajosActivos),
    atajos,
  };
}

/** Solo lo que difiere de lo predeterminado: la cookie y el perfil quedan cortos. */
export function compactarPreferencias(p: Preferencias): Partial<Preferencias> {
  const d = PREFERENCIAS_PREDETERMINADAS as Record<string, unknown>;
  const salida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === "atajos") {
      if (Object.keys(v as object).length) salida[k] = v;
    } else if (v !== d[k]) salida[k] = v;
  }
  return salida as Partial<Preferencias>;
}

export function leerCookiePreferencias(valor: string | undefined | null): Preferencias {
  if (!valor) return PREFERENCIAS_PREDETERMINADAS;
  try {
    return normalizarPreferencias(JSON.parse(decodeURIComponent(valor)));
  } catch {
    return PREFERENCIAS_PREDETERMINADAS;
  }
}

export function valorCookiePreferencias(p: Preferencias): string {
  return encodeURIComponent(JSON.stringify(compactarPreferencias(p)));
}

/** Filtro CSS que se aplica a toda la página (daltonismo, grises, invertido, contraste, saturación). */
export function filtroPagina(p: Preferencias): string | undefined {
  const partes: string[] = [];
  if (p.color === "protanopia" || p.color === "deuteranopia" || p.color === "tritanopia") partes.push(`url(#a11y-${p.color})`);
  if (p.color === "grises") partes.push("grayscale(1)");
  if (p.color === "invertido") partes.push("invert(1) hue-rotate(180deg)");
  if (p.contraste) partes.push("contrast(1.35)");
  if (p.saturacion) partes.push("saturate(1.6)");
  return partes.length ? partes.join(" ") : undefined;
}

/** Atributos data-* de <html> que activan las reglas de accesibilidad de globals.css. */
export function atributosPagina(p: Preferencias): Record<string, string> {
  const a: Record<string, string> = {};
  if (p.texto !== 100) a["data-a11y-texto"] = String(p.texto);
  if (p.color === "invertido") a["data-a11y-invertido"] = "";
  if (p.enlaces) a["data-a11y-enlaces"] = "";
  if (p.legible) a["data-a11y-legible"] = "";
  if (p.cursor) a["data-a11y-cursor"] = "";
  if (p.sinAnimaciones) a["data-a11y-quieto"] = "";
  return a;
}

export function teclaDe(p: Preferencias, accion: AccionAtajo): string {
  return p.atajos[accion] ?? ACCIONES_ATAJO.find((a) => a.id === accion)!.tecla;
}
