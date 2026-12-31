/** Respuestas del asistente sobre el menú: qué hay en cada sección del módulo y dónde queda. Salen de la lista de secciones.ts. */
import { NOMBRE_MODULO, type Capacidad, type Guia, type ModuloAyuda } from "@/lib/asistente/guias";
import { donde, gruposDe, type ConMenu, type GrupoSecciones, type Seccion } from "@/lib/asistente/secciones";
import { distancia, normalizar } from "@/lib/asistente/texto";

const lista = (nombres: string[]) => (nombres.length < 2 ? nombres.join("") : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`);
const base = { preguntas: [], claves: [], menu: true } satisfies Partial<Guia>;
const PREFIJO = "menu";
/** Grupos que el menú trae plegados. */
const PLEGADO: Partial<Record<ConMenu, string>> = {
  SGDEA: "TRD y metadatos, Terceros, Plantillas y Administración están en «Configuración», al final del menú. Tóquela para desplegarla.",
  GECON: "Reglas del proceso y Administración están en «Configuración», al final del menú. Tóquela para desplegarla.",
};

function guiaSeccion(modulo: ConMenu, s: Seccion): Guia {
  return {
    ...base,
    id: `${PREFIJO}:${modulo}:${donde(s)}`,
    modulo,
    titulo: s.nombre,
    respuesta: `${s.encuentra} ${s.grupo === "Encabezado" ? "Está arriba, en el encabezado" : `Está en el menú, en ${s.grupo ? `«${s.grupo}» → «${s.nombre}»` : `«${s.nombre}»`}`}.`,
    nota: s.rol && `Disponible para: ${s.rol}.`,
    enlaces: [{ texto: `Abrir ${s.nombre}`, href: s.href }],
    relacionadas: s.guia ? [s.guia] : [],
  };
}

export function guiaGrupo(modulo: ConMenu, g: GrupoSecciones): Guia {
  if (g.suelta) return guiaSeccion(modulo, g.secciones[0]!);
  return {
    ...base,
    id: `${PREFIJO}:${modulo}:${g.nombre}`,
    modulo,
    titulo: `Qué hay en «${g.nombre}»`,
    respuesta: g.secciones.length === 1 ? "Este grupo del menú tiene una opción." : `Este grupo del menú tiene ${g.secciones.length} opciones.`,
    pasos: g.secciones.map((s) => `«${s.nombre}»: ${s.encuentra}${s.rol ? ` (${s.rol})` : ""}`),
    sinOrden: true,
    enlaces: g.secciones.length <= 4 ? g.secciones.map((s) => ({ texto: s.nombre, href: s.href })) : [],
  };
}

/** Todo el menú del módulo: las opciones sueltas con lo que traen y los grupos con sus opciones. */
export function guiaMenu(modulo: ConMenu, tiene: (c: Capacidad) => boolean): Guia {
  const grupos = gruposDe(modulo, tiene);
  const conOpciones = grupos.filter((g) => !g.suelta);
  return {
    ...base,
    id: `${PREFIJO}:${modulo}`,
    modulo,
    titulo: `Qué hay en cada sección de ${NOMBRE_MODULO[modulo]}`,
    respuesta: `Esto se encuentra en el menú.${conOpciones.length ? " Abajo se abre cada grupo con el detalle de sus opciones." : ""}`,
    pasos: grupos.map((g) => (g.suelta ? `«${g.nombre}»: ${g.secciones[0]!.encuentra}` : `«${g.nombre}»: ${lista(g.secciones.map((s) => s.nombre))}.`)),
    sinOrden: true,
    nota: PLEGADO[modulo],
    relacionadas: conOpciones.map((g) => `${PREFIJO}:${modulo}:${g.nombre}`),
  };
}

/** Una guía del menú por su identificador. */
export function guiaMenuPorId(id: string, tiene: (c: Capacidad) => boolean): Guia | undefined {
  const [prefijo, modulo, nombre] = id.split(":") as [string, ConMenu, string];
  const grupo = prefijo === PREFIJO ? gruposDe(modulo, tiene).find((g) => !g.suelta && g.nombre === nombre) : undefined;
  return grupo && guiaGrupo(modulo, grupo);
}

// ───────────────────────── Entender la pregunta ─────────────────────────

/** Pregunta por el contenido: la sección es la respuesta. */
const CONTENIDO = /^(y )?(que (hay|encuentro|encontramos|se encuentra|trae|tiene|muestra|contiene|se ve|puedo ver|se puede ver|se hace|puedo hacer)|para que (sirve|sirven|es|son))\b/;
/** Pregunta por el lugar o por el nombre: primero se busca una guía que lo explique. */
const LUGAR = /^(y )?(donde (esta|estan|queda|quedan|encuentro|veo)|que (es|son)|como (llego|entro|ingreso))\b/;
const RELLENO = new Set(
  (
    "a al cada como con cual cuales de del dentro donde e el ella en es esta este estan hay la las lo los me mi para por que se son su todas todos un una y " +
    "seccion secciones opcion opciones menu menus submenu submenus pestana pestanas pantalla pantallas parte partes grupo grupos modulo lateral " +
    "encuentro encontramos encuentra trae tiene muestra contiene ve veo ver puedo puede hace hacer sirve sirven organizado organizada distribuido " +
    "explicame expliqueme explica dime digame muestrame"
  ).split(" ")
);
const MENU = /\b(secciones|seccion|menu|menus|opciones|pestanas)\b/;
const COMUNES = new Set("a al de del e el en la las lo los y".split(" "));
const clave = (nombre: string) => normalizar(nombre).split(" ").filter((p) => !COMUNES.has(p)).join(" ");
const seParecen = (a: string, b: string) => a === b || (a.length >= 7 && b.length >= 7 && distancia(a, b, 1) <= 1);

const DEL_MODULO: Record<ConMenu, string> = {
  TRAMITES: "tramites ambientales 2 0",
  VITAL: "vital",
  SINCA: "sinca 1 0",
  SGDEA: "sgdea",
  GECON: "gecon",
  MEMORANDOS: "memorandos",
  NEGOCIOS_VERDES: "negocios verdes",
  RED_MONITOREO: "red monitoreo",
  TASA_RETRIBUTIVA: "tasa retributiva",
  ADMIN: "administracion",
};

/** La sección del módulo por la que se pregunta. `segura`: se pregunta qué contiene, y no solo dónde queda o qué es. */
export function seccionPreguntada(pregunta: string, modulo: ModuloAyuda, tiene: (c: Capacidad) => boolean): { guia: Guia; segura: boolean } | null {
  if (modulo === "GENERAL") return null;
  const n = normalizar(pregunta);
  const contenido = CONTENIDO.test(n);
  const palabras = n.replace(CONTENIDO, "").replace(LUGAR, "").trim().split(" ").filter(Boolean);
  const propias = new Set(DEL_MODULO[modulo].split(" "));
  if (!palabras.some((p) => !RELLENO.has(p) && !propias.has(p)) && (MENU.test(n) || (contenido && palabras.length > 0)))
    return { guia: guiaMenu(modulo, tiene), segura: true };

  // Se quita lo que rodea al nombre: «la sección de…», «la opción…», «…en el menú».
  const pedido = clave(
    palabras
      .join(" ")
      .replace(/^((en|dentro|de|la|el|los|las|esa|ese|esta|este) )*((seccion|opcion|pestana|pantalla|parte|grupo|menu) )(de |del )?/, "")
      .replace(/ (en|de|del) (el |la )?(menu|modulo|sgdea|gecon|sic|vital|sinca|red de monitoreo|negocios verdes)$/, "")
  );
  if (!pedido) return null;
  const grupos = gruposDe(modulo, tiene);
  const grupo = grupos.find((g) => !g.suelta && seParecen(clave(g.nombre), pedido));
  if (grupo) return { guia: guiaGrupo(modulo, grupo), segura: contenido };
  const secciones = grupos.flatMap((g) => g.secciones);
  const s = secciones.find((x) => seParecen(clave(x.nombre), pedido)) ?? secciones.find((x) => x.tambien?.some((t) => seParecen(clave(t), pedido)));
  return s ? { guia: guiaSeccion(modulo, s), segura: contenido } : null;
}
