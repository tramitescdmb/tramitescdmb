/**
 * Formato del memorando institucional (modelo: memorando ADEI – 054 /2026): número por oficina y año,
 * ciudad y fecha, PARA / DE con nombre y cargo, asunto, cuerpo, firma y cuadro Proyectó / Revisó /
 * Oficina responsable. Funciones puras: sin base de datos, para poder probarlas.
 */

export type PersonaMemorando = { nombre: string; cargo: string };
/** Proyectó / revisó: con el id del usuario para encontrar su firma (los memorandos viejos no lo guardaban). */
export type ResponsableMemorando = PersonaMemorando & { id?: string };

/**
 * Envío masivo: a todos los funcionarios de planta, a todos los contratistas o a todos. Llega como
 * notificación en la plataforma (campana y bandeja «Sin leer»), no por correo. Cada persona queda con
 * su propia entrega y su fecha de lectura (Distribucion).
 */
export type GrupoMasivoMemorando = "PLANTA" | "CONTRATISTAS" | "TODOS";

export const GRUPOS_MASIVOS_MEMORANDO: Record<GrupoMasivoMemorando, { etiqueta: string; para: string }> = {
  PLANTA: { etiqueta: "Todos los funcionarios de planta", para: "FUNCIONARIOS DE PLANTA DE LA CDMB" },
  CONTRATISTAS: { etiqueta: "Todos los contratistas", para: "CONTRATISTAS DE LA CDMB" },
  TODOS: { etiqueta: "Todos (funcionarios de planta y contratistas)", para: "FUNCIONARIOS Y CONTRATISTAS DE LA CDMB" },
};

export function esGrupoMasivo(v: unknown): v is GrupoMasivoMemorando {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(GRUPOS_MASIVOS_MEMORANDO, v);
}

export type DatosMemorando = {
  version: 1;
  consecutivo: number;
  numero: string;
  ciudad: string;
  para: PersonaMemorando;
  de: PersonaMemorando;
  /** Quienes proyectaron y revisaron (cuadro al pie). Los memorandos viejos guardaban uno solo de cada uno. */
  proyectos: ResponsableMemorando[];
  revisores: ResponsableMemorando[];
  oficina: string;
  /** Solo en envíos masivos: a qué grupo se dirigió y a cuántas personas se entregó al firmarlo. */
  masivo?: { grupo: GrupoMasivoMemorando; total: number } | null;
  /**
   * Entrega: si lleva firmas de proyectó / revisó, queda retenido hasta la última firma (ver
   * memorandos-envio.ts). El plazo de respuesta se cuenta desde la entrega.
   */
  envio?: { retenido: boolean; plazoRespuestaDias: number | null; liberadoEn: string | null } | null;
};

export const CIUDAD_MEMORANDO = "Bucaramanga";

const SIN_TILDE: Record<string, string> = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U", Ü: "U" };

/** Sigla de una oficina escrita por el administrador: 2 a 12 letras, números o guiones, empezando por letra. */
export function normalizarSiglaOficina(texto: string | null | undefined): string | null {
  const limpio = (texto ?? "")
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[ÁÉÍÓÚÜ]/g, (c) => SIN_TILDE[c] ?? c);
  return /^[A-ZÑ][A-ZÑ0-9-]{1,11}$/.test(limpio) ? limpio : null;
}

/**
 * Sigla de la oficina para el número del memorando. Los nombres de las dependencias terminan en su
 * sigla («Oficina Asesora de Direccionamiento Estratégico Institucional - ADEI», «… - SEYCA - Grupo …»):
 * se toma la última parte en mayúsculas. Si no hay, se usa el código de la dependencia. La sigla guardada en
 * Administración → Consecutivos (`Dependencia.sigla`) tiene prioridad.
 */
export function siglaDependencia(nombre: string | null | undefined, codigo: string | null | undefined, guardada?: string | null): string {
  const propia = normalizarSiglaOficina(guardada);
  if (propia) return propia;
  const partes = (nombre ?? "").split(/\s+-\s+/).map((p) => p.trim());
  const siglas = partes.filter((p) => /^[A-ZÁÉÍÓÚÑ]{2,10}$/.test(p));
  if (siglas.length) return siglas[siglas.length - 1]!;
  if (/^direcci[oó]n general$/i.test((nombre ?? "").trim())) return "DG";
  return (codigo ?? "").trim() || "MEMO";
}

export function formatearNumeroMemorando(sigla: string, consecutivo: number, anio: number): string {
  return `${sigla} – ${String(consecutivo).padStart(3, "0")} /${anio}`;
}

export function serieConsecutivoMemorando(codigoDependencia: string): string {
  return `MEMO-${codigoDependencia}`;
}

function persona(v: unknown): PersonaMemorando | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const nombre = typeof o.nombre === "string" ? o.nombre.trim() : "";
  const cargo = typeof o.cargo === "string" ? o.cargo.trim() : "";
  return nombre ? { nombre, cargo } : null;
}

function responsable(v: unknown): ResponsableMemorando | null {
  const p = persona(v);
  if (!p) return null;
  const id = (v as Record<string, unknown>).id;
  return typeof id === "string" && id ? { ...p, id } : p;
}

/** Lista de responsables: la nueva (arreglo) o, en memorandos viejos, la persona única. */
function responsables(lista: unknown, unico: unknown): ResponsableMemorando[] {
  if (Array.isArray(lista)) return lista.map(responsable).filter((x): x is ResponsableMemorando => Boolean(x));
  const u = responsable(unico);
  return u ? [u] : [];
}

function leerMasivo(v: unknown): DatosMemorando["masivo"] {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return esGrupoMasivo(o.grupo) ? { grupo: o.grupo, total: Math.max(0, Math.floor(Number(o.total) || 0)) } : null;
}

/** Lee lo guardado en Comunicacion.datosMemorando. Devuelve null si no es un memorando del formato nuevo. */
export function leerDatosMemorando(v: unknown): DatosMemorando | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const para = persona(o.para);
  const de = persona(o.de);
  if (!para || !de || typeof o.numero !== "string") return null;
  return {
    version: 1,
    consecutivo: Number(o.consecutivo) || 0,
    numero: o.numero,
    ciudad: typeof o.ciudad === "string" && o.ciudad.trim() ? o.ciudad.trim() : CIUDAD_MEMORANDO,
    para,
    de,
    proyectos: responsables(o.proyectos, o.proyecto),
    revisores: responsables(o.revisores, o.reviso),
    oficina: typeof o.oficina === "string" ? o.oficina : "",
    masivo: leerMasivo(o.masivo),
  };
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «5 de febrero de 2026», en hora de Colombia. */
export function fechaLargaMemorando(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(fecha);
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value);
  return `${v("day")} de ${MESES[v("month") - 1]} de ${v("year")}`;
}

/**
 * Cuerpo del memorando. Se escribe como texto (es lo que queda firmado) con dos marcas sencillas:
 * **texto** para negrilla, y filas que empiezan y terminan en «|» para una tabla (la primera fila es el
 * encabezado). Un renglón en blanco separa párrafos.
 */
export type BloqueCuerpo =
  | { tipo: "parrafo"; lineas: SegmentoTexto[][] }
  | { tipo: "tabla"; filas: SegmentoTexto[][][] }
  | { tipo: "imagen"; src: string };
export type SegmentoTexto = { texto: string; negrilla: boolean; subrayado?: boolean };

/**
 * Formato del cuerpo (lo que guarda el editor y lo que queda firmado, en texto): **negrilla**,
 * ++subrayado++, filas | a | b | para tablas y una imagen sola en su renglón: ![imagen](/api/memorandos/imagenes/…).
 * Los memorandos anteriores, en texto plano, se leen igual.
 */
const MARCAS = [
  { re: /\*\*(.+?)\*\*/, campo: "negrilla" },
  { re: /\+\+(.+?)\+\+/, campo: "subrayado" },
] as const;

export function segmentosTexto(linea: string, base: { negrilla: boolean; subrayado: boolean } = { negrilla: false, subrayado: false }): SegmentoTexto[] {
  const out: SegmentoTexto[] = [];
  const empujar = (texto: string, f: { negrilla: boolean; subrayado: boolean }) => {
    if (!texto) return;
    out.push(f.subrayado ? { texto, negrilla: f.negrilla, subrayado: true } : { texto, negrilla: f.negrilla });
  };
  let resto = linea;
  while (resto) {
    // La marca que aparece primero manda; su contenido puede llevar la otra (negrilla y subrayado a la vez).
    let mejor: { m: RegExpExecArray; campo: "negrilla" | "subrayado" } | null = null;
    for (const { re, campo } of MARCAS) {
      const m = re.exec(resto);
      if (m && (!mejor || m.index < mejor.m.index)) mejor = { m, campo };
    }
    if (!mejor) {
      empujar(resto, base);
      break;
    }
    empujar(resto.slice(0, mejor.m.index), base);
    out.push(...segmentosTexto(mejor.m[1]!, { ...base, [mejor.campo]: true }));
    resto = resto.slice(mejor.m.index + mejor.m[0].length);
  }
  return out;
}

/** Ruta de una imagen del cuerpo: solo las que se subieron al módulo (nunca direcciones externas). */
export const RE_RUTA_IMAGEN_MEMORANDO = /^\/api\/memorandos\/imagenes\/\d{4}-[a-f0-9-]{36}\.(png|jpg)$/;
const RE_LINEA_IMAGEN = /^\s*!\[[^\]]*\]\(([^)\s]+)\)\s*$/;

export function imagenDeLinea(l: string): string | null {
  const m = RE_LINEA_IMAGEN.exec(l);
  return m && RE_RUTA_IMAGEN_MEMORANDO.test(m[1]!) ? m[1]! : null;
}

export const lineaImagen = (src: string) => `![imagen](${src})`;

const esFilaTabla = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const esSeparadorTabla = (l: string) => /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(l);

export function bloquesCuerpo(texto: string): BloqueCuerpo[] {
  const lineas = (texto ?? "").replace(/\r\n?/g, "\n").split("\n");
  const bloques: BloqueCuerpo[] = [];
  let parrafo: string[] = [];
  let tabla: string[] = [];
  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push({ tipo: "parrafo", lineas: parrafo.map((l) => segmentosTexto(l)) });
    parrafo = [];
  };
  const cerrarTabla = () => {
    const filas = tabla.filter((l) => !esSeparadorTabla(l));
    if (filas.length) {
      bloques.push({
        tipo: "tabla",
        filas: filas.map((l) => l.trim().slice(1, -1).split("|").map((c) => segmentosTexto(c.trim()))),
      });
    }
    tabla = [];
  };
  for (const l of lineas) {
    const imagen = imagenDeLinea(l);
    if (imagen) {
      cerrarParrafo();
      cerrarTabla();
      bloques.push({ tipo: "imagen", src: imagen });
    } else if (esFilaTabla(l)) {
      cerrarParrafo();
      tabla.push(l);
    } else if (!l.trim()) {
      cerrarParrafo();
      cerrarTabla();
    } else {
      cerrarTabla();
      parrafo.push(l);
    }
  }
  cerrarParrafo();
  cerrarTabla();
  return bloques;
}

type SerieTrd = { id: string; nombre: string; dependenciaId?: string | null; subseries: { id: string; nombre: string }[] };

function sinTildes(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Clasificación TRD preseleccionada para un memorando, siempre dentro de la TRD de la oficina que lo
 * envía (quien escribe puede cambiarla): primero una subserie «Memorandos»; si no hay, «Comunicaciones
 * (oficiales) internas»; si no, una serie «Memorandos» o una subserie interna de una serie de
 * comunicaciones. Si la oficina no tiene ninguna, no se preselecciona nada y la elige quien escribe
 * (decisión del usuario, 1-dic-2026: otra subserie «parecida» —un plan, una circular— queda mal).
 */
export function trdSugeridaMemorando(series: SerieTrd[], dependenciaId: string | null | undefined): { serieId: string; subserieId: string } | null {
  if (!dependenciaId) return null;
  const propias = series.filter((s) => s.dependenciaId === dependenciaId);
  const reglas: ((serie: string, subserie: string) => boolean)[] = [
    (_s, ss) => /memorand/.test(ss),
    (_s, ss) => /comunicacion(es)?\s+(oficiales\s+)?internas?/.test(ss),
    (s) => /memorand/.test(s),
    (s, ss) => /comunicacion/.test(s) && /intern/.test(ss),
  ];
  for (const regla of reglas) {
    for (const s of propias) {
      const ss = s.subseries.find((x) => regla(sinTildes(s.nombre), sinTildes(x.nombre)));
      if (ss) return { serieId: s.id, subserieId: ss.id };
    }
  }
  return null;
}
