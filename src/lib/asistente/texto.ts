/**
 * Procesamiento de lenguaje del asistente de ayuda. Todo corre en el navegador del funcionario:
 * no se envía la pregunta a ningún servicio externo ni se usa IA de terceros.
 *
 * El texto pasa por: minúsculas y sin tildes → sinónimos y expresiones coloquiales → palabras vacías
 * fuera → raíz (stemming liviano en español). Así «¿cómo hago un memo?», «crear memorandos» y
 * «redactar un memorándum» terminan en las mismas raíces.
 */

/** Minúsculas, sin tildes ni signos; la ñ queda como n. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Palabras que no aportan significado a la búsqueda. */
const VACIAS = new Set(
  (
    "a al algo algun alguna alguno algunos ante antes aqui asi aun bien cada como con contra cual cuales cuando de del desde " +
    "donde el ella ellas ellos en entre era es esa ese eso esta estan este esto estos fue ha hay he la las le les lo los mas me " +
    "mi mis mucho muy ni no nos o para pero poco por porque pues que quien se sea segun ser si sin sobre solo su sus " +
    "mucha muchas muchos tambien tan te ti tiene tengo todo tu tus un una uno unos unas usted ustedes y ya yo " +
    // muletillas y verbos de la pregunta que no dicen qué se busca
    "hola buenas buenos dias tardes noches favor porfa porfavor gracias necesito quiero quisiera queria deseo puedo podria puede " +
    "pueden debo debe deberia hago hace hacer hacerlo hacerla saber sabe se cosa cosas forma manera modo paso pasos ayuda ayudame " +
    "ayudeme explicame expliqueme digame dime ok vale bueno entonces alli ahi aca alla eh pues sistema sic plataforma aplicativo"
  ).split(" ")
);

/**
 * Sinónimos y coloquialismos → palabra canónica. Se aplica antes de sacar la raíz.
 * Las claves y los valores van normalizados (sin tildes).
 */
const SINONIMOS: Record<string, string> = {
  // memorandos
  memo: "memorando",
  memos: "memorando",
  memorandum: "memorando",
  memorandums: "memorando",
  memorandos: "memorando",
  // firma
  firmar: "firma",
  firmo: "firma",
  firmas: "firma",
  firmado: "firma",
  firmados: "firma",
  firmada: "firma",
  rubrica: "firma",
  rubricar: "firma",
  autografa: "firma",
  // crear / redactar
  nuevo: "crear",
  nueva: "crear",
  nuevos: "crear",
  elaborar: "crear",
  elaboro: "crear",
  redactar: "crear",
  redacto: "crear",
  escribir: "crear",
  escribo: "crear",
  generar: "crear",
  genero: "crear",
  hacer: "crear",
  armar: "crear",
  montar: "crear",
  creo: "crear",
  abrir: "crear",
  abro: "crear",
  iniciar: "crear",
  empezar: "crear",
  // enviar
  mandar: "enviar",
  mando: "enviar",
  envio: "enviar",
  remitir: "enviar",
  despachar: "enviar",
  // buscar / consultar
  consultar: "buscar",
  consulto: "buscar",
  encontrar: "buscar",
  encuentro: "buscar",
  hallar: "buscar",
  ubicar: "buscar",
  ubico: "buscar",
  localizar: "buscar",
  busco: "buscar",
  mirar: "ver",
  miro: "ver",
  veo: "ver",
  visualizar: "ver",
  // expediente / trámite
  expedientes: "expediente",
  carpeta: "expediente",
  caso: "expediente",
  proceso: "expediente",
  tramites: "tramite",
  solicitudes: "solicitud",
  peticion: "solicitud",
  radicacion: "radicar",
  radico: "radicar",
  radicado: "radicar",
  radicados: "radicar",
  // contratación
  contratacion: "contrato",
  contratos: "contrato",
  contractual: "contrato",
  gecon: "contrato",
  contratistas: "contratista",
  supervisora: "supervisor",
  supervisores: "supervisor",
  // documentos
  documentos: "documento",
  archivo: "documento",
  archivos: "documento",
  pdf: "documento",
  anexo: "documento",
  anexos: "documento",
  adjunto: "documento",
  adjuntar: "cargar",
  subir: "cargar",
  subo: "cargar",
  anexar: "cargar",
  descargar: "descargar",
  bajar: "descargar",
  imprimir: "descargar",
  // usuarios y acceso
  clave: "contrasena",
  password: "contrasena",
  contrasenas: "contrasena",
  permiso: "acceso",
  permisos: "acceso",
  rol: "acceso",
  roles: "acceso",
  perfil: "acceso",
  perfiles: "acceso",
  habilitar: "acceso",
  entrar: "acceso",
  ingresar: "acceso",
  // mapa
  mapa: "visor",
  mapas: "visor",
  geovisor: "visor",
  capa: "capa",
  capas: "capa",
  coordenada: "coordenadas",
  ubicacion: "coordenadas",
  gps: "coordenadas",
  punto: "coordenadas",
  puntos: "coordenadas",
  // visitas
  visitas: "visita",
  salida: "visita",
  // histórico
  historico: "sinca",
  historicos: "sinca",
  antiguo: "sinca",
  antiguos: "sinca",
  viejo: "sinca",
  viejos: "sinca",
  // avisos
  notificacion: "aviso",
  notificaciones: "aviso",
  alerta: "aviso",
  alertas: "aviso",
  campana: "aviso",
  avisos: "aviso",
  pendientes: "pendiente",
  tareas: "pendiente",
  tarea: "pendiente",
  // respuesta
  contestar: "responder",
  contesto: "responder",
  respondo: "responder",
  respuesta: "responder",
  // devolver / corregir
  regresar: "devolver",
  retroceder: "devolver",
  corregir: "correccion",
  corrijo: "correccion",
  arreglar: "correccion",
  editar: "modificar",
  cambiar: "modificar",
  cambio: "modificar",
  actualizar: "modificar",
  // borrar
  borrar: "eliminar",
  quitar: "eliminar",
  anular: "eliminar",
  cancelar: "eliminar",
  // asignar
  reasignar: "asignar",
  repartir: "asignar",
  delegar: "asignar",
};

/** Sufijos que se recortan para llegar a la raíz (del más largo al más corto). */
const SUFIJOS = [
  "amientos", "imientos", "aciones", "iciones", "amiento", "imiento", "adoras", "adores", "ancias",
  "acion", "icion", "adora", "ador", "ancia", "mente", "ando", "iendo", "aron", "ieron",
  "ados", "idos", "adas", "idas", "ado", "ido", "ada", "ida", "aba", "ian", "ar", "er", "ir", "an", "en",
  "as", "es", "os", "a", "e", "o", "s",
];

/** Raíz aproximada de una palabra en español. Se aplica igual a la pregunta y a las guías. */
export function raiz(palabra: string): string {
  if (palabra.length <= 4 || /^\d+$/.test(palabra)) return palabra;
  for (const s of SUFIJOS) {
    if (palabra.endsWith(s) && palabra.length - s.length >= 4) return palabra.slice(0, -s.length);
  }
  return palabra;
}

/** Palabra canónica (sinónimo) de una palabra ya normalizada. */
export function canonica(palabra: string): string {
  return SINONIMOS[palabra] ?? palabra;
}

/** Texto → lista de raíces con significado (sin palabras vacías). */
export function tokens(texto: string): string[] {
  const salida: string[] = [];
  for (let p of normalizar(texto).split(" ")) {
    if (!p || VACIAS.has(p)) continue;
    // Pronombres pegados al verbo: «responderlo», «firmarla», «enviarselo» → «responder», «firmar», «enviar».
    p = p.replace(/(ar|er|ir)(selos|selas|selo|sela|los|las|lo|la|les|le|me|se|nos)$/, "$1");
    const c = canonica(p);
    if (VACIAS.has(c) || (c.length < 2 && !/\d/.test(c))) continue;
    salida.push(raiz(c));
  }
  return salida;
}

/** Distancia de edición (Levenshtein) con corte temprano: devuelve max+1 si se pasa. */
export function distancia(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previa = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(previa[j]! + 1, actual[j - 1]! + 1, previa[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      actual.push(v);
      if (v < menor) menor = v;
    }
    if (menor > max) return max + 1;
    previa = actual;
  }
  return previa[b.length]!;
}

/** Quita de una pregunta lo que podría ser un dato personal antes de guardarla (cédulas, radicados, correos). */
export function anonimizar(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo]")
    .replace(/\d[\d.\-\s]{2,}\d/g, "#")
    .replace(/\d{3,}/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}
