/**
 * Motor de respuestas del asistente de ayuda: busca la guía que mejor responde una pregunta escrita en
 * lenguaje natural. Corre completo en el navegador, sin servicios externos y sin límite de consultas.
 *
 * Puntaje: por cada palabra con significado de la pregunta se busca su mejor coincidencia en la guía
 * (igual, mismo comienzo o con un error de digitación), ponderada por el campo donde aparece (título y
 * preguntas pesan más que el texto) y por lo rara que es la palabra entre todas las guías (IDF).
 *
 * Alcance: solo se responde con guías del módulo donde está la persona (más las generales) y que su
 * rol puede usar. En el inicio solo hay ayuda general.
 */
import { GUIAS, NOMBRE_MODULO, type Capacidad, type Guia, type ModuloAyuda } from "@/lib/asistente/guias";
import { guiaMenuPorId, seccionPreguntada } from "@/lib/asistente/guias-secciones";
import { distancia, normalizar, tokens } from "@/lib/asistente/texto";
import { claveDeBusqueda, DATOS_DE_MODULO } from "@/lib/asistente/consulta";

type Indice = { guia: Guia; campos: { peso: number; palabras: Set<string> }[]; frases: string[][] };

const PESO_TITULO = 3;
const PESO_PREGUNTAS = 3;
const PESO_CLAVES = 2.5;
const PESO_TEXTO = 1;

/** Puntaje mínimo (0 a 1) para responder sin dudar. */
export const UMBRAL_RESPUESTA = 0.42;
/** Por debajo de este puntaje no se sugiere nada. */
export const UMBRAL_SUGERENCIA = 0.2;
/** Si la segunda guía queda a esta proporción de la primera, se pregunta «¿se refiere a…?». */
const PROPORCION_AMBIGUA = 0.92;

function construirIndice(guias: Guia[]): { indice: Indice[]; idf: Map<string, number> } {
  const indice = guias.map((guia) => {
    const texto = [guia.respuesta, ...(guia.pasos ?? []), guia.nota ?? ""].join(" ");
    return {
      guia,
      campos: [
        { peso: PESO_TITULO, palabras: new Set(tokens(guia.titulo)) },
        { peso: PESO_PREGUNTAS, palabras: new Set(guia.preguntas.flatMap(tokens)) },
        { peso: PESO_CLAVES, palabras: new Set(guia.claves.flatMap(tokens)) },
        { peso: PESO_TEXTO, palabras: new Set(tokens(texto)) },
      ],
      frases: [guia.titulo, ...guia.preguntas].map((f) => [...new Set(tokens(f))]).filter((f) => f.length > 0),
    };
  });
  const df = new Map<string, number>();
  for (const it of indice) {
    const todas = new Set(it.campos.flatMap((c) => [...c.palabras]));
    for (const p of todas) df.set(p, (df.get(p) ?? 0) + 1);
  }
  const n = indice.length;
  const idf = new Map<string, number>();
  for (const [p, f] of df) idf.set(p, Math.log(1 + n / f));
  return { indice, idf };
}

let cache: ReturnType<typeof construirIndice> | null = null;
function datos() {
  return (cache ??= construirIndice(GUIAS));
}

/** Qué tan parecida es una palabra de la pregunta a una palabra de la guía (0 a 1). */
function parecido(q: string, p: string): number {
  if (q === p) return 1;
  if (q.length >= 4 && p.length >= 4 && (p.startsWith(q) || q.startsWith(p))) return Math.abs(q.length - p.length) <= 2 ? 0.8 : 0.55;
  if (q.length >= 5 && p.length >= 5) {
    const max = q.length >= 8 ? 2 : 1;
    if (distancia(q, p, max) <= max) return 0.7;
  }
  return 0;
}

const vecinas = new Map<string, Map<string, number>>();

/** Palabras de las guías parecidas a una de la pregunta. Se guardan: comparar cada palabra una sola vez evita recorrer todas las guías de nuevo. */
function parecidas(q: string, vocabulario: Iterable<string>): Map<string, number> {
  let v = vecinas.get(q);
  if (!v) {
    v = new Map();
    for (const p of vocabulario) {
      const x = parecido(q, p);
      if (x > 0) v.set(p, x);
    }
    vecinas.set(q, v);
  }
  return v;
}

function idfDe(palabra: string, idf: Map<string, number>, maximo: number): number {
  return idf.get(palabra) ?? maximo; // palabra desconocida: pesa como la más rara
}

export type Candidato = { guia: Guia; puntaje: number };

/** Puntúa todas las guías para una pregunta. */
export function puntuar(pregunta: string, moduloActual: ModuloAyuda = "GENERAL"): Candidato[] {
  const q = [...new Set(tokens(pregunta))];
  if (q.length === 0) return [];
  const { indice, idf } = datos();
  const maxIdf = Math.max(...idf.values());
  const cercanas = new Map(q.map((w) => [w, parecidas(w, idf.keys())]));
  const total = q.reduce((s, w) => s + idfDe(w, idf, maxIdf), 0);

  return indice
    .map(({ guia, campos, frases }) => {
      let suma = 0;
      for (const w of q) {
        let mejor = 0;
        for (const c of campos) {
          if (c.peso <= mejor) continue;
          let m = 0;
          for (const [p, x] of cercanas.get(w)!) if (x > m && c.palabras.has(p)) m = x;
          mejor = Math.max(mejor, m * c.peso);
        }
        suma += (mejor / PESO_TITULO) * idfDe(w, idf, maxIdf);
      }
      // Cobertura: cuánto de la pregunta explica la guía.
      const cobertura = suma / total;
      // Cercanía: cuánto se parece la pregunta a alguna de las formas de preguntarlo de la guía
      // (distingue «hacer un memorando» de «no tengo acceso a memorandos»).
      let cercania = 0;
      for (const f of frases) {
        let comunes = 0;
        for (const p of f) if (q.some((w) => (cercanas.get(w)!.get(p) ?? 0) >= 0.7)) comunes++;
        cercania = Math.max(cercania, comunes / Math.max(f.length, q.length));
      }
      let puntaje = 0.7 * cobertura + 0.3 * cercania;
      if (moduloActual !== "GENERAL" && guia.modulo === moduloActual) puntaje *= 1.12;
      return { guia, puntaje };
    })
    .filter((c) => c.puntaje > 0)
    .sort((a, b) => b.puntaje - a.puntaje);
}

// ───────────────────────── Conversación ─────────────────────────

export type Respuesta =
  | { tipo: "guia"; guia: Guia; sinAcceso: boolean; relacionadas: Guia[] }
  | { tipo: "aclarar"; texto: string; opciones: Guia[] }
  | { tipo: "charla"; texto: string; sugerencias?: string[] }
  | { tipo: "sin-respuesta"; texto: string; opciones: Guia[] }
  /** La pregunta es de otro módulo que la persona tiene: se le indica ir allá, sin mostrar la guía. */
  | { tipo: "otro-modulo"; modulo: ModuloAyuda };

const SALUDO = /^(hola|buen[oa]s?( dias| tardes| noches)?|saludos|que (mas|tal)|hey|holi)\b/;
const GRACIAS = /^(muchas )?(gracias|mil gracias|listo gracias|ok gracias|perfecto|excelente|genial|super|vale)\b/;
const DESPEDIDA = /^(chao|adios|hasta luego|nos vemos|bye)\b/;
const QUIEN = /(quien eres|que eres|como funcionas|eres un robot|eres humano|que puedes hacer|en que me ayudas|para que sirves)/;

function charla(pregunta: string): Respuesta | null {
  const n = normalizar(pregunta);
  if (!n) return null;
  const quedaAlgo = tokens(pregunta).length > 0;
  if (QUIEN.test(n))
    return {
      tipo: "charla",
      texto:
        "Soy el asistente de ayuda del SIC. Conozco los procedimientos de la plataforma y le explico paso a paso cómo hacerlos, con el enlace a la pantalla. Todo funciona dentro del SIC: su pregunta no sale a ningún servicio externo. Pregúnteme como le preguntaría a un compañero.",
    };
  if (SALUDO.test(n) && !quedaAlgo) return { tipo: "charla", texto: "¡Hola! ¿En qué le puedo ayudar? Cuénteme qué necesita hacer en el SIC." };
  if (GRACIAS.test(n) && !quedaAlgo) return { tipo: "charla", texto: "¡Con gusto! Si necesita algo más, aquí estoy." };
  if (DESPEDIDA.test(n) && !quedaAlgo) return { tipo: "charla", texto: "¡Que le vaya muy bien! Aquí estaré cuando me necesite." };
  return null;
}

export type OpcionesResponder = {
  moduloActual?: ModuloAyuda;
  /** Módulos que la persona tiene habilitados (GENERAL siempre). */
  puede: (m: ModuloAyuda) => boolean;
  /** Acciones de su rol (convertir VITAL, planear visitas, crear contratos…). Sin esto, ninguna. */
  tiene?: (c: Capacidad) => boolean;
  /** Pregunta anterior: si la nueva es corta («¿y para responderlo?»), se combina con ella. */
  anterior?: string;
};

/** Módulo cuyas guías y datos se muestran: donde está la persona, si lo tiene habilitado; si no, solo lo general. */
export function ambitoDe(moduloActual: ModuloAyuda | undefined, puede: (m: ModuloAyuda) => boolean): ModuloAyuda {
  const m = moduloActual ?? "GENERAL";
  return puede(m) ? m : "GENERAL";
}

/** La guía es del módulo donde está la persona (o general). */
export function guiaEnAmbito(guia: Guia, ambito: ModuloAyuda): boolean {
  return guia.modulo === "GENERAL" || guia.modulo === ambito;
}

/** La persona puede hacer lo que explica la guía: tiene el módulo y, si la guía lo pide, el rol. */
export function guiaPermitida(guia: Guia, op: Pick<OpcionesResponder, "puede" | "tiene">): boolean {
  return op.puede(guia.modulo) && (!guia.requiere || Boolean(op.tiene?.(guia.requiere)));
}

/** Relacionadas del mismo módulo que la persona puede usar (no repite la guía principal). */
export function relacionadasDe(guia: Guia, ambito: ModuloAyuda, op: Pick<OpcionesResponder, "puede" | "tiene">): Guia[] {
  return (guia.relacionadas ?? [])
    .map((id) => GUIAS.find((g) => g.id === id) ?? guiaMenuPorId(id, (c) => Boolean(op.tiene?.(c))))
    .filter((g): g is Guia => Boolean(g && g.id !== guia.id && guiaEnAmbito(g, ambito) && guiaPermitida(g, op)))
    .slice(0, guia.menu ? undefined : 3);
}

/** Responde una pregunta: guía, aclaración entre varias, charla o «no encontré». */
export function responder(pregunta: string, op: OpcionesResponder): Respuesta {
  const c = charla(pregunta);
  if (c) return c;
  const modulo = ambitoDe(op.moduloActual, op.puede);

  // «¿Qué hay en…?» se contesta con lo que trae esa sección del menú. Si solo se pregunta dónde queda, primero va la guía que lo explica.
  const seccion = seccionPreguntada(pregunta, modulo, (x) => Boolean(op.tiene?.(x)));
  const delMenu = (guia: Guia): Respuesta => ({ tipo: "guia", guia, sinAcceso: false, relacionadas: relacionadasDe(guia, modulo, op) });
  if (seccion?.segura) return delMenu(seccion.guia);

  const candidatos = puntuar(pregunta, modulo);
  const propia = decidir(candidatos, modulo, op);
  // Seguimiento corto («¿y para responderlo?», «¿y en GECON?»): si la pregunta sola no basta, se
  // interpreta junto con la anterior.
  const clara = propia.tipo === "guia" && (candidatos[0]?.puntaje ?? 0) >= UMBRAL_RESPUESTA + 0.2;
  if (seccion && propia.tipo !== "guia") return delMenu(seccion.guia);
  if (op.anterior && tokens(pregunta).length <= 2 && !clara) {
    const conContexto = decidir(puntuar(`${op.anterior} ${pregunta}`, modulo), modulo, op);
    if (conContexto.tipo === "guia") return conContexto;
  }
  return propia;
}

function decidir(lista: Candidato[], modulo: ModuloAyuda, op: OpcionesResponder): Respuesta {
  // Solo cuentan las guías de este módulo y las generales.
  let candidatos = lista.filter((x) => guiaEnAmbito(x.guia, modulo));
  const permitida = (g: Guia) => guiaPermitida(g, op);

  // Si la pregunta es claramente de otro módulo que la persona tiene, se le dice dónde preguntar,
  // sin mostrar pasos ni datos de ese módulo.
  const global = lista[0];
  const local = candidatos[0]?.puntaje ?? 0;
  if (
    global &&
    !guiaEnAmbito(global.guia, modulo) &&
    global.puntaje >= UMBRAL_RESPUESTA &&
    local < Math.max(UMBRAL_RESPUESTA, global.puntaje * 0.85) &&
    permitida(global.guia)
  )
    return { tipo: "otro-modulo", modulo: global.guia.modulo };

  // Entre guías casi empatadas se prefiere la que la persona puede usar según su rol.
  const top = candidatos[0];
  if (top && !permitida(top.guia)) {
    const alterna = candidatos.find((x) => permitida(x.guia) && x.puntaje >= top.puntaje * 0.9);
    if (alterna) candidatos = [alterna, ...candidatos.filter((x) => x !== alterna)];
  }
  // Las opciones que se ofrecen para elegir son solo las que su rol puede usar.
  const elegibles = candidatos.filter((x) => permitida(x.guia));

  const [primero, segundo] = candidatos;
  if (!primero || primero.puntaje < UMBRAL_SUGERENCIA) {
    // Nunca un callejón sin salida: se ofrecen los temas más cercanos o, si no hay, las guías de orientación.
    const cercanas = elegibles.filter((x) => x.puntaje >= 0.12).slice(0, 3).map((x) => x.guia);
    const orientacion = ["buscar-datos-asistente", "que-es-sic", "manuales"].map((id) => GUIAS.find((g) => g.id === id)).filter((g): g is Guia => Boolean(g));
    return {
      tipo: "sin-respuesta",
      texto: cercanas.length
        ? "No encontré una guía exacta para eso. ¿Se refiere a alguno de estos temas? Si no, cuéntemelo con otras palabras."
        : modulo === "GENERAL"
          ? "No encontré una guía general para eso. Si es de un módulo, entre al módulo y pregúnteme allí. Esto también le puede servir:"
          : `No encontré una guía de ${NOMBRE_MODULO[modulo]} para eso. ¿Me lo cuenta con otras palabras?${
              DATOS_DE_MODULO[modulo].length ? ` Si busca un dato, escríbame ${claveDeBusqueda(modulo)}.` : ""
            } Esto también le puede servir:`,
      opciones: cercanas.length ? cercanas : orientacion,
    };
  }

  if (primero.puntaje < UMBRAL_RESPUESTA) {
    const opciones = elegibles.filter((x) => x.puntaje >= UMBRAL_SUGERENCIA).slice(0, 3).map((x) => x.guia);
    return {
      tipo: "sin-respuesta",
      texto: opciones.length ? "No estoy seguro de haberle entendido. ¿Se refiere a alguno de estos temas?" : "No estoy seguro de haberle entendido. ¿Me lo cuenta con otras palabras?",
      opciones,
    };
  }

  if (segundo && segundo.guia.id !== primero.guia.id && segundo.puntaje >= primero.puntaje * PROPORCION_AMBIGUA) {
    const empatados = elegibles.filter((x) => x.puntaje >= primero.puntaje * PROPORCION_AMBIGUA);
    // Si solo una de las opciones es propia del módulo donde está la persona, esa es la que busca.
    const delModulo = empatados.filter((x) => x.guia.modulo === modulo);
    if (modulo !== "GENERAL" && delModulo.length === 1) {
      const g = delModulo[0]!.guia;
      return { tipo: "guia", guia: g, sinAcceso: false, relacionadas: relacionadasDe(g, modulo, op) };
    }
    if (empatados.length > 1)
      return { tipo: "aclarar", texto: "Puede ser una de estas cosas. ¿Cuál de ellas necesita?", opciones: empatados.slice(0, 3).map((x) => x.guia) };
    if (empatados.length === 1) {
      const g = empatados[0]!.guia;
      return { tipo: "guia", guia: g, sinAcceso: false, relacionadas: relacionadasDe(g, modulo, op) };
    }
  }

  const sinAcceso = !permitida(primero.guia);
  return { tipo: "guia", guia: primero.guia, sinAcceso, relacionadas: sinAcceso ? [] : relacionadasDe(primero.guia, modulo, op) };
}

/** Introducción variada para que las respuestas no suenen todas iguales. */
const ENTRADAS = ["Claro, le cuento.", "¡Con gusto!", "Así se hace:", "Le explico.", "Mire, es sencillo."];
export function entradaPara(guia: Guia): string {
  let h = 0;
  for (const ch of guia.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ENTRADAS[h % ENTRADAS.length]!;
}
