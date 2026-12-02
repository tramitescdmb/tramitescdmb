/**
 * Motor de respuestas del asistente de ayuda: busca la guía que mejor responde una pregunta escrita en
 * lenguaje natural. Corre completo en el navegador, sin servicios externos y sin límite de consultas.
 *
 * Puntaje: por cada palabra con significado de la pregunta se busca su mejor coincidencia en la guía
 * (igual, mismo comienzo o con un error de digitación), ponderada por el campo donde aparece (título y
 * preguntas pesan más que el texto) y por lo rara que es la palabra entre todas las guías (IDF).
 * Se suma una bonificación si la guía es del módulo donde está la persona.
 */
import { GUIAS, NOMBRE_MODULO, type Guia, type ModuloAyuda } from "@/lib/asistente/guias";
import { distancia, normalizar, tokens } from "@/lib/asistente/texto";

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
  const total = q.reduce((s, w) => s + idfDe(w, idf, maxIdf), 0);

  return indice
    .map(({ guia, campos, frases }) => {
      let suma = 0;
      for (const w of q) {
        let mejor = 0;
        for (const c of campos) {
          if (c.peso <= mejor) continue;
          let m = c.palabras.has(w) ? 1 : 0;
          if (!m) for (const p of c.palabras) if ((m = Math.max(m, parecido(w, p))) >= 0.8) break;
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
        for (const p of f) if (q.some((w) => parecido(w, p) >= 0.7)) comunes++;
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
  | { tipo: "sin-respuesta"; texto: string; opciones: Guia[] };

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

/** Relacionadas que la persona puede usar (no repite la guía principal). */
function relacionadasDe(guia: Guia, puede: (m: ModuloAyuda) => boolean): Guia[] {
  return (guia.relacionadas ?? [])
    .map((id) => GUIAS.find((g) => g.id === id))
    .filter((g): g is Guia => Boolean(g && puede(g.modulo)))
    .slice(0, 3);
}

export type OpcionesResponder = {
  moduloActual?: ModuloAyuda;
  /** Módulos que la persona tiene habilitados (GENERAL siempre). */
  puede: (m: ModuloAyuda) => boolean;
  /** Pregunta anterior: si la nueva es corta («¿y en GECON?»), se combina con ella. */
  anterior?: string;
};

/** Responde una pregunta: guía, aclaración entre varias, charla o «no encontré». */
export function responder(pregunta: string, op: OpcionesResponder): Respuesta {
  const c = charla(pregunta);
  if (c) return c;
  const modulo = op.moduloActual ?? "GENERAL";

  const candidatos = puntuar(pregunta, modulo);
  const propia = decidir(candidatos, modulo, op);
  // Seguimiento corto («¿y para responderlo?», «¿y en GECON?»): si la pregunta sola no basta, se
  // interpreta junto con la anterior.
  const clara = propia.tipo === "guia" && (candidatos[0]?.puntaje ?? 0) >= UMBRAL_RESPUESTA + 0.2;
  if (op.anterior && tokens(pregunta).length <= 2 && !clara) {
    const conContexto = decidir(puntuar(`${op.anterior} ${pregunta}`, modulo), modulo, op);
    if (conContexto.tipo === "guia") return conContexto;
  }
  return propia;
}

function decidir(lista: Candidato[], modulo: ModuloAyuda, op: OpcionesResponder): Respuesta {
  let candidatos = lista;
  // Entre guías casi empatadas se prefiere la que la persona puede usar.
  const top = candidatos[0];
  if (top && !op.puede(top.guia.modulo)) {
    const alterna = candidatos.find((x) => op.puede(x.guia.modulo) && x.puntaje >= top.puntaje * 0.9);
    if (alterna) candidatos = [alterna, ...candidatos.filter((x) => x !== alterna)];
  }

  const [primero, segundo] = candidatos;
  if (!primero || primero.puntaje < UMBRAL_SUGERENCIA) {
    // Nunca un callejón sin salida: se ofrecen los temas más cercanos o, si no hay, las guías de orientación.
    const cercanas = candidatos.filter((x) => x.puntaje >= 0.12 && op.puede(x.guia.modulo)).slice(0, 3).map((x) => x.guia);
    const orientacion = ["buscar-datos-asistente", "que-es-sic", "manuales"].map((id) => GUIAS.find((g) => g.id === id)).filter((g): g is Guia => Boolean(g));
    return {
      tipo: "sin-respuesta",
      texto: cercanas.length
        ? "No encontré una guía exacta para eso. ¿Se refiere a alguno de estos temas? Si no, cuéntemelo con otras palabras (por ejemplo, «¿cómo firmo un documento?»)."
        : "No encontré una guía para eso. ¿Me lo cuenta con otras palabras? Por ejemplo: «¿cómo firmo un documento?» o «¿dónde radico un trámite?». Si busca un dato, escríbame la cédula, el NIT, el número de expediente o el nombre. Esto también le puede servir:",
      opciones: cercanas.length ? cercanas : orientacion,
    };
  }

  if (primero.puntaje < UMBRAL_RESPUESTA) {
    const opciones = candidatos.filter((x) => x.puntaje >= UMBRAL_SUGERENCIA).slice(0, 3).map((x) => x.guia);
    return { tipo: "sin-respuesta", texto: "No estoy seguro de haberle entendido. ¿Se refiere a alguno de estos temas?", opciones };
  }

  if (segundo && segundo.guia.id !== primero.guia.id && segundo.puntaje >= primero.puntaje * PROPORCION_AMBIGUA) {
    const empatados = candidatos.filter((x) => x.puntaje >= primero.puntaje * PROPORCION_AMBIGUA);
    // Si solo una de las opciones es del módulo donde está la persona, esa es la que busca.
    const delModulo = empatados.filter((x) => x.guia.modulo === modulo && op.puede(x.guia.modulo));
    if (modulo !== "GENERAL" && delModulo.length === 1) {
      const g = delModulo[0]!.guia;
      return { tipo: "guia", guia: g, sinAcceso: false, relacionadas: relacionadasDe(g, op.puede) };
    }
    const opciones = candidatos.filter((x) => x.puntaje >= primero.puntaje * PROPORCION_AMBIGUA).slice(0, 3).map((x) => x.guia);
    const modulos = new Set(opciones.map((g) => g.modulo));
    const texto =
      modulos.size > 1
        ? `Eso se hace de forma distinta según el módulo. ¿A cuál se refiere? (${[...modulos].map((m) => NOMBRE_MODULO[m]).join(", ")})`
        : "Puede ser una de estas cosas. ¿Cuál de ellas necesita?";
    return { tipo: "aclarar", texto, opciones };
  }

  const sinAcceso = !op.puede(primero.guia.modulo);
  return { tipo: "guia", guia: primero.guia, sinAcceso, relacionadas: sinAcceso ? [] : relacionadasDe(primero.guia, op.puede) };
}

/** Introducción variada para que las respuestas no suenen todas iguales. */
const ENTRADAS = ["Claro, le cuento.", "¡Con gusto!", "Así se hace:", "Le explico.", "Mire, es sencillo."];
export function entradaPara(guia: Guia): string {
  let h = 0;
  for (const ch of guia.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ENTRADAS[h % ENTRADAS.length]!;
}
