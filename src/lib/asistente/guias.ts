/**
 * Base de guías del asistente de ayuda del SIC. Es también el manual rápido de la plataforma: cada guía
 * explica un procedimiento en lenguaje sencillo, con pasos y el enlace a la pantalla donde se hace.
 *
 * Para agregar o mejorar una guía basta con editar este archivo (no hay base de datos ni IA externa).
 * Las preguntas sin respuesta quedan en Administración → Asistente de ayuda: ahí se ve qué falta.
 *
 * Campos:
 * - preguntas: formas en que la gente lo pregunta (cuantas más y más coloquiales, mejor responde).
 * - claves: palabras sueltas relacionadas (siglas, nombres de pantallas, botones).
 * - modulo: módulo de la guía. Solo se muestra dentro de ese módulo (las GENERAL, en todos) y si la
 *   persona lo tiene habilitado.
 * - requiere: acción que solo hacen ciertos roles; sin ella, el asistente no muestra los pasos.
 */

import { GUIAS_RED } from "@/lib/asistente/guias-red-monitoreo";

import { NOMBRE_INSTRUMENTOS } from "@/lib/instrumentos";

export type ModuloAyuda =
  | "GENERAL"
  | "TRAMITES"
  | "VITAL"
  | "SINCA"
  | "SGDEA"
  | "GECON"
  | "MEMORANDOS"
  | "NEGOCIOS_VERDES"
  | "RED_MONITOREO"
  | "TASA_RETRIBUTIVA"
  | "ADMIN";

/** Acciones que solo hacen ciertos roles (se calculan en el servidor con los permisos de la persona). */
export type Capacidad =
  | "TRAMITES_PLANEAR"
  | "TRAMITES_FORMATOS_VISITA"
  | "VITAL_CONVERTIR"
  | "SGDEA_RADICAR"
  | "SGDEA_ARCHIVO"
  | "MEMORANDOS_ENVIAR"
  | "GECON_CREAR"
  | "GECON_TABLERO"
  | "GECON_CATALOGO"
  | "GECON_SOLICITUDES"
  | "NV_CONFIGURAR"
  | "RED_DESCARGA"
  | "RED_MINERIA"
  | "RED_CONSTRUCTOR"
  | "RED_SINCRONIZAR";

export type EnlaceGuia = { texto: string; href: string; modulo?: ModuloAyuda };

export type Guia = {
  id: string;
  modulo: ModuloAyuda;
  titulo: string;
  preguntas: string[];
  claves: string[];
  respuesta: string;
  pasos?: string[];
  /** Los pasos son puntos sueltos y no una secuencia: se muestran sin numerar. */
  sinOrden?: boolean;
  /** Describe una parte del menú: sale sin frase de entrada y con todas sus relacionadas. */
  menu?: boolean;
  nota?: string;
  enlaces?: EnlaceGuia[];
  relacionadas?: string[];
  requiere?: Capacidad;
};

export const NOMBRE_MODULO: Record<ModuloAyuda, string> = {
  GENERAL: "General",
  TRAMITES: "Trámites ambientales 2.0",
  VITAL: "VITAL",
  SINCA: "SINCA 1.0",
  SGDEA: "SGDEA",
  GECON: "GECON",
  MEMORANDOS: "Memorandos",
  NEGOCIOS_VERDES: "Negocios Verdes",
  RED_MONITOREO: "Red de monitoreo",
  TASA_RETRIBUTIVA: NOMBRE_INSTRUMENTOS,
  ADMIN: "Administración",
};

export const GUIAS: Guia[] = [
  // ───────────────────────────── General ─────────────────────────────
  {
    id: "pendientes-dashboard",
    modulo: "GENERAL",
    titulo: "Ver mis pendientes",
    preguntas: [
      "qué tengo pendiente",
      "dónde veo mis tareas",
      "qué me falta por hacer",
      "dónde está el dashboard",
      "volver al inicio",
      "mi trabajo de hoy",
    ],
    claves: ["dashboard", "inicio", "pendiente", "mi trabajo", "resumen", "panel"],
    respuesta:
      "Sus pendientes de todos los módulos están reunidos en el Dashboard, que es la primera pantalla al entrar. Ahí ve lo que tiene por firmar, por responder, visitas y expedientes asignados. Los pendientes de GECON se ven en el Panel de GECON.",
    pasos: [
      "Desde un módulo, pulse «Volver al SIC», arriba en el menú. Lo lleva al Dashboard.",
      "Revise la sección «Mi trabajo»: cada tarjeta lleva directo a la pantalla donde se atiende el pendiente.",
      "Los números del menú también le indican en qué módulo u opción tiene algo pendiente.",
    ],
    enlaces: [{ texto: "Ir al Dashboard", href: "/" }],
    relacionadas: ["campana-avisos", "firmas-en-espera"],
  },
  {
    id: "campana-avisos",
    modulo: "GENERAL",
    titulo: "Avisos de la campana",
    preguntas: [
      "dónde veo las notificaciones",
      "qué significa la campana",
      "me llegó un aviso y no lo encuentro",
      "cómo marco los avisos como leídos",
      "no me llegan los correos",
    ],
    claves: ["campana", "aviso", "notificacion", "correo", "alerta"],
    respuesta:
      "La campana, arriba a la derecha, le muestra los avisos del SIC: firmas pedidas, memorandos nuevos, expedientes asignados, visitas, rechazos y recordatorios. Muchos de esos avisos también le llegan al correo institucional.",
    pasos: [
      "Haga clic en la campana de la barra superior.",
      "Pulse un aviso para ir directo a lo que se le pide.",
      "Si un aviso no le llegó al correo, revise primero la campana: es la fuente principal; el correo es un refuerzo.",
    ],
    relacionadas: ["pendientes-dashboard"],
  },
  {
    id: "buscador-global",
    modulo: "GENERAL",
    titulo: "Buscar cualquier cosa en el SIC",
    preguntas: [
      "cómo busco un expediente rápido",
      "dónde busco un radicado",
      "buscar por cédula o NIT",
      "encontrar un solicitante",
    ],
    claves: ["buscador", "buscar", "radicado", "cedula", "nit", "numero", "barra superior"],
    respuesta:
      "En la barra superior hay un buscador general: escriba un número de expediente o de radicado, una cédula, un NIT o un nombre, y le muestra lo que encuentre en los módulos a los que usted tiene acceso. Dentro del SGDEA el mismo cuadro busca solo radicados y expedientes de archivo. Los contratos se buscan dentro de GECON.",
    pasos: [
      "Haga clic en el cuadro «Buscar trámite, expediente, radicado o solicitante…» de la barra superior.",
      "Escriba el dato (no importa si la cédula o el NIT llevan puntos o guiones).",
      "Pulse Enter y elija el resultado.",
    ],
    relacionadas: ["tramite-buscar-expediente", "sinca-buscar"],
  },
  {
    id: "mi-cuenta-contrasena",
    modulo: "GENERAL",
    titulo: "Cambiar mi contraseña",
    preguntas: [
      "cómo cambio mi contraseña",
      "se me venció la clave",
      "olvidé mi contraseña",
      "dónde veo mis datos de usuario",
      "mi cuenta",
    ],
    claves: ["contrasena", "clave", "mi cuenta", "vencida", "olvide", "usuario"],
    respuesta:
      "Su contraseña se cambia en «Mi cuenta». Si entra con el usuario de red de la CDMB (directorio activo), la clave es la misma del computador y se cambia con el área de Sistemas.",
    pasos: [
      "Haga clic en su nombre, arriba a la derecha, y elija «Mi cuenta».",
      "En «Cambiar mi contraseña» escriba la actual y la nueva dos veces.",
      "Pulse «Guardar». Si olvidó la contraseña, pídale al administrador del sistema que se la restablezca.",
    ],
    enlaces: [{ texto: "Abrir Mi cuenta", href: "/mi-cuenta" }],
  },
  {
    id: "acceso-modulos",
    modulo: "GENERAL",
    titulo: "No veo un módulo o una opción",
    preguntas: [
      "no me aparece el módulo",
      "por qué no veo GECON",
      "cómo pido permisos",
      "no tengo acceso a memorandos",
      "me sale el candado",
      "opción bloqueada",
      "quién me da acceso",
    ],
    claves: ["acceso", "permiso", "candado", "bloqueado", "modulo", "rol", "no aparece", "no veo"],
    respuesta:
      "Cada persona ve solo los módulos y opciones que tiene habilitados en su ficha de usuario. Si una opción sale atenuada con candado, al pasar el mouse le dice quién puede usarla.",
    pasos: [
      "Confirme con su jefe qué módulo o rol necesita.",
      "Pídale al administrador del sistema que lo habilite en Usuarios → su ficha (módulos, roles y alcance de trámites).",
      "Cierre sesión y vuelva a entrar para que se apliquen los cambios.",
    ],
    nota: "Dentro de un módulo, el menú muestra solo las opciones de ese módulo. Para ver los demás, pulse «Volver al SIC».",
    relacionadas: ["volver-al-sic", "admin-usuarios-roles"],
  },
  {
    id: "volver-al-sic",
    modulo: "GENERAL",
    titulo: "Cambiar de módulo",
    preguntas: [
      "cómo cambio de módulo",
      "cómo salgo de este módulo",
      "dónde están los otros módulos",
      "el menú cambió",
      "cómo vuelvo al SIC",
      "se me perdió el menú principal",
    ],
    claves: ["volver", "salir", "modulo", "menu", "principal", "otros"],
    respuesta:
      "Al entrar a un módulo, el menú muestra solo las opciones de ese módulo. «Volver al SIC», arriba en el menú, regresa al Dashboard, donde están todos los módulos que tiene habilitados.",
    pasos: ["Pulse «Volver al SIC».", "Elija el otro módulo en el menú lateral."],
    nota: "Dentro de un módulo, pregunte «qué hay en cada sección» y le muestro lo que trae cada opción de su menú.",
    enlaces: [{ texto: "Ir al Dashboard", href: "/" }],
    relacionadas: ["que-es-sic", "acceso-modulos"],
  },
  {
    id: "firmas-en-espera",
    modulo: "GENERAL",
    titulo: "Documentos que esperan la firma de otra persona",
    preguntas: [
      "yo ya firmé y el otro no ha firmado",
      "cómo le recuerdo a alguien que firme",
      "quién falta por firmar",
      "el documento está atascado en firmas",
      "firmas en espera",
    ],
    claves: ["firma", "espera", "recordar", "falta", "turno", "atascado", "pendiente"],
    respuesta:
      "En «Firmas en espera» ve los documentos que usted pidió firmar o ya firmó y que siguen esperando a otra persona en Trámites, SGDEA y Memorandos. Desde ahí puede enviarle un recordatorio. Las firmas de GECON se recuerdan desde los buzones de GECON.",
    pasos: [
      "Abra «Firmas en espera» desde el aviso de la campana o la advertencia de su buzón de firmas.",
      "Busque el documento: le indica a quién le corresponde el turno y desde cuándo.",
      "Pulse «Recordar»: la persona recibe el aviso en la campana y en su buzón (se puede recordar una vez cada 4 horas).",
    ],
    nota: "A los 3 y a los 10 días sin firma el SIC también avisa por correo de forma automática.",
    enlaces: [{ texto: "Abrir Firmas en espera", href: "/firmas-en-espera" }],
    relacionadas: ["firmar-documento-tramites", "memorando-proyecto-reviso"],
  },
  {
    id: "validar-firma",
    modulo: "GENERAL",
    titulo: "Verificar un documento firmado",
    preguntas: [
      "cómo sé si una firma es válida",
      "validar un documento firmado",
      "para qué sirve el código QR",
      "comprobar que un PDF es auténtico",
      "validador de firmas",
    ],
    claves: ["validar", "validador", "qr", "codigo", "autentico", "verificar", "sello"],
    respuesta:
      "Todo documento firmado en el SIC lleva un sello con un código y un QR. Cualquier persona, incluso fuera de la CDMB, puede comprobarlo en el Validador de firmas.",
    pasos: [
      "Abra el Validador de firmas.",
      "Escriba el código del sello o escanee el QR del documento.",
      "El validador le confirma quién firmó, cuándo y si el documento coincide con el original.",
    ],
    enlaces: [{ texto: "Abrir el Validador de firmas", href: "/validar-firma" }],
  },
  {
    id: "color-menu",
    modulo: "GENERAL",
    titulo: "Cambiar el color o el tamaño del menú",
    preguntas: [
      "cómo cambio el color del menú",
      "cómo contraigo el menú lateral",
      "el menú ocupa mucho espacio",
      "poner el menú azul",
    ],
    claves: ["color", "menu", "contraer", "tema", "lateral", "expandir"],
    respuesta:
      "Abajo del menú lateral tiene dos controles: «Contraer menú» lo deja solo con íconos, y el selector de color cambia el tono del menú. La preferencia queda guardada en ese navegador.",
  },
  {
    id: "manuales",
    modulo: "GENERAL",
    titulo: "Manuales y guías de referencia",
    preguntas: [
      "dónde está el manual",
      "hay un manual de usuario",
      "guía de referencia",
      "documentación del sistema",
      "instructivo",
    ],
    claves: ["manual", "guia", "instructivo", "referencia", "documentacion", "ayuda"],
    respuesta:
      "Además de este asistente, cuatro módulos tienen su guía de referencia completa (para leer o imprimir), con lo que hay en cada sección del menú: Trámites ambientales 2.0, SGDEA, GECON y Red de monitoreo. Le dejo los enlaces de los que usted tiene habilitados.",
    enlaces: [
      { texto: "Guía de Trámites ambientales 2.0", href: "/tramites-ambientales/ayuda", modulo: "TRAMITES" },
      { texto: "Guía del SGDEA", href: "/correspondencia/ayuda", modulo: "SGDEA" },
      { texto: "Guía de GECON", href: "/contratacion/ayuda", modulo: "GECON" },
      { texto: "Guía de la Red de monitoreo", href: "/red-monitoreo/ayuda", modulo: "RED_MONITOREO" },
    ],
  },
  {
    id: "solicitud-en-linea-ciudadano",
    modulo: "GENERAL",
    titulo: "Cómo radica un ciudadano en línea",
    preguntas: [
      "cómo radica el ciudadano una solicitud",
      "el usuario externo cómo pide un permiso",
      "solicitud ambiental en línea",
      "cómo consulta el ciudadano su trámite",
      "mis solicitudes del ciudadano",
      "dónde se registra el usuario externo",
    ],
    claves: ["ciudadano", "externo", "linea", "solicitud ambiental", "radicar", "usuario externo", "sa", "sl"],
    respuesta:
      "Los ciudadanos radican por la página pública «Solicitud ambiental». Primero crean una cuenta liviana y la verifican con un código que les llega al correo; luego eligen el trámite, llenan el formulario y cargan los documentos. En «Mis solicitudes» siguen el estado y atienden las correcciones que se les pidan.",
    pasos: [
      "Compártale al ciudadano el enlace de «Solicitud ambiental».",
      "Él ingresa o se registra con su correo y elige el trámite.",
      "Al radicar recibe su número; con ese número y su documento puede consultar el avance.",
    ],
    enlaces: [{ texto: "Página pública de Solicitud ambiental", href: "/solicitud-ambiental" }],
    relacionadas: ["tramite-devolver-correccion"],
  },

  {
    id: "tamano-archivos",
    modulo: "GENERAL",
    titulo: "Tamaño máximo de los archivos",
    preguntas: [
      "cuánto pesa máximo un archivo",
      "el archivo es muy grande",
      "no me deja subir el PDF",
      "límite de tamaño de los documentos",
      "qué formatos de archivo se pueden subir",
    ],
    claves: ["tamano", "peso", "maximo", "limite", "mb", "grande", "formato", "extensiones", "comprimir"],
    respuesta:
      "Cada archivo puede pesar hasta 2 MB. El concepto técnico y los planos admiten hasta 10 MB. Se aceptan PDF, imágenes (JPG, PNG) y documentos de Office (Word y Excel).",
    pasos: [
      "Si el PDF pesa más, escanéelo en blanco y negro o a menor resolución (200 ppp suele bastar).",
      "También puede comprimirlo con la opción «Reducir tamaño» o «Optimizar» de su programa de PDF.",
      "Las fotos de las visitas se comprimen solas al cargarlas.",
    ],
  },
  {
    id: "exportar-excel",
    modulo: "GENERAL",
    titulo: "Descargar listados en Excel o CSV",
    preguntas: [
      "cómo saco un reporte en Excel",
      "exportar la lista de expedientes",
      "descargar el listado",
      "informe en Excel",
    ],
    claves: ["excel", "csv", "exportar", "reporte", "informe", "listado", "descargar"],
    respuesta:
      "La mayoría de listados del SIC tienen un botón para descargar lo que tiene en pantalla: «Exportar» (Excel) o «Descargar CSV». Lo que se descarga respeta los filtros que haya aplicado.",
    pasos: [
      "Abra el listado (por ejemplo Expedientes, Expedientes contractuales o Solicitudes de SINCA).",
      "Aplique los filtros que necesite.",
      "Pulse «Exportar» o «Descargar CSV». El CSV se abre en Excel.",
    ],
  },

  // ───────────────────────────── Memorandos ─────────────────────────────
  {
    id: "memorando-crear",
    modulo: "MEMORANDOS",
    titulo: "Crear y enviar un memorando",
    preguntas: [
      "cómo hago un memorando",
      "cómo envío un memo",
      "redactar un memorando a otra oficina",
      "nuevo memorando",
      "mandar un memorando a una persona",
    ],
    claves: ["memorando", "crear", "enviar", "nuevo memorando", "para", "de", "asunto"],
    respuesta:
      "Los memorandos los firman y envían la Dirección General, la Secretaría General, los Subdirectores, los Jefes de Oficina, los Coordinadores de Grupo y quien tenga el rol de envío. Si usted no firma memorandos, puede proyectar un borrador para que lo revise y lo firme su jefe.",
    pasos: [
      "Entre a Memorandos → «Nuevo memorando».",
      "En «Enviar a» elija una persona (PARA) y su dependencia, o un envío masivo.",
      "Escriba el asunto y el cuerpo. La barra del cuerpo tiene negrilla, subrayado, imagen y tabla, y la vista previa muestra el memorando tal como sale en el PDF.",
      "Si alguien proyectó o revisó el texto, indíquelo (puede poner varias personas en cada uno): ellos firman primero y el memorando se entrega solo con la última firma.",
      "Pulse «Enviar». El número (SIGLA – 000 /año) se asigna automáticamente por oficina.",
    ],
    enlaces: [{ texto: "Nuevo memorando", href: "/memorandos/nuevo" }],
    relacionadas: ["memorando-borrador", "memorando-proyecto-reviso", "memorando-masivo"],
  },
  {
    id: "memorando-expedientes",
    modulo: "MEMORANDOS",
    titulo: "Expedientes de memorandos (archivo del módulo)",
    preguntas: [
      "dónde se archivan los memorandos",
      "expedientes de memorandos",
      "descargar los memorandos de mi oficina",
      "los memorandos van al SGDEA",
      "archivo de memorandos por TRD",
    ],
    claves: ["expediente", "expedientes", "archivo", "archivar", "descargar", "zip", "trd", "subserie", "sgdea"],
    respuesta:
      "Los memorandos no se archivan en el SGDEA: tienen su propio archivo en Memorandos › Expedientes. Cada expediente reúne los memorandos entregados de una oficina, una subserie de la TRD y un año. Usted ve los memorandos en los que participa y, si dirige una oficina, los de ella; gestión documental y el administrador ven todos.",
    pasos: [
      "Entre a Memorandos › Expedientes.",
      "Filtre por año, oficina o subserie, o busque por asunto, número o radicado.",
      "Pulse «Consultar» para ver la lista de memorandos del expediente, con sus fechas extremas, retención y disposición final de la TRD.",
      "Pulse «Descargar» para bajar un ZIP con cada memorando en PDF, sus anexos y un índice con firmantes y huellas SHA-256.",
    ],
    enlaces: [{ texto: "Abrir Expedientes", href: "/memorandos/expedientes" }],
    relacionadas: ["memorando-crear"],
  },
  {
    id: "memorando-borrador",
    modulo: "MEMORANDOS",
    titulo: "Proyectar un borrador de memorando",
    preguntas: [
      "cómo hago un borrador de memorando",
      "yo no firmo memorandos cómo hago uno",
      "proyectar un memorando para mi jefe",
      "guardar el memorando sin enviarlo",
      "enviar a revisión un memorando",
    ],
    claves: ["borrador", "proyectar", "proyecto", "revision", "guardar", "jefe", "nuevo borrador"],
    respuesta:
      "Si usted no firma memorandos, el botón dice «Nuevo borrador». Usted escribe el memorando, lo guarda y lo envía a revisión; le llega a quien firma memorandos en su oficina, que lo corrige, se lo devuelve con una nota o lo firma y lo envía. Usted queda como «Proyectó» y sale en el PDF. La oficina es la dependencia de su ficha de usuario; los contratistas también proyectan borradores.",
    pasos: [
      "Entre a Memorandos → «Nuevo borrador».",
      "Llene destinatario, asunto y cuerpo. Puede pulsar «Guardar borrador» las veces que quiera.",
      "Cuando esté listo, envíelo a revisión.",
      "Siga el estado en «Borradores»: por revisar, devuelto para corregir o ya enviado.",
    ],
    enlaces: [
      { texto: "Nuevo borrador", href: "/memorandos/nuevo" },
      { texto: "Mis borradores", href: "/memorandos/borradores" },
    ],
    relacionadas: ["memorando-revisar-borrador", "memorando-crear"],
  },
  {
    id: "memorando-revisar-borrador",
    modulo: "MEMORANDOS",
    titulo: "Revisar un borrador que me enviaron",
    preguntas: [
      "me llegó un borrador de memorando",
      "cómo devuelvo un borrador con correcciones",
      "revisar el memorando que proyectó mi equipo",
      "firmar el borrador de un funcionario",
      "borrador devuelto",
    ],
    claves: ["borrador", "revisar", "devolver", "nota", "correccion", "devuelto"],
    respuesta:
      "Los borradores que proyecta su equipo le llegan a «Borradores» con un número rojo. Puede corregirlos usted mismo, devolverlos con una nota o firmarlos y enviarlos.",
    pasos: [
      "Abra Memorandos → «Borradores» y elija el que está por revisar.",
      "Corrija el texto si hace falta, o pulse devolver y escriba la nota para quien lo proyectó.",
      "Si está bien, fírmelo y envíelo: queda numerado y quien lo proyectó aparece como «Proyectó».",
    ],
    enlaces: [{ texto: "Abrir Borradores", href: "/memorandos/borradores" }],
    relacionadas: ["memorando-borrador"],
  },
  {
    id: "memorando-proyecto-reviso",
    modulo: "MEMORANDOS",
    titulo: "Firmar un memorando como Proyectó o Revisó",
    preguntas: [
      "me pidieron firmar un memorando",
      "memorando por firmar",
      "por qué el memorando no le llegó al destinatario",
      "el memorando está retenido",
      "el memorando no le llegó",
      "firmar como proyectó",
      "firmar como revisó",
    ],
    claves: ["proyecto", "reviso", "por firmar", "firma", "retenido", "entrega"],
    respuesta:
      "Cuando un memorando lleva «Proyectó» o «Revisó», esas personas firman primero. Mientras falte alguna firma el memorando queda retenido y el destinatario no lo ve; se entrega solo cuando firma el último.",
    pasos: [
      "Abra Memorandos → bandeja «Por firmar».",
      "Abra el memorando, revíselo y pulse firmar (o rechace indicando el motivo).",
      "Cuando firma el último, el memorando se entrega automáticamente y empieza a correr el plazo de respuesta.",
    ],
    enlaces: [{ texto: "Memorandos por firmar", href: "/memorandos?vista=por-firmar" }],
    relacionadas: ["firmas-en-espera"],
  },
  {
    id: "memorando-responder",
    modulo: "MEMORANDOS",
    titulo: "Responder un memorando",
    preguntas: [
      "cómo respondo un memorando",
      "contestar un memo",
      "memorando por responder",
      "plazo de respuesta del memorando",
      "se me venció un memorando",
    ],
    claves: ["responder", "respuesta", "plazo", "vencido", "por responder"],
    respuesta:
      "Los memorandos dirigidos a su dependencia quedan en «Por responder», con la fecha límite si se fijó plazo. Los vencidos salen en rojo.",
    pasos: [
      "Abra Memorandos → «Por responder».",
      "Abra el memorando y use el recuadro de respuesta al final.",
      "Escriba la respuesta (o use una plantilla), adjunte soportes si hace falta y envíela.",
    ],
    enlaces: [{ texto: "Memorandos por responder", href: "/memorandos?vista=por-responder" }],
  },
  {
    id: "memorando-masivo",
    modulo: "MEMORANDOS",
    requiere: "MEMORANDOS_ENVIAR",
    titulo: "Enviar un memorando a todos",
    preguntas: [
      "enviar un memorando a todos los funcionarios",
      "memorando masivo",
      "mandar un memo a todos los contratistas",
      "comunicado para toda la entidad",
      "memorando para el personal de planta",
    ],
    claves: ["masivo", "todos", "planta", "contratistas", "circular", "comunicado"],
    respuesta:
      "En «Enviar a» puede elegir un envío masivo: Planta, Contratistas o Todos. A cada persona le llega a su bandeja y a la campana (sin correo), como memorando informativo y sin plazo de respuesta.",
    pasos: [
      "Memorandos → «Nuevo memorando».",
      "En «Enviar a» elija Planta, Contratistas o Todos.",
      "Escriba el asunto y el cuerpo y pulse «Enviar».",
    ],
    enlaces: [{ texto: "Nuevo memorando", href: "/memorandos/nuevo" }],
  },
  {
    id: "memorando-bandejas",
    modulo: "MEMORANDOS",
    titulo: "Bandejas de memorandos y descarga en PDF",
    preguntas: [
      "dónde veo los memorandos que envié",
      "memorandos sin leer",
      "descargar un memorando en PDF",
      "imprimir un memorando",
      "anular un memorando",
      "memorandos recibidos",
    ],
    claves: ["bandeja", "enviados", "recibidos", "sin leer", "esperando respuesta", "pdf", "descargar", "anular", "mis firmas"],
    respuesta:
      "La bandeja de Memorandos tiene vistas para cada caso: Por firmar, Mis firmas, Por responder, Sin leer, Recibidos, Esperando respuesta y Enviados. Dentro de cada memorando puede descargar el PDF firmado.",
    pasos: [
      "Abra Memorandos → «Bandeja» y elija la vista de arriba.",
      "Abra el memorando y use el botón de descarga del PDF.",
      "Si un memorando con firma rechazada no se entregó, quien firmó puede anularlo desde el mismo memorando.",
    ],
    enlaces: [{ texto: "Bandeja de memorandos", href: "/memorandos" }],
  },
  {
    id: "memorando-editor-vista",
    modulo: "MEMORANDOS",
    titulo: "Dar formato al memorando y ver cómo queda",
    preguntas: [
      "cómo pongo negrilla en el memorando",
      "insertar una tabla en el memorando",
      "agregar una imagen al memorando",
      "ver cómo queda el memorando antes de enviarlo",
      "vista previa por páginas",
      "imprimir el memorando en hoja carta",
    ],
    claves: ["negrilla", "subrayado", "tabla", "imagen", "formato", "vista previa", "por pagina", "continuo", "imprimir", "carta"],
    respuesta:
      "El cuerpo del memorando tiene una barra con negrilla (Ctrl+B), subrayado (Ctrl+U), imagen PNG o JPG de hasta 1 MB y tabla (la primera fila es el encabezado). La vista previa arma el mismo PDF que se envía: elija «Por página» para verlo en hojas carta o «Continuo» para leerlo seguido.",
    pasos: [
      "En «Nuevo memorando» o en su borrador, seleccione el texto y use la barra del cuerpo.",
      "Revise la vista previa con «Por página» o «Continuo».",
      "Para imprimir un memorando ya enviado, ábralo y pulse «Imprimir».",
    ],
    enlaces: [{ texto: "Nuevo memorando", href: "/memorandos/nuevo" }],
    relacionadas: ["memorando-crear", "memorando-bandejas"],
  },
  {
    id: "memorando-solo-borradores",
    modulo: "MEMORANDOS",
    titulo: "Quién puede enviar memorandos",
    preguntas: [
      "por qué no puedo enviar memorandos",
      "no puedo enviar un memorando",
      "no tengo permiso para enviar memorandos",
      "solo me deja proyectar",
      "no me aparece nuevo memorando",
      "quién puede enviar memorandos",
      "no me aparece la opción de proyectar",
    ],
    claves: ["no puedo enviar", "permiso", "rol", "firmante", "facultad", "ficha"],
    respuesta:
      "Envían memorandos la Dirección General, la Secretaría General, los Subdirectores, los Jefes de Oficina, los Coordinadores de Grupo y quien tenga el rol de envío. Los demás, y quien tenga el rol «Memorandos — solo borradores», ven «Nuevo borrador» y lo envían a revisión. Si no le aparece ninguna de las dos opciones, falta la dependencia en su ficha de usuario: pídala al administrador del sistema.",
    enlaces: [{ texto: "Bandeja de memorandos", href: "/memorandos" }],
    relacionadas: ["memorando-borrador"],
  },

  // ───────────────────────────── Trámites ambientales 2.0 ─────────────────────────────
  {
    id: "tramite-radicar",
    modulo: "TRAMITES",
    titulo: "Radicar un trámite (crear un expediente)",
    preguntas: [
      "cómo radico un trámite",
      "cómo creo un expediente ambiental",
      "abrir un expediente de concesión de aguas",
      "registrar una solicitud de permiso",
      "nuevo trámite ambiental",
      "radicar licencia ambiental",
      "no me deja radicar faltan documentos",
      "faltan documentos obligatorios para radicar",
    ],
    claves: ["radicar", "expediente", "crear", "tramite", "catalogo", "solicitante", "predio", "permiso", "licencia", "concesion"],
    respuesta:
      "Los trámites se radican desde el Catálogo de trámites. Cada trámite sigue su procedimiento (M-DA-PRxx) con sus pasos, requisitos y tiempos. Para ver el botón necesita el trámite habilitado con alcance «Editar» en su ficha; radicar no exige cargo.",
    pasos: [
      "Abra Trámites ambientales 2.0 → «Catálogo de trámites» y elija el trámite.",
      "Pulse «+ Iniciar nuevo expediente» y, si el trámite tiene varios flujos (por ejemplo, aguas superficiales o subterráneas), elija el que corresponde.",
      "Busque al solicitante por cédula o NIT (si no existe, regístrelo ahí mismo), y llene el predio y su ubicación.",
      "Adjunte los documentos. Solo los marcados como obligatorios impiden radicar; los demás se adjuntan si el solicitante los entregó.",
      "Pulse «Radicar expediente». El expediente recibe su número (por ejemplo, CA-0001-2026) y queda en el primer paso.",
    ],
    nota: "Si el trámite viene de VITAL o de una comunicación del SGDEA, no se exige ningún documento al radicar: los anexos se copian al expediente.",
    enlaces: [{ texto: "Catálogo de trámites", href: "/tramites" }],
    relacionadas: ["tramite-buscar-expediente", "vital-convertir", "tramite-asignar"],
  },
  {
    id: "tramite-buscar-expediente",
    modulo: "TRAMITES",
    titulo: "Buscar un expediente de trámites",
    preguntas: [
      "dónde busco un expediente",
      "ver mis expedientes asignados",
      "filtrar expedientes por municipio",
      "lista de expedientes",
    ],
    claves: ["expediente", "buscar", "filtro", "asignados", "municipio", "listado", "vigencia"],
    respuesta:
      "En Expedientes puede filtrar por vigencia, estado, trámite, municipio y texto (número, solicitante, NIT o cédula). «Asignados a mí» le muestra solo los suyos.",
    pasos: [
      "Abra Trámites ambientales 2.0 → «Expedientes».",
      "Use los filtros o escriba el número o el nombre del solicitante.",
      "Para ver solo los suyos, elija «Asignados a mí».",
    ],
    enlaces: [
      { texto: "Expedientes", href: "/expedientes" },
      { texto: "Asignados a mí", href: "/expedientes?asignados=mi" },
    ],
    relacionadas: ["buscador-global"],
  },
  {
    id: "tramite-asignar",
    modulo: "TRAMITES",
    requiere: "TRAMITES_PLANEAR",
    titulo: "Asignar o reasignar un expediente",
    preguntas: [
      "cómo asigno un expediente",
      "cómo asigno un expediente a un profesional",
      "reasignar un trámite",
      "cambiar el responsable del expediente",
      "personal asignado",
      "repartir expedientes",
    ],
    claves: ["asignar", "reasignar", "personal asignado", "responsable", "profesional"],
    respuesta:
      "Asignan expedientes el administrador, el Subdirector(a) SEYCA, el Coordinador(a) de Evaluación para la Sostenibilidad y quien tenga el permiso del Planeador en su perfil. Se pueden asignar varias personas, también del mismo cargo. Cada una recibe el aviso y puede consultar el expediente completo.",
    pasos: [
      "Abra el expediente y busque el recuadro «Personal asignado» (o use el enlace en la columna «Asignado a» del listado).",
      "Pulse «Asignar» o «Reasignar».",
      "Busque a la persona: primero salen las del cargo que corresponde al paso actual.",
      "Guarde. El cambio queda en la Historia del expediente.",
    ],
    nota: "No se asigna en trámites finalizados ni en expedientes cerrados.",
    enlaces: [{ texto: "Expedientes", href: "/expedientes" }],
  },
  {
    id: "tramite-avanzar-paso",
    modulo: "TRAMITES",
    titulo: "Avanzar o devolver un paso del trámite",
    preguntas: [
      "cómo paso el expediente a la siguiente etapa",
      "avanzar el trámite",
      "no me deja avanzar el paso",
      "devolver el expediente a un paso anterior",
      "cambiar el estado del trámite",
      "aprobar o negar un trámite",
    ],
    claves: ["avanzar", "paso", "etapa", "siguiente", "devolver", "estado", "aprobar", "negar", "decision"],
    respuesta:
      "Avanza un paso quien tiene el trámite en «Editar» y uno de los cargos que el procedimiento señala como responsables de ese paso (si el paso no nombra un cargo, cualquiera con «Editar»). El administrador puede avanzar cualquier paso. Aprobado, Negado o Archivado solo se registran en el paso de decisión.",
    pasos: [
      "Abra el expediente y vaya a la pestaña «Paso actual».",
      "Cargue los documentos del paso. El sistema no los exige para avanzar: quien completa el paso responde por que estén.",
      "Pulse «Marcar paso … como completado» o, en el paso de decisión, la opción que corresponda. En el último paso el botón dice «Completar el paso … y finalizar el trámite».",
      "Si en lugar del botón aparece «Este paso solo puede avanzarlo…», ese mensaje indica los cargos que pueden hacerlo; pídale a una de esas personas que lo complete, o al administrador que le agregue el cargo en su ficha.",
      "En los pasos de realizar visita, el botón queda bloqueado hasta que se registre la hoja de visita.",
    ],
    nota: "Devolver el expediente a un paso anterior y cambiar el estado a mano (información adicional requerida, suspendido, desistido) solo lo hace el administrador, desde el expediente, indicando el motivo.",
    enlaces: [{ texto: "Expedientes", href: "/expedientes" }],
    relacionadas: ["tramite-requisitos-persona", "tramite-falta-visita", "tramite-finalizar"],
  },
  {
    id: "tramite-documentos",
    modulo: "TRAMITES",
    titulo: "Cargar documentos y notas en un expediente",
    preguntas: [
      "cómo subo un documento al expediente",
      "adjuntar un archivo al trámite",
      "agregar una nota interna",
      "validar un documento",
      "eliminar un documento del expediente",
      "tamaño máximo de archivo",
    ],
    claves: ["cargar", "documento", "subir", "adjuntar", "nota interna", "validar", "eliminar", "tamano", "mb"],
    respuesta:
      "Los documentos se cargan en el paso que corresponda, dentro de «Otros documentos de este paso» o en el requisito específico. Los que requieren firma pasan al circuito de firma; los demás se validan (aprobado o rechazado con observación).",
    pasos: [
      "Abra el expediente, vaya al paso y pulse cargar en el documento que corresponda.",
      "Elija el archivo (máximo 2 MB por archivo; el concepto técnico y los planos admiten hasta 10 MB).",
      "Para dejar una observación sin documento, use «Agregar nota»: queda en la Historia como «Nota interna».",
    ],
    nota: "Mientras el paso esté abierto, el documento lo elimina quien lo subió o el administrador. Si el paso ya se cerró, solo el administrador, con el oficio de solicitud del Subdirector. Un documento firmado no se elimina. Todo queda registrado.",
    enlaces: [{ texto: "Expedientes", href: "/expedientes" }],
  },
  {
    id: "tramite-devolver-correccion",
    modulo: "TRAMITES",
    titulo: "Pedir correcciones al ciudadano",
    preguntas: [
      "devolver la solicitud al ciudadano para que corrija",
      "pedir documentos faltantes al usuario",
      "requerimiento de corrección",
      "la solicitud en línea llegó incompleta",
    ],
    claves: ["devolver", "correccion", "ciudadano", "faltante", "requerimiento", "incompleta"],
    respuesta:
      "Si una solicitud radicada en línea llegó incompleta, desde el expediente puede devolverla para corrección: el ciudadano recibe la lista de lo que debe corregir y lo atiende desde «Mis solicitudes».",
    pasos: [
      "Abra el expediente y pulse «Devolver para corrección».",
      "Marque o escriba cada punto que el ciudadano debe corregir o aportar.",
      "Envíe. Cuando el ciudadano responda, el expediente le avisa.",
    ],
    enlaces: [{ texto: "Expedientes", href: "/expedientes" }],
  },
  {
    id: "visita-programar",
    modulo: "TRAMITES",
    requiere: "TRAMITES_PLANEAR",
    titulo: "Programar una visita técnica",
    preguntas: [
      "cómo programo una visita",
      "agendar visita de campo",
      "planeador de visitas",
      "reprogramar una visita",
      "cancelar una visita",
      "calendario de visitas",
    ],
    claves: ["visita", "programar", "planeador", "calendario", "agenda", "reprogramar", "cancelar"],
    respuesta:
      "Programan visitas el administrador, el Subdirector(a) SEYCA, el Coordinador(a) de Evaluación para la Sostenibilidad y quien tenga el permiso del Planeador. Solo se programa cuando el expediente está en un paso que contempla visita (en Concesión de aguas, el paso 4 o el 6; en Ocupación de cauces, el 4 o el 5). El profesional debe estar antes en el personal asignado y la fecha no puede ser pasada. El SIC avisa si el profesional ya tiene otra visita a esa hora.",
    pasos: [
      "Abra el expediente → pestaña «Planeador», o Trámites ambientales 2.0 → Planeador.",
      "Si el profesional no aparece, asígnelo primero al expediente con «Asignar».",
      "Elija el profesional, la fecha y la hora, y guarde. El profesional recibe el aviso.",
      "Para reprogramar o cancelar, abra la visita desde el calendario.",
    ],
    nota: "Cuando un expediente llega a un paso de visita sin visita programada, quienes la programan reciben el aviso «Visita por programar» en la campana, en el Buzón de visitas y por correo.",
    enlaces: [
      { texto: "Planeador", href: "/planeador" },
      { texto: "Buzón de visitas", href: "/planeador/buzon" },
    ],
    relacionadas: ["visita-hoja"],
  },
  {
    id: "visita-hoja",
    modulo: "TRAMITES",
    titulo: "Diligenciar la hoja de visita",
    preguntas: [
      "cómo lleno la hoja de visita",
      "registrar la visita en campo",
      "tomar las coordenadas con el celular",
      "subir fotos de la visita",
      "llenar la visita sin internet",
      "agregar a alguien al equipo de la visita",
    ],
    claves: ["hoja", "visita", "gps", "coordenadas", "fotos", "sin conexion", "celular", "editar equipo", "equipo", "internet"],
    respuesta:
      "La hoja de visita se habilita el día programado. Ahí captura el punto con el GPS del celular, el horario real y el formato técnico del trámite; la vereda, la subzona y las determinantes se llenan solas con las coordenadas. La hoja queda anotada en el paso de realizar visita del procedimiento, y ese paso no se puede completar sin ella.",
    pasos: [
      "Abra la visita desde el Planeador o desde el expediente.",
      "En «Editar equipo» defina quién elabora, revisa, da visto bueno y aprueba.",
      "Capture el punto GPS (o digítelo), el horario y llene el formato.",
      "Agregue las fotos con su pie de foto (se comprimen solas).",
      "Guarde. Si no tiene señal, el borrador y las fotos quedan en el celular y se envían al recuperar conexión: no cierre sesión ni borre datos del navegador mientras tanto.",
    ],
    enlaces: [{ texto: "Planeador", href: "/planeador" }],
    relacionadas: ["concepto-tecnico", "visita-programar", "tramite-falta-visita"],
  },
  {
    id: "concepto-tecnico",
    modulo: "TRAMITES",
    titulo: "Concepto técnico y sus firmas",
    preguntas: [
      "cómo firmo el concepto técnico",
      "quién firma el concepto",
      "el concepto está pendiente de firma",
      "conceptos en revisión",
      "descartar borrador del concepto",
    ],
    claves: ["concepto", "tecnico", "firma", "equipo", "revision", "visto bueno", "aprueba"],
    respuesta:
      "Quien elabora asigna el número EV y envía el concepto a revisión. El Coordinador(a) de Evaluación, el Subdirector(a) SEYCA o el administrador lo devuelve con observaciones o lo aprueba y lo envía a firma. Lo firman las personas del equipo de la visita según su rol (elabora, revisa, visto bueno, aprueba), máximo cuatro firmas sin contar los vistos buenos. En la página del concepto, «Estado de las firmas» le muestra quién falta y a quién le toca.",
    pasos: [
      "Abra Planeador → «Conceptos en revisión» o el concepto desde el expediente.",
      "Revise el documento y firme cuando sea su turno.",
      "Si alguien se demora, pulse «Recordar a quien tiene el turno».",
    ],
    nota: "Un trámite no se puede cerrar con un concepto técnico a medias: use «Descartar borrador» si ya no aplica.",
    enlaces: [{ texto: "Conceptos en revisión", href: "/planeador/conceptos" }],
    relacionadas: ["firmar-documento-tramites"],
  },
  {
    id: "firmar-documento-tramites",
    modulo: "TRAMITES",
    titulo: "Firmar documentos de Trámites",
    preguntas: [
      "cómo firmo un documento",
      "dónde está el buzón de firmas",
      "me pidieron una firma",
      "rechazar una firma",
      "mis firmas",
      "documentos pendientes por firmar",
      "quién firma primero",
      "orden de las firmas",
    ],
    claves: ["firma", "buzon", "firmar", "rechazar", "mis firmas", "turno", "sello"],
    respuesta:
      "Las solicitudes de firma de Trámites llegan al Buzón de firmas. El orden lo fija el cargo de cada firmante y el buzón le indica a quién se espera. Al firmar confirma su identidad y el documento queda con un sello con su nombre, cargo, fecha, huella y QR.",
    pasos: [
      "Abra Trámites ambientales 2.0 → Firmas → «Buzón de firmas».",
      "Abra el documento y revíselo.",
      "Pulse firmar y confirme su identidad. Si no está de acuerdo, rechace indicando el motivo (le llega a quien lo cargó).",
    ],
    enlaces: [
      { texto: "Buzón de firmas", href: "/firmas/buzon" },
      { texto: "Mis firmas", href: "/firmas/mis-firmas" },
    ],
    relacionadas: ["firmas-en-espera", "validar-firma", "gecon-firmar", "sgdea-firmas"],
  },
  {
    id: "tramite-finalizar",
    modulo: "TRAMITES",
    titulo: "Finalizar un trámite y expediente electrónico",
    preguntas: [
      "cómo finalizo un trámite",
      "cerrar un expediente",
      "cómo cierro el expediente del trámite",
      "cerrar y archivar el expediente digital",
      "archivar el expediente",
      "expediente electrónico",
      "disposición final",
    ],
    claves: ["finalizar", "cerrar", "archivar", "expediente electronico", "disposicion", "trd", "final"],
    respuesta:
      "Un trámite se finaliza desde su último paso (queda «Finalizado» con estado final y fecha de cierre). Después se cierra como expediente digital de solo lectura, clasificado según la TRD, y pasa al menú «Expediente electrónico».",
    pasos: [
      "En el último paso pulse «Completar el paso … y finalizar el trámite». Si en la decisión se archivó, se finaliza en el paso de notificar.",
      "En la pestaña «Administración» del expediente, quien tiene el trámite en «Editar» pulsa «Cerrar y archivar el expediente digital». Exige trámite finalizado, clasificación TRD y firmas completas; un concepto técnico que no se usará se quita con «Descartar borrador».",
      "Consulte los expedientes cerrados en «Expediente electrónico» y los que cumplieron su retención en «Disposición final (TRD)».",
    ],
    enlaces: [
      { texto: "Expediente electrónico", href: "/expediente-electronico" },
      { texto: "Disposición final (TRD)", href: "/expedientes/disposicion" },
    ],
  },
  {
    id: "solicitantes",
    modulo: "TRAMITES",
    titulo: "Registrar o consultar un solicitante",
    preguntas: [
      "cómo registro un solicitante",
      "crear un usuario externo para un trámite",
      "corregir los datos del solicitante",
      "representante legal de una empresa",
    ],
    claves: ["solicitante", "persona natural", "juridica", "nit", "representante legal", "cedula"],
    respuesta:
      "El solicitante se registra al radicar o desde «Solicitantes». El buscador reconoce la cédula o el NIT aunque se escriba con puntos o guiones, y le avisa si el dígito de verificación no corresponde.",
    pasos: [
      "Abra Trámites ambientales 2.0 → «Solicitantes».",
      "Busque por documento; si no existe, pulse crear.",
      "Para persona jurídica registre el NIT, la razón social y el representante legal.",
    ],
    enlaces: [{ texto: "Solicitantes", href: "/solicitantes" }],
  },
  {
    id: "formatos-visita",
    modulo: "TRAMITES",
    requiere: "TRAMITES_FORMATOS_VISITA",
    titulo: "Diseñar formatos de visita",
    preguntas: [
      "cómo creo un formato de visita",
      "modificar el formato técnico",
      "actividades por paso",
      "agregar campos al formato de visita",
      "dónde están los formatos de visita",
    ],
    claves: ["formato", "visita", "disenar", "campos", "actividades por paso", "version", "publicar"],
    respuesta:
      "En Planeador → «Formatos de visita» se diseñan los formatos: secciones, campos, tablas con cálculos y textos tipo. Cada cambio se guarda como borrador y se publica como versión nueva; las visitas ya registradas conservan su versión.",
    pasos: [
      "Abra Planeador → «Formatos de visita».",
      "Elija el formato o cree uno, edítelo y publíquelo.",
      "En «Actividades por paso» indique qué formato se usa en cada paso de visita.",
    ],
    enlaces: [
      { texto: "Formatos de visita", href: "/planeador/formatos" },
      { texto: "Actividades por paso", href: "/planeador/actividades" },
    ],
  },
  {
    id: "visor-tramites",
    modulo: "TRAMITES",
    titulo: "Visor de trámites (mapa)",
    preguntas: [
      "dónde veo el mapa",
      "dónde veo el mapa de los trámites",
      "cómo uso el visor",
      "activar capas en el mapa",
      "medir distancias en el mapa",
      "expedientes cerca de un punto",
      "descargar el mapa",
      "páramos y áreas protegidas",
    ],
    claves: ["visor", "mapa", "capa", "medir", "distancia", "paramo", "areas protegidas", "veredas", "subzonas", "amenaza", "inundacion", "movimientos en masa", "avenida torrencial", "microcuencas", "pomca", "porh", "reporte", "informe", "pdf"],
    respuesta:
      "El Visor de trámites muestra los expedientes en el mapa con las capas de la jurisdicción: municipios, veredas, subzonas hidrográficas, hidrografía, áreas protegidas, páramos, bosque seco, AICA, amenazas (movimientos en masa, inundación y avenidas torrenciales), microcuencas, zonificación de los POMCA y ríos con PORH. Las capas de amenaza no cubren toda la jurisdicción. Puede filtrar por trámite y estado, medir distancias, buscar expedientes cercanos a un punto y descargar la imagen y el reporte con el botón «Reporte (PDF)», que abre una página lista para imprimir o guardar como PDF.",
    pasos: [
      "Abra Trámites ambientales 2.0 → «Visor de trámites».",
      "En el panel de capas active las que necesite (las de SINCA y VITAL salen si tiene esos módulos).",
      "Use los filtros de trámite y estado, y la herramienta de medir o de zona para el reporte.",
    ],
    enlaces: [{ texto: "Visor de trámites", href: "/visor-tramites" }],
    relacionadas: ["visor-capas-sinca"],
  },
  {
    id: "tramites-en-estudio",
    modulo: "TRAMITES",
    titulo: "Solicitudes en estudio por migrar",
    preguntas: [
      "dónde veo los trámites que están en estudio",
      "en estudio por migrar",
      "solicitudes de SINCA que siguen vivas",
      "cuántos trámites hay en gestión",
      "trámites sin movimiento",
      "qué trámites faltan por migrar",
      "buscar una solicitud en estudio",
    ],
    claves: ["en estudio", "migrar", "migracion", "gestion", "sin movimiento", "rezago", "actividad", "sinca", "vivos"],
    respuesta:
      "«En estudio por migrar» reúne las solicitudes que siguen en estado Estudio en SINCA, solo para consulta. Por defecto muestra las «En gestión» (con movimiento en los últimos 2 años); «Sin movimiento» son las de 2 años o más. La tabla de actividad por tipo de trámite es clicable, y se filtra también por municipio, etapa y año. Se actualiza sola cada día.",
    pasos: [
      "Abra Trámites ambientales 2.0 → «En estudio por migrar».",
      "Escriba arriba el número de solicitud, expediente, radicado de origen, proyecto, representante o cédula/NIT.",
      "Use las tarjetas de actividad (último año, 1 a 2 años, 2 a 5, 5 a 10, 10 años o más) o la tabla actividad × tipo para filtrar.",
      "Abra una solicitud para ver sus datos y su última etapa.",
    ],
    enlaces: [{ texto: "En estudio por migrar", href: "/tramites-ambientales/en-estudio" }],
  },
  {
    id: "tasa-retributiva",
    modulo: "TASA_RETRIBUTIVA",
    titulo: "Tasa retributiva por usuario y liquidador",
    preguntas: [
      "cómo consulto la tasa retributiva",
      "cuánto paga un usuario de tasa retributiva",
      "cómo se calcula la tasa retributiva",
      "liquidador de tasa retributiva",
      "qué es el factor regional",
      "cuánta carga contaminante vierte un usuario",
    ],
    claves: ["instrumentos", "economicos", "tasa", "retributiva", "liquidador", "vertimiento", "carga", "dbo5", "sst", "factor", "regional"],
    respuesta:
      "La tasa retributiva está en el módulo «Instrumentos económicos». Muestra lo facturado en el año por verter a las corrientes: por usuario, por punto y por municipio. Cada punto explica su cálculo paso a paso. El liquidador hace la misma cuenta con los datos que se escriban y no cambia lo facturado.",
    pasos: [
      "Abra el «Tablero» para ver el total del año, y elija un municipio si quiere ver solo ese.",
      "En «Usuarios y puntos», busque por nombre o NIT y abra el usuario.",
      "Abra un punto para ver la carga, el factor regional y el valor.",
      "Con «Abrir en el liquidador» puede cambiar un dato y ver cómo cambia el valor.",
    ],
    enlaces: [
      { texto: "Tasa retributiva", href: "/tasa-retributiva" },
      { texto: "Liquidador", href: "/tasa-retributiva/liquidador" },
    ],
  },
  {
    id: "tramite-requisitos-persona",
    modulo: "TRAMITES",
    titulo: "Qué necesita una persona para trabajar en un trámite",
    preguntas: [
      "qué necesito para trabajar en trámites",
      "configurar un usuario para trámites",
      "qué cargo necesito para avanzar",
      "por qué no me aparece el botón de completar paso",
      "qué permisos necesita el profesional",
      "no puedo radicar ni subir documentos",
      "tengo solo lectura en el trámite",
    ],
    claves: ["cargo", "perfil", "permisos", "editar", "solo lectura", "ficha", "configurar", "usuario", "rol", "habilitar"],
    respuesta:
      "Para actuar en un trámite, la ficha de usuario debe tener cuatro cosas: el módulo Trámites ambientales 2.0, el perfil «Trámites — gestión», el trámite habilitado con alcance «Editar» y el cargo de Trámites que corresponde a los pasos que va a atender. Con alcance «Ver» solo consulta. Para firmar además necesita «Firma electrónica» habilitada.",
    pasos: [
      "El administrador abre Usuarios → la ficha de la persona.",
      "En «Módulos» habilita Trámites ambientales 2.0 y asigna el perfil «Trámites — gestión».",
      "En la sección de trámites de Trámites ambientales 2.0 marca el trámite (por ejemplo, Concesión de aguas) con alcance «Editar».",
      "En «Cargo(s) para Trámites Ambientales 2.0» agrega el cargo o los cargos de la persona y guarda.",
      "La persona cierra sesión y vuelve a entrar.",
    ],
    nota: "El administrador del sistema puede hacer todo en cualquier paso sin cargo.",
    enlaces: [{ texto: "Usuarios", href: "/usuarios", modulo: "ADMIN" }],
    relacionadas: ["tramite-cargos-varias-personas", "tramite-avanzar-paso", "concesion-aguas-pasos"],
  },
  {
    id: "tramite-cargos-varias-personas",
    modulo: "TRAMITES",
    titulo: "Varias personas con el mismo cargo",
    preguntas: [
      "pueden varias personas tener el mismo cargo",
      "dos profesionales con el mismo cargo",
      "hay varios técnicos de evaluación",
      "a quién le llega el aviso si hay varios con el cargo",
      "una persona puede tener varios cargos",
    ],
    claves: ["varias personas", "mismo cargo", "varios", "dos", "cargos", "profesionales", "tecnicos", "juridicos"],
    respuesta:
      "Sí. En Trámites ambientales 2.0 un cargo lo pueden tener todas las personas que se necesiten, y una persona puede tener varios cargos. Cualquiera de ellas puede completar el paso que corresponde a su cargo. Los avisos y la lista de sugeridos al asignar incluyen a todas las personas con ese cargo que tienen acceso al trámite.",
    nota: "Para repartir el trabajo entre varias personas del mismo cargo, use «Asignar» en el expediente: cada una ve los suyos en «Asignados a mí». Los cargos de planta de una sola persona (Director General, Secretario General, Subdirector, Jefe de Oficina, Coordinador de Grupo) se manejan aparte, en Cargos y encargos.",
    relacionadas: ["tramite-asignar", "tramite-requisitos-persona"],
  },
  {
    id: "tramite-plazos",
    modulo: "TRAMITES",
    titulo: "Plazos de los pasos",
    preguntas: [
      "el plazo de 10 días bloquea el paso",
      "qué pasa si se vence el plazo del paso",
      "tengo que esperar los días del paso",
      "puedo avanzar antes de los diez días",
      "tiempo estimado del paso",
    ],
    claves: ["plazo", "dias", "tiempo estimado", "vence", "esperar", "bloquea", "termino", "habiles"],
    respuesta:
      "Los plazos de cada paso (por ejemplo, «Diez (10) días») son informativos: se muestran como «Tiempo estimado» en el expediente y en el catálogo. El sistema no hace esperar ese tiempo ni bloquea el paso cuando se vence. Si el trabajo se termina antes, el paso se puede completar de una vez.",
    nota: "Las únicas fechas que el sistema controla son: la visita no se programa en una fecha pasada, la hoja de visita no se registra antes del día programado y el plazo que se le da al ciudadano para corregir una solicitud en línea.",
    relacionadas: ["flujos-tramites", "tramite-avanzar-paso"],
  },
  {
    id: "tramite-falta-visita",
    modulo: "TRAMITES",
    titulo: "No deja completar el paso: falta la visita",
    preguntas: [
      "no me deja completar el paso falta la visita",
      "falta registrar la visita técnica",
      "el botón completar paso está gris",
      "registre primero la hoja de visita",
      "la visita se hizo por fuera del sistema",
    ],
    claves: ["falta", "visita", "registrar", "hoja", "bloqueado", "gris", "completar", "aviso amarillo"],
    respuesta:
      "En los pasos de realizar visita técnica, el botón «Completar paso» queda bloqueado mientras no haya una hoja de visita registrada para ese paso, y el expediente muestra el aviso «Falta registrar la visita técnica».",
    pasos: [
      "Si la visita no está programada, pídale al Coordinador(a) de Evaluación o al Subdirector(a) SEYCA que la programe.",
      "El día de la visita, el profesional registra la hoja desde el Planeador o desde el expediente.",
      "Con la hoja registrada, el paso se puede completar.",
    ],
    nota: "Si la visita se hizo por fuera del sistema, el administrador puede completar el paso sin hoja; el sistema le muestra una advertencia.",
    enlaces: [{ texto: "Planeador", href: "/planeador" }],
    relacionadas: ["visita-programar", "visita-hoja"],
  },
  {
    id: "tramite-estado-manual",
    modulo: "TRAMITES",
    titulo: "Información adicional requerida, suspensión o desistimiento",
    preguntas: [
      "cómo marco información adicional requerida",
      "suspender un trámite",
      "el solicitante desistió",
      "cambiar el estado del expediente a mano",
      "pedir información adicional al usuario",
    ],
    claves: ["informacion adicional", "requerida", "suspender", "suspendido", "desistimiento", "desistido", "estado manual"],
    respuesta:
      "Estos estados los cambia solo el administrador, en la pestaña «Administración» del expediente → «Cambiar estado manualmente», con el motivo; el cambio queda en la Historia. El oficio que pide la información al usuario se carga como documento del paso 2.",
    nota: "Si la solicitud llegó en línea, use «Devolver para corrección»: el ciudadano recibe la lista y responde desde «Mis solicitudes».",
    relacionadas: ["tramite-devolver-correccion", "estados-expediente"],
  },
  {
    id: "concesion-aguas-pasos",
    modulo: "TRAMITES",
    titulo: "Concesión de aguas (M-DA-PR21): documentos y cargos",
    preguntas: [
      "qué documentos son obligatorios para radicar concesión de aguas",
      "pasos de la concesión de aguas",
      "quién hace cada paso de la concesión de aguas",
      "qué cargos intervienen en concesión de aguas",
      "requisitos de la concesión de aguas superficial o subterránea",
    ],
    claves: ["concesion", "aguas", "pr21", "superficial", "subterranea", "pozo", "pueaa", "obligatorios", "cargos"],
    respuesta:
      "Para radicar son obligatorios: el Formulario Único Nacional de Concesión de Aguas, la cédula (persona natural) o el certificado de existencia y representación legal o la personería jurídica (persona jurídica), y el PUEAA. Los demás requisitos (libertad y tradición, tenencia, poseedor, censo de usuarios, autorización sanitaria, documentos del pozo, etc.) se adjuntan según el caso.",
    pasos: [
      "Paso 1, recibir y radicar: Ventanilla de Trámites Ambientales, Correspondencia o Profesional o Técnico de Evaluación.",
      "Paso 2, información adicional: Coordinador(a) de Evaluación o Jurídico. Aquí se asigna el personal.",
      "Paso 3, auto de inicio: Jurídico o Secretario(a) General.",
      "Pasos 4 y 5, notificar, aviso y publicación: Notificaciones o Profesional o Técnico de Evaluación. En el paso 4 se programa la visita.",
      "Paso 6, visita y concepto técnico: Profesional o Técnico de Evaluación. Exige la hoja de visita.",
      "Paso 7, visto bueno del concepto: Coordinador(a) de Evaluación o Profesional o Técnico.",
      "Paso 8, resolución (aprueba, niega o archiva): Jurídico, Coordinador(a), Subdirector(a) SEYCA, Asesor(a) o Director(a) General.",
      "Paso 9, notificar: Notificaciones. Paso 10, Registro Único de Usuarios y finalizar: Profesional o Técnico de Evaluación.",
    ],
    enlaces: [{ texto: "Catálogo de trámites", href: "/tramites" }],
    relacionadas: ["tramite-requisitos-persona", "tramite-plazos", "visita-programar"],
  },
  {
    id: "ocupacion-cauces-pasos",
    modulo: "TRAMITES",
    titulo: "Ocupación de cauces (M-DA-PR39): documentos y cargos",
    preguntas: [
      "documentos obligatorios ocupación de cauces",
      "pasos de la ocupación de cauces",
      "quién hace cada paso de ocupación de cauce",
      "qué cargos intervienen en ocupación de cauces",
      "requisitos para permiso de ocupación de cauce",
    ],
    claves: ["ocupacion", "cauce", "cauces", "playas", "lechos", "pr39", "planos", "obligatorios", "cargos", "seguimiento"],
    respuesta:
      "Para radicar son obligatorios: el Formulario Único Nacional de Ocupación de Cauces, la cédula (persona natural), el plano de localización de la fuente hídrica, el documento con la descripción del proyecto y sus memorias, y los planos de las obras. Los demás (cámara de comercio, personería, poder, libertad y tradición, tenencia, poseedor) se adjuntan según el caso.",
    pasos: [
      "Paso 1, recibir y radicar: Ventanilla de Trámites Ambientales, Correspondencia o Profesional o Técnico de Evaluación.",
      "Paso 2, información adicional: Coordinador(a) de Evaluación, Jurídico o Profesional o Técnico. Aquí se asigna el personal.",
      "Paso 3, auto de inicio: Jurídico, Secretario(a) General, Notificaciones o Profesional o Técnico.",
      "Paso 4, notificar y programar la visita: Notificaciones o Profesional o Técnico de Evaluación.",
      "Paso 5, visita, concepto y visto bueno: Profesional o Técnico de Evaluación o Coordinador(a). Exige la hoja de visita.",
      "Paso 6, resolución (aprueba, niega o archiva): Jurídico, Coordinador(a), Subdirector(a) SEYCA, Secretario(a) General, Asesor(a), Director(a) General o Profesional o Técnico.",
      "Paso 7, notificar: Notificaciones, Secretario(a) General o Director(a) General.",
      "Paso 8, seguimiento y finalizar: Coordinador(a) de Seguimiento para la Sostenibilidad o Notificaciones.",
    ],
    enlaces: [{ texto: "Catálogo de trámites", href: "/tramites" }],
    relacionadas: ["tramite-requisitos-persona", "tramite-plazos", "visita-programar"],
  },
  {
    id: "visor-capas-sinca",
    modulo: "SINCA",
    titulo: "Capas de SINCA en el visor",
    preguntas: [
      "ver las solicitudes de SINCA en el mapa",
      "coordenadas de visita de SINCA",
      "puntos fuera de jurisdicción",
      "filtrar por última etapa en el mapa",
      "capa SINCA 1.0",
    ],
    claves: ["sinca", "capa", "visor", "coordenadas", "visita", "fuera", "jurisdiccion", "ultima etapa", "municipio"],
    respuesta:
      "En el Visor hay tres capas de SINCA: «SINCA 1.0» (coordenadas de la solicitud), «SINCA — coordenadas de visita» (la última visita con coordenadas, con su última etapa y fecha) y «SINCA — coordenadas fuera de jurisdicción» (los puntos de visita que caen fuera de los municipios de la CDMB, para revisarlos).",
    pasos: [
      "Abra el Visor de trámites y active la capa de SINCA que necesite.",
      "En la capa de visitas use los combos «Municipio» y «Última etapa» para filtrar; los conteos se cruzan.",
      "Haga clic en un punto para ver la solicitud, su última etapa y la fecha.",
    ],
    enlaces: [{ texto: "Visor de trámites", href: "/visor-tramites", modulo: "TRAMITES" }],
    relacionadas: ["sinca-buscar", "visor-tramites"],
  },

  // ───────────────────────────── VITAL ─────────────────────────────
  {
    id: "vital-solicitudes",
    modulo: "VITAL",
    titulo: "Consultar solicitudes de VITAL",
    preguntas: [
      "dónde veo las solicitudes de VITAL",
      "solicitudes nuevas de ventanilla",
      "anexos de VITAL",
      "por qué dice ingreso al SIC",
      "fecha de radicación de VITAL",
      "sincronizar VITAL",
      "qué es VITAL",
    ],
    claves: ["vital", "ventanilla", "anexos", "solicitud", "recientes", "sincronizar", "minambiente"],
    respuesta:
      "VITAL reúne las solicitudes que llegan por la ventanilla del Ministerio. En el módulo ve el listado, las recientes y el dashboard; desde la ficha de cada solicitud abre sus datos y sus anexos.",
    pasos: [
      "Abra el módulo VITAL en el menú lateral.",
      "Busque la solicitud o revise «Recientes».",
      "Abra la ficha para ver los datos y los anexos.",
    ],
    nota: "Cuando VITAL no entrega la fecha de radicación, la lista, Recientes y el tablero usan la fecha de ingreso al SIC, rotulada «Ingreso al SIC». La descarga CSV trae la columna «Origen de la fecha».",
    enlaces: [
      { texto: "Solicitudes de VITAL", href: "/vital" },
      { texto: "Recientes", href: "/vital/recientes" },
    ],
    relacionadas: ["vital-convertir"],
  },
  {
    id: "vital-convertir",
    modulo: "VITAL",
    requiere: "VITAL_CONVERTIR",
    titulo: "Convertir una solicitud de VITAL en trámite",
    preguntas: [
      "cómo paso una solicitud de VITAL a trámite",
      "convertir en trámite",
      "radicar una solicitud que llegó por VITAL",
      "me llegó una nueva solicitud de VITAL",
    ],
    claves: ["vital", "convertir", "tramite", "radicar", "nueva solicitud"],
    respuesta:
      "El administrador y el Subdirector(a) SEYCA reciben el aviso «Tiene una nueva solicitud de VITAL». Desde la ficha, «Convertir en trámite» abre la radicación con los datos de VITAL ya llenos y el expediente queda enlazado a la solicitud.",
    pasos: [
      "Abra la solicitud en VITAL.",
      "Pulse «Convertir en trámite» y elija el trámite del catálogo.",
      "Revise los datos precargados y radique.",
    ],
    enlaces: [{ texto: "Solicitudes de VITAL", href: "/vital" }],
    relacionadas: ["tramite-radicar"],
  },

  // ───────────────────────────── SINCA 1.0 ─────────────────────────────
  {
    id: "sinca-buscar",
    modulo: "SINCA",
    titulo: "Consultar el histórico de SINCA",
    preguntas: [
      "cómo busco una solicitud de SINCA",
      "consultar el histórico",
      "solicitudes con coordenadas de visita",
      "exportar el histórico a Excel",
      "cuál es la última etapa de una solicitud",
      "buscar un trámite viejo",
      "expediente antiguo del sistema anterior",
    ],
    claves: ["sinca", "historico", "solicitud", "coordenadas", "ultima etapa", "csv", "excel", "exportar", "resolucion"],
    respuesta:
      "SINCA 1.0 es la consulta de solo lectura del sistema anterior. En «Solicitudes» puede filtrar, entre otros, por coordenadas de la solicitud y por coordenadas de visita, y descargar el resultado en CSV. La ficha de cada solicitud muestra su «Última etapa (SINCA)» y la última visita.",
    pasos: [
      "Abra SINCA 1.0 → «Solicitudes».",
      "Escriba el número, nombre o NIT, o use los filtros.",
      "Use «Descargar CSV» para llevarse el listado filtrado.",
      "Abra una solicitud para ver su última etapa, resolución y visita.",
    ],
    enlaces: [{ texto: "Solicitudes de SINCA", href: "/historico/solicitudes" }],
    relacionadas: ["visor-capas-sinca", "sinca-nits"],
  },
  {
    id: "sinca-nits",
    modulo: "SINCA",
    titulo: "Consultar terceros por NIT en SINCA",
    preguntas: [
      "consultar un NIT en SINCA",
      "historial de una empresa",
      "qué trámites tiene una persona",
      "minería de datos",
    ],
    claves: ["nit", "terceros", "empresa", "historial", "mineria", "estadisticas"],
    respuesta:
      "En SINCA 1.0 → «NIT / Terceros» consulta todo lo que una persona o empresa tramitó en el sistema anterior. «Minería de datos» tiene los análisis del histórico.",
    enlaces: [
      { texto: "NIT / Terceros", href: "/historico/nits" },
      { texto: "Minería de datos", href: "/historico/mineria" },
    ],
  },

  // ───────────────────────────── SGDEA ─────────────────────────────
  {
    id: "sgdea-buscar",
    modulo: "SGDEA",
    titulo: "Buscar en el SGDEA",
    preguntas: [
      "cómo busco un radicado",
      "dónde busco un expediente archivado",
      "qué busca el cuadro de búsqueda del SGDEA",
      "buscar por remitente o asunto",
      "buscar por correo del peticionario",
    ],
    claves: ["buscar", "buscador", "radicado", "expediente", "archivado", "asunto", "remitente", "peticionario", "correo"],
    respuesta:
      "En el SGDEA el cuadro de búsqueda de la barra superior consulta solo radicados (recibidos, enviados y PQRSD) y expedientes de archivo. Encuentra por número de radicado o de expediente, nombre del peticionario, cédula o NIT (con o sin puntos), correo, teléfono, dirección, asunto, contenido, respuesta y texto de los documentos adjuntos. Solo muestra lo que su usuario tiene permiso de ver.",
    pasos: [
      "Escriba el número, el nombre o el correo del peticionario, o una palabra del texto, en el cuadro de la barra superior (atajo Ctrl+K).",
      "Elija el resultado o pulse «Ver todos» para abrir la bandeja o la lista de expedientes con ese filtro.",
    ],
    enlaces: [
      { texto: "Bandeja de correspondencia", href: "/correspondencia" },
      { texto: "Expedientes", href: "/correspondencia/expedientes" },
    ],
    relacionadas: ["sgdea-por-donde-empezar"],
  },
  {
    id: "sgdea-trasladar-a-tramite",
    modulo: "SGDEA",
    titulo: "Trasladar una comunicación recibida a un trámite ambiental",
    preguntas: [
      "cómo convierto una correspondencia en trámite ambiental",
      "llegó una solicitud de permiso por correspondencia",
      "cómo paso una comunicación a trámites",
      "trasladar a trámite ambiental",
    ],
    claves: ["trasladar", "traslado", "convertir", "tramite", "ambiental", "permiso", "licencia", "expediente"],
    respuesta:
      "Cuando una comunicación recibida es en realidad una solicitud de trámite ambiental, se traslada: se radica el expediente del trámite con los datos del remitente y una copia de sus documentos. La comunicación queda en estado «Trasladada a trámite», enlazada al expediente, y desde ese momento sus términos de correspondencia dejan de correr y sale del reparto. Lo hacen el administrador y quien gestiona la correspondencia o el archivo.",
    pasos: [
      "Abra la comunicación recibida y, en la pestaña principal, busque «Trasladar a trámite ambiental».",
      "Elija el trámite y pulse «Trasladar».",
      "Revise los datos prellenados, complete los del trámite (municipio, dirección del predio) y radique.",
      "La comunicación muestra el número del expediente; el trámite registra en su historia el radicado de origen.",
    ],
    enlaces: [{ texto: "Bandeja de correspondencia", href: "/correspondencia" }],
    relacionadas: ["sgdea-radicar-recibida"],
  },
  {
    id: "sgdea-por-donde-empezar",
    modulo: "SGDEA",
    titulo: "Por dónde empezar en el SGDEA",
    preguntas: [
      "por dónde empiezo en el SGDEA",
      "cómo está organizado el menú del SGDEA",
      "qué hago primero en el SGDEA",
      "no encuentro una opción del SGDEA",
      "dónde está la configuración del SGDEA",
    ],
    claves: ["empezar", "iniciar", "menu", "organizado", "operacion", "configuracion", "perdido"],
    respuesta:
      "El menú del SGDEA tiene tres bloques. «Operación» reúne la gestión de comunicaciones: Panel de control (sus pendientes), Ventanilla única (radicación), Correspondencia (bandeja y asignados) y Firma electrónica. «Archivo» tiene los expedientes y los archivos central, histórico y físico. «Configuración» está plegado y guarda lo que se usa poco: TRD, terceros, plantillas y administración. En cada grupo la opción principal va primero.",
    pasos: [
      "Empiece por «Panel de control» → «Resumen»: arriba ve lo que tiene asignado y luego las cifras de radicación con su término.",
      "Si radica, use Ventanilla única → «Radicación de entrada» o «Radicación de salida».",
      "Si tramita, use Correspondencia → «Asignados a mí»; si firma, Firma electrónica → «Documentos por firmar».",
      "Para lo que se usa poco, abra el bloque «Configuración» al final del menú.",
    ],
    enlaces: [
      { texto: "Panel de control", href: "/correspondencia/panel" },
      { texto: "Asignados a mí", href: "/correspondencia?asignadas=mi" },
    ],
    relacionadas: ["sgdea-radicar-recibida", "sgdea-panel-indicadores"],
  },
  {
    id: "sgdea-panel-indicadores",
    modulo: "SGDEA",
    titulo: "Indicadores del Panel de control",
    preguntas: [
      "qué pasa al pulsar un indicador del panel",
      "por qué las PQRSD son menos que los radicados",
      "qué cuenta cada indicador del panel",
      "cómo veo mis radicados vencidos",
      "dónde están los radicados por responder",
      "cómo vuelvo al panel de control",
    ],
    claves: ["indicador", "panel", "asignados", "responder", "vencidas", "vencer", "lista", "radicados", "totales", "cuadre", "pqrsd", "kpi"],
    respuesta:
      "El resumen del Panel de control muestra siete cifras con un mismo criterio: Radicados totales (recibidas + enviadas, sin anuladas ni memorandos), Recibidas (incluye las PQRSD), Enviadas, PQRSD (parte de las recibidas), En gestión (sin respuesta ni cierre), Vencidas (en gestión con el término de ley vencido) y Respondidas. Debajo, la línea de cuadre muestra que los radicados = en gestión + respondidas + archivadas + trasladadas a trámite; las anuladas se informan aparte. Cada cifra abre directamente la lista que cuenta, con el mismo total. Las cuentas de administración ven solo la vista general; los funcionarios ven primero lo asignado a ellos.",
    pasos: [
      "Abra Panel de control y elija la vista: Resumen, Radicación (mes en curso) o Archivo.",
      "Pulse el indicador: se abre la lista ya filtrada.",
      "Use «Panel de control» (arriba a la izquierda) para volver, o «Abrir la bandeja completa» para ver todos los registros con sus filtros.",
    ],
    enlaces: [{ texto: "Panel de control", href: "/correspondencia/panel" }],
    relacionadas: ["sgdea-por-donde-empezar"],
  },
  {
    id: "sgdea-radicar-recibida",
    modulo: "SGDEA",
    requiere: "SGDEA_RADICAR",
    titulo: "Radicar correspondencia recibida",
    preguntas: [
      "cómo radico una carta que llegó",
      "radicar correspondencia de entrada",
      "registrar un oficio recibido",
      "ventanilla única radicación",
      "repartir correspondencia",
    ],
    claves: ["radicar", "recibida", "correspondencia", "entrada", "ventanilla", "reparto", "distribucion", "oficio"],
    respuesta:
      "La correspondencia que llega se radica en el SGDEA, menú Ventanilla única, con «Radicación de entrada». Se registra el remitente, el asunto y el documento escaneado, y luego se reparte a la dependencia.",
    pasos: [
      "Abra SGDEA → Ventanilla única → «Radicación de entrada».",
      "Busque o cree el tercero remitente, escriba el asunto y cargue el documento.",
      "Radique: el número de radicado y el rótulo se generan solos.",
      "Desde Ventanilla única → «Reparto y distribución» asigne la dependencia responsable.",
    ],
    enlaces: [
      { texto: "Radicación de entrada", href: "/correspondencia/nueva" },
      { texto: "Bandeja de radicados", href: "/correspondencia" },
    ],
    relacionadas: ["sgdea-radicar-enviada"],
  },
  {
    id: "sgdea-radicar-enviada",
    modulo: "SGDEA",
    titulo: "Radicar correspondencia enviada",
    preguntas: [
      "cómo envío un oficio externo",
      "radicar una comunicación de salida",
      "responder una correspondencia",
      "oficio a una entidad",
      "mandar un oficio a la alcaldía",
      "enviar una carta a una empresa",
    ],
    claves: ["enviada", "salida", "oficio", "externo", "radicar", "comunicacion", "carta", "alcaldia", "entidad"],
    respuesta:
      "Las comunicaciones que salen de la entidad se radican en Ventanilla única con «Radicación de salida»: destinatario, asunto, documento y firmas. Para responder una recibida, hágalo desde el mismo radicado para que queden enlazados.",
    pasos: [
      "Abra SGDEA → Ventanilla única → «Radicación de salida» (o abra el radicado recibido y responda desde ahí).",
      "Llene el destinatario y el asunto, y cargue o elabore el documento con una plantilla.",
      "Asigne firmantes y radique.",
    ],
    enlaces: [{ texto: "Radicación de salida", href: "/correspondencia/nueva/enviada" }],
  },
  {
    id: "sgdea-expedientes",
    modulo: "SGDEA",
    titulo: "Expedientes documentales y TRD",
    preguntas: [
      "cómo abro un expediente documental",
      "tabla de retención documental",
      "clasificar un documento en la TRD",
      "fondo histórico",
      "préstamo de expedientes",
    ],
    claves: ["expediente documental", "trd", "serie", "subserie", "retencion", "fondo", "archivo", "prestamo"],
    respuesta:
      "En SGDEA → Archivo de gestión se crean y consultan los expedientes electrónicos, clasificados por serie y subserie de la TRD. El fondo documental histórico se consulta en SGDEA → Archivo histórico.",
    pasos: [
      "Abra SGDEA → Archivo de gestión → «Crear expediente».",
      "Elija la dependencia, la serie y la subserie de la TRD, y escriba el nombre.",
      "Guarde y agregue los documentos al expediente.",
    ],
    enlaces: [
      { texto: "Expedientes electrónicos", href: "/correspondencia/expedientes" },
      { texto: "Crear expediente", href: "/correspondencia/expedientes/nuevo" },
    ],
  },
  {
    id: "sgdea-firmas",
    modulo: "SGDEA",
    titulo: "Firmar documentos del SGDEA",
    preguntas: ["buzón de firmas del SGDEA", "firmar una comunicación", "firmar oficio de correspondencia"],
    claves: ["firma", "buzon", "sgdea", "correspondencia", "oficio"],
    respuesta: "Las firmas de comunicaciones del SGDEA llegan a su propio buzón dentro del módulo.",
    pasos: [
      "Abra SGDEA → Firma electrónica → «Documentos por firmar».",
      "Abra el documento, revíselo y firme o rechace con el motivo.",
    ],
    enlaces: [{ texto: "Documentos por firmar", href: "/correspondencia/buzon" }],
  },

  // ───────────────────────────── GECON ─────────────────────────────
  {
    id: "gecon-nuevo-expediente",
    modulo: "GECON",
    requiere: "GECON_CREAR",
    titulo: "Crear un expediente contractual",
    preguntas: [
      "cómo creo un contrato en GECON",
      "abrir un expediente de contratación",
      "nuevo expediente contractual",
      "registrar un contrato nuevo",
      "inicio del proceso",
      "usar datos de SECOP",
    ],
    claves: ["contrato", "expediente", "crear", "nuevo expediente", "inicio del proceso", "secop", "precontractual", "modalidad"],
    respuesta:
      "Los expedientes contractuales los crean el Administrador, el Jefe y el Personal de Contratación. El formulario arranca con «Inicio del proceso»: escribe la cédula, el NIT o el número de contrato de SECOP II y elige cómo seguir.",
    pasos: [
      "Abra GECON → Expedientes → «Nuevo expediente».",
      "En «Inicio del proceso» digite cédula, NIT o número de contrato SECOP II.",
      "Elija: «Usar datos del contratista de SECOP», «Crear nuevo contratista» o uno de los contratos históricos de SECOP.",
      "Complete la modalidad, el tipo de contrato, la dependencia y el valor, y guarde. El código de proceso (por ejemplo CD-CPS-0012-2026) se asigna solo.",
    ],
    enlaces: [{ texto: "Nuevo expediente", href: "/contratacion/expedientes/nuevo" }],
    relacionadas: ["gecon-contratista", "gecon-etapas", "gecon-secop"],
  },
  {
    id: "gecon-contratista",
    modulo: "GECON",
    titulo: "Registrar un contratista",
    preguntas: [
      "cómo registro un contratista",
      "el contratista no puede entrar",
      "vincular contratista al contrato",
      "importar contratistas",
      "crear usuario para un contratista",
    ],
    claves: ["contratista", "registrar", "vincular", "usuario de red", "importar", "csv", "directorio activo"],
    respuesta:
      "El contratista es un usuario de la plataforma. Se registra indicando primero su usuario de red: si ya existe se vincula de una vez; si no, queda un perfil mínimo que se vincula solo cuando Sistemas le crea la cuenta y él entra por primera vez.",
    pasos: [
      "Abra GECON → «Contratistas» → «Registrar contratista» (también se puede desde «Nuevo expediente»).",
      "Escriba el usuario de red y, si no existe, el documento, el nombre y el contacto.",
      "Vincúlelo al expediente desde el expediente o desde su ficha («Vincular otro expediente»).",
    ],
    nota: "Para cargas masivas, el Administrador o el Jefe de Contratación pueden importar un CSV en Contratistas.",
    enlaces: [{ texto: "Contratistas", href: "/contratacion/contratistas" }],
  },
  {
    id: "gecon-documentos-informes",
    modulo: "GECON",
    titulo: "Cargar documentos e informes mensuales del contrato",
    preguntas: [
      "cómo subo mi informe mensual",
      "cargar la planilla PILA",
      "informe de supervisión",
      "cuenta de cobro del contratista",
      "documentos del contrato",
      "informe de actividades",
    ],
    claves: ["informe", "mensual", "periodo", "pila", "supervision", "cumplimiento", "cargar", "contratista", "pago"],
    respuesta:
      "Los informes de supervisión, de cumplimiento, el acta de recibo de pago parcial y la planilla PILA se cargan por cada mes del contrato. Cada periodo se puede radicar desde el día siguiente a su cierre. En prestación de servicios (CD-CPS) cada mes tiene su propia pantalla, «Informe del mes», donde se prepara y firma la cuenta.",
    pasos: [
      "Abra GECON → «Expedientes contractuales» y entre a su contrato.",
      "En prestación de servicios, abra «Pago mensual: informe de cada mes» y elija el mes. En los demás contratos, busque el periodo en la etapa Contractual.",
      "Cargue cada documento en su casilla; si requiere firma, el supervisor asigna los firmantes.",
    ],
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-informe-mes", "gecon-firmar"],
  },
  {
    id: "gecon-etapas",
    modulo: "GECON",
    titulo: "Etapas del contrato",
    preguntas: [
      "cómo paso el contrato a contractual",
      "aprobar etapa del contrato",
      "retroceder una etapa",
      "etapa precontractual",
      "postcontractual",
    ],
    claves: ["etapa", "precontractual", "contractual", "postcontractual", "aprobar", "retroceder"],
    respuesta:
      "Un contrato es un solo expediente con tres etapas: Precontractual → Contractual → Postcontractual. SECOP II no cambia la etapa: Precontractual la cierra el Jefe de Contratación, y solo con el expediente enlazado con SECOP II (si el contrato aún no aparece en los datos abiertos, puede cerrarla escribiendo el motivo). Para pasar a Contractual el contratista debe estar vinculado; si faltan documentos obligatorios, GECON los lista y deja continuar.",
    pasos: [
      "Abra el expediente contractual.",
      "Revise los documentos obligatorios de la etapa actual.",
      "Pulse aprobar etapa (Administrador o Jefe de Contratación). Retroceder reabre la anterior y, si el expediente estaba cerrado, lo reabre.",
    ],
    nota: "En prestación de servicios (CD-CPS), Contractual se cierra cuando todos los meses tienen el pago aprobado por el Subdirector y SECOP II los muestra pagados.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-secop", "gecon-postcontractual-cdcps"],
  },
  {
    id: "gecon-firmar",
    modulo: "GECON",
    titulo: "Asignar firmantes y firmar en GECON",
    preguntas: [
      "cómo asigno firmantes a un documento del contrato",
      "firmar documento del contrato",
      "buzón de firmas de contratación",
      "rechazos al firmar en GECON",
    ],
    claves: ["firma", "firmantes", "asignar", "buzon", "turno", "visto bueno", "contrato"],
    respuesta:
      "En cada documento, «Asignar firmantes» define quién firma, quién da visto bueno y quién solo consulta. El número de turno ordena las firmas: los del mismo número firman en cualquier orden.",
    pasos: [
      "En el documento del expediente, pulse «Asignar firmantes» y agregue a las personas con su turno.",
      "Cada firmante recibe el aviso y firma desde GECON → Firmas → «Buzón de firmas».",
      "Si alguien rechaza, quien cargó el archivo recibe el aviso y reemplaza el documento.",
    ],
    nota: "Si una firma se demora, use el botón «Recordar» en los buzones de GECON.",
    enlaces: [
      { texto: "Buzón de firmas de GECON", href: "/contratacion/buzon" },
      { texto: "Mis firmas", href: "/contratacion/mis-firmas" },
    ],
    relacionadas: ["firmas-en-espera"],
  },
  {
    id: "gecon-secop",
    modulo: "GECON",
    titulo: "Enlazar el contrato con SECOP II",
    preguntas: [
      "cómo enlazo con SECOP",
      "el contrato no aparece de SECOP",
      "sin enlazar SECOP",
      "desvincular SECOP",
      "valor pagado del contrato",
    ],
    claves: ["secop", "enlazar", "desvincular", "sincronizar", "datos abiertos", "pagado", "facturado"],
    respuesta:
      "SECOP II es la fuente oficial de los datos del contrato. Cada día GECON consulta los datos abiertos y enlaza el expediente por número de contrato o de proceso. Si queda «Sin enlazar», use «Enlazar con SECOP II» y elija el contrato que corresponde.",
    pasos: [
      "Abra el expediente contractual.",
      "Pulse «Enlazar con SECOP II» y elija el contrato de la lista.",
      "Si se enlazó uno equivocado, use «Desvincular»: se conservan los documentos, el contratista y los supervisores.",
    ],
    nota: "Una vez enlazado, el número de proceso, el valor, las fechas y el contratista se toman de SECOP II y no se editan en GECON. Facturas, pagos, garantías y modificaciones se consultan en el panel «SECOP II» del expediente. En prestación de servicios, mientras falte el enlace después de «Contrato aceptado y aprobado», el expediente, el Panel y el correo diario lo recuerdan.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
  },
  {
    id: "gecon-liquidacion",
    modulo: "GECON",
    titulo: "Liquidación del contrato",
    preguntas: ["cuándo se liquida un contrato", "acta de liquidación", "plazo para liquidar", "terminación anticipada"],
    claves: ["liquidacion", "liquidar", "acta", "terminacion", "anticipada", "plazo"],
    respuesta:
      "El acta de liquidación es obligatoria salvo en prestación de servicios y compraventa (ahí es opcional, a menos que terminen anticipadamente). Plazos: mutuo acuerdo dentro de 6 meses después de terminar, unilateral dentro de los 2 meses siguientes y, vencidos ambos, hasta 2 años más. El expediente le muestra la fase vigente y los días que faltan.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
  },
  {
    id: "gecon-tablero",
    modulo: "GECON",
    requiere: "GECON_TABLERO",
    titulo: "Tablero de contratos y recursos",
    preguntas: ["cuánto se ha pagado de los contratos", "indicadores de contratación", "contratos que terminan pronto", "tablero de contratos"],
    claves: ["tablero", "indicadores", "recursos", "pagado", "ejecucion", "terminan", "panel"],
    respuesta:
      "El Panel de GECON abre con «Le toca hacer» y tiene cinco pestañas: Pendientes, Expedientes por etapa, Indicadores, Contratos y recursos (valor contratado, pagado y facturado según SECOP II, contratos que terminan en 30 días y pagos rezagados) y Sistema. Se filtra por vigencia. «Seguimiento CD-CPS» está en Prestación de servicios.",
    enlaces: [
      { texto: "Panel de GECON", href: "/contratacion/panel" },
      { texto: "Contratos y recursos", href: "/contratacion/panel/contratos" },
      { texto: "Seguimiento CD-CPS", href: "/contratacion/panel/seguimiento" },
    ],
    relacionadas: ["gecon-seguimiento-cdcps"],
  },
  {
    id: "gecon-archivo",
    modulo: "GECON",
    titulo: "Archivo de contratos cerrados",
    preguntas: [
      "dónde veo los contratos cerrados",
      "archivo de contratos",
      "descargar el expediente del contrato",
      "contratos de años anteriores",
      "bajar todos los documentos de un contrato",
    ],
    claves: ["archivo", "cerrados", "cerrado", "descargar", "zip", "anteriores", "historico", "expediente completo"],
    respuesta:
      "GECON guarda sus contratos cerrados en su propio archivo: Archivo → «Contratos cerrados». Se filtra por año de cierre, TRD y dependencia, y cada contrato se descarga completo en un ZIP organizado por etapa.",
    pasos: [
      "Abra GECON → Archivo → «Contratos cerrados».",
      "Busque por número, objeto o contratista, o use los filtros.",
      "Pulse «Descargar expediente» para bajar el ZIP con todos sus documentos (queda en la auditoría).",
    ],
    enlaces: [{ texto: "Archivo de contratos", href: "/contratacion/archivo" }],
  },
  {
    id: "gecon-prestacion-servicios",
    modulo: "GECON",
    requiere: "GECON_SOLICITUDES",
    titulo: "Solicitud de prestación de servicios",
    preguntas: [
      "cómo pido un contrato de prestación de servicios",
      "nueva solicitud de prestación de servicios",
      "cargar el RT del contrato",
      "radicar la solicitud de contrato",
      "aceptar o devolver una solicitud",
      "certificado de talento humano para el contrato",
    ],
    claves: ["prestacion", "servicios", "solicitud", "rt", "unidad gestora", "talento humano", "banco de proyectos", "servidor designado", "radicar", "devolver"],
    respuesta:
      "La Unidad Gestora crea la solicitud y carga el RT (A-BS-FO85) y el A-BS-FO86, que firma el jefe de la dependencia que aprueba, y los documentos del oferente, entre ellos la certificación de la cuenta bancaria. Talento Humano carga y firma la certificación de personal y Banco de Proyectos la suya si es proyecto de inversión; cada uno carga sin esperar a los demás. Cuando no falta nada se radica, y el Servidor designado la acepta (le da número, código de proceso y profesional líder) o la devuelve con el motivo.",
    pasos: [
      "Abra GECON → Prestación de servicios → «Nueva solicitud».",
      "Escriba el documento del oferente y pulse «Buscar»: trae el nombre y el correo si está en GECON o en SECOP II. Revise que el correo sea el personal.",
      "Cargue el RT en PDF: GECON lee el plazo de «Condiciones del contrato» (si no lo lee, escríbalo a mano). Cargue el A-BS-FO86 y los documentos del oferente.",
      "Pulse «Radicar» cuando la pantalla ya no diga qué falta. Para radicar se exigen nombre, documento, correo personal y un plazo legible.",
      "El Servidor designado la revisa en «Solicitudes» y la acepta o la devuelve.",
    ],
    nota: "En el RT y el FO86 cuenta la última versión: si carga una nueva, debe firmarse de nuevo.",
    enlaces: [{ texto: "Solicitudes de prestación de servicios", href: "/contratacion/prestacion-servicios" }],
    relacionadas: ["gecon-invitar-oferente", "gecon-validar-documentos", "gecon-flujo-cdcps"],
  },
  {
    id: "gecon-flujo-cdcps",
    modulo: "GECON",
    titulo: "Pasos del contrato de prestación de servicios (A-BS-PR29)",
    preguntas: [
      "qué sigue después de aceptar la solicitud",
      "pasos del contrato de prestación de servicios",
      "tengo un paso a mi cargo en GECON",
      "flujo de trabajo del contrato",
      "quién tiene el contrato ahora",
      "dónde veo mis tareas del contrato",
      "completar un paso del flujo",
    ],
    claves: ["flujo", "paso", "pasos", "tarea", "a mi cargo", "pr29", "cd-cps", "paa", "cdp", "estudio previo", "invitacion", "idoneidad", "rp", "memorando", "profesional lider", "abogado"],
    respuesta:
      "Al aceptar la solicitud arranca el flujo del A-BS-PR29. Primero el profesional líder valida la documentación de la Unidad Gestora. Siguen PAA (Jefe de Contratación), CDP (Presupuesto), análisis del sector, estudio previo e invitación (profesional líder, con revisión del Jefe), propuesta del oferente, verificación por el abogado, idoneidad, número y fecha del contrato (profesional líder), contrato electrónico, memorando, RP y envío a la dependencia. Cada paso le llega a la persona o al rol de GECON que lo tiene.",
    pasos: [
      "Abra el expediente: «Paso actual», arriba, dice en qué paso va, de quién es el turno y qué falta.",
      "Pulse «Ir al documento» y cargue o firme lo que pide. Cuando el documento queda listo, el paso se completa solo.",
      "Para rechazar o devolver, o si el paso no lleva documento, use la pestaña «Flujo de trabajo».",
      "Sus pasos salen también en «Le toca hacer», en el Panel, y suman en su número.",
    ],
    nota: "«Propuesta enviada» solo la da el oferente desde «Mi propuesta», para que quede la constancia.",
    enlaces: [
      { texto: "Seguimiento CD-CPS", href: "/contratacion/panel/seguimiento" },
      { texto: "Expedientes contractuales", href: "/contratacion/expedientes" },
    ],
    relacionadas: ["gecon-le-toca-hacer", "gecon-verificar-propuesta", "gecon-cuenta-dominio"],
  },
  {
    id: "gecon-le-toca-hacer",
    modulo: "GECON",
    titulo: "Le toca hacer: sus tareas en GECON",
    preguntas: [
      "qué me toca hacer en GECON",
      "le toca hacer",
      "qué significa por hacer en el menú",
      "mis pendientes de contratación",
      "por dónde empiezo en GECON",
      "tengo requisitos por cargar",
    ],
    claves: ["toca", "hacer", "pendiente", "tareas", "panel", "por hacer", "requisitos", "vence"],
    respuesta:
      "El Panel de GECON abre con «Le toca hacer»: la lista de lo que está a su cargo, primero lo que vence antes. Cada tarea lleva al documento, la firma o el paso que la resuelve. El menú muestra cuántas tiene («N por hacer»).",
    pasos: [
      "Abra GECON → «Panel».",
      "Toque una tarea de «Le toca hacer».",
      "Haga lo que pide. Al quedar lista, sale de la lista.",
    ],
    enlaces: [{ texto: "Panel de GECON", href: "/contratacion/panel" }],
    relacionadas: ["gecon-flujo-cdcps", "gecon-firmar"],
  },
  {
    id: "gecon-invitar-oferente",
    modulo: "GECON",
    requiere: "GECON_SOLICITUDES",
    titulo: "Invitar al oferente a cargar sus documentos",
    preguntas: [
      "cómo invito al oferente",
      "que el oferente cargue sus documentos",
      "reenviar el enlace al oferente",
      "el oferente no recibió el enlace",
      "cargar el ZIP del oferente",
      "completar los datos de la hoja de vida",
    ],
    claves: ["invitar", "oferente", "enlace", "zip", "hoja de vida", "sigep", "completar datos", "cuenta temporal", "reenviar"],
    respuesta:
      "La Unidad Gestora puede cargar los documentos del oferente o invitarlo a cargarlos él mismo. GECON le envía al correo personal un enlace de un solo uso (72 horas) para definir su contraseña, y puede cargar durante 15 días mientras la solicitud está en preparación o devuelta.",
    pasos: [
      "Abra la solicitud y pulse «Invitar al oferente a cargar sus documentos».",
      "Si el enlace venció, pulse «Reenviar el enlace (15 días más)».",
      "Si el oferente le envió un ZIP, use «Cargar el ZIP del oferente» y confirme la casilla de cada PDF.",
      "En educación, idiomas y experiencia, pulse «Completar datos» en cada archivo antes de radicar.",
    ],
    enlaces: [{ texto: "Solicitudes de prestación de servicios", href: "/contratacion/prestacion-servicios" }],
    relacionadas: ["gecon-prestacion-servicios", "gecon-mis-documentos"],
  },
  {
    id: "gecon-mis-documentos",
    modulo: "GECON",
    titulo: "Soy oferente: cargar mis documentos",
    preguntas: [
      "me invitaron a cargar mis documentos",
      "cómo cargo mi hoja de vida",
      "dónde cargo mis diplomas",
      "mi enlace para la contraseña venció",
      "oferente invitado correo personal",
    ],
    claves: ["mis documentos", "oferente", "invitado", "hoja de vida", "diploma", "experiencia", "antecedentes", "enlace"],
    respuesta:
      "Con la invitación, el oferente entra al SIC con «Oferente invitado (correo personal)» y solo ve «Mis documentos»: las casillas de su hoja de vida, educación, experiencia y demás soportes.",
    pasos: [
      "Abra el enlace del correo y defina su contraseña. El enlace sirve una vez y vence a las 72 horas.",
      "En «Mis documentos» abra la solicitud y cargue un PDF en cada casilla.",
      "Si el enlace venció, pida a la oficina que lo invitó que lo reenvíe.",
    ],
    nota: "Puede cargar durante 15 días. Cuando la oficina radica la solicitud, ya no se cambian los documentos, salvo que la devuelvan.",
    relacionadas: ["gecon-propuesta-oferente"],
  },
  {
    id: "gecon-validar-documentos",
    modulo: "GECON",
    titulo: "Validar documentos de Precontractual",
    preguntas: [
      "cómo valido un documento del contrato",
      "validé un documento por error",
      "quitar la validación",
      "marcar cumple o no cumple",
      "pendiente de revisión",
      "devolver un documento para corregir",
    ],
    claves: ["validar", "validacion", "cumple", "no cumple", "revision", "devolver", "error", "precontractual"],
    respuesta:
      "En la solicitud, el Servidor designado marca «Cumple» o «No cumple» en cuatro documentos: el RT, el A-BS-FO86, la certificación de Talento Humano y la hoja de vida SIGEP II. Ya en el expediente, el profesional líder valida los demás documentos de Precontractual.",
    pasos: [
      "Abra el documento, revíselo y márquelo. Si no cumple, escriba la observación.",
      "Si los cuatro cumplen, el Servidor designado acepta la solicitud. Si no, la devuelve con las observaciones.",
      "Si validó por error en el expediente, pulse «Quitar validación» y escriba el motivo. Se puede mientras la etapa siga abierta y el documento no tenga firmas.",
    ],
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-flujo-cdcps", "gecon-prestacion-servicios"],
  },
  {
    id: "gecon-evidencias-obligaciones",
    modulo: "GECON",
    titulo: "Obligaciones del contratista y evidencias del mes",
    preguntas: [
      "cómo cargo las evidencias del mes",
      "registrar las obligaciones del contratista",
      "no me deja cargar evidencias",
      "obligación sin actividad en el mes",
      "ZIP de evidencias para SECOP",
    ],
    claves: ["evidencias", "obligaciones", "obligacion", "sin actividad", "zip", "secop", "supervisor", "contratista"],
    respuesta:
      "El supervisor registra las obligaciones del contrato en el expediente. Cada mes el contratista carga las evidencias de cada obligación (hasta 10 MB por archivo) o la marca «sin actividad» con una nota. GECON arma el ZIP para SECOP II, con una carpeta por obligación.",
    pasos: [
      "Supervisor: en el expediente abra «Obligaciones del contratista» y regístrelas con el acta de inicio.",
      "Contratista: en el informe del mes, cargue las evidencias de cada obligación.",
      "Sin evidencias o sin la marca «sin actividad», el informe no se puede enviar.",
    ],
    nota: "Con informes ya enviados, las obligaciones solo las cambia el Jefe de Contratación.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-informe-mes", "gecon-supervisor"],
  },
  {
    id: "gecon-seguimiento-cdcps",
    modulo: "GECON",
    titulo: "Seguimiento de los contratos de prestación de servicios",
    preguntas: [
      "en qué paso va cada contrato",
      "seguimiento CD-CPS",
      "contratos de prestación de servicios atrasados",
      "semáforo de los contratos",
      "en qué mes de pago va cada contrato",
      "cuántos contratos se legalizaron este mes",
    ],
    claves: ["seguimiento", "cd-cps", "semaforo", "vencido", "paso", "legalizados", "pago mensual", "carga", "responsable"],
    respuesta:
      "«Prestación de servicios → Seguimiento CD-CPS» muestra dónde va cada contrato de prestación de servicios, quién tiene el paso y desde cuándo, con un semáforo (verde en término, ámbar si vence hoy o el siguiente día hábil, rojo vencido, gris sin término). También las solicitudes, los legalizados del mes, los rechazados por PAA o CDP, los tiempos por paso y, en «Pago mensual», en qué mes va cada contrato.",
    pasos: [
      "Abra GECON → Prestación de servicios → «Seguimiento CD-CPS».",
      "Use los filtros o haga clic en un contrato para abrir su expediente.",
    ],
    nota: "Cada quien ve los contratos que ve en GECON. La carga por responsable la ven el Jefe y el Administrador de Contratación, el Servidor designado y Consulta.",
    enlaces: [{ texto: "Seguimiento CD-CPS", href: "/contratacion/panel/seguimiento" }],
  },
  {
    id: "gecon-cuenta-dominio",
    modulo: "GECON",
    titulo: "Cuenta de dominio para el oferente o contratista",
    preguntas: [
      "cómo pido la cuenta de dominio del contratista",
      "el oferente no tiene usuario",
      "mesa de ayuda cuenta del contratista",
      "usuario y contraseña para el contratista",
      "reactivar la cuenta del contratista",
    ],
    claves: ["cuenta", "dominio", "mesa de ayuda", "glpi", "usuario", "contrasena", "oferente", "reactivar", "caso"],
    respuesta:
      "El oferente necesita cuenta de dominio para entrar a GECON a cargar y firmar su propuesta. GECON la pide sola a la Mesa de Ayuda cuando el profesional líder completa el paso «Invitación publicada» (si la persona ya tiene cuenta, pide reactivarla con la fecha de fin del contrato). Al mismo tiempo el oferente recibe en su correo personal el aviso de la invitación. La CDMB nunca envía ni pide contraseñas por correo.",
    pasos: [
      "Abra el expediente: el profesional líder, el Jefe de Contratación y el Servidor designado ven si la cuenta ya se pidió y el número del caso.",
      "Si no se pudo pedir, verá el motivo y el botón «Pedir cuenta de dominio a la Mesa de Ayuda» o «Intentar de nuevo».",
      "Una vez pedida no se repite.",
    ],
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-propuesta-oferente"],
  },
  {
    id: "gecon-propuesta-oferente",
    modulo: "GECON",
    titulo: "Soy oferente: presentar mi propuesta",
    preguntas: [
      "cómo cargo mi propuesta",
      "me llegó una invitación a presentar propuesta",
      "firmar mi propuesta",
      "aceptar los documentos del contrato",
      "mi propuesta fue devuelta",
      "dónde está mi propuesta",
      "constancia de la propuesta",
    ],
    claves: ["propuesta", "oferente", "invitacion", "carta de presentacion", "aceptar", "constancia", "mi propuesta", "devuelta", "observacion"],
    respuesta:
      "Si lo invitaron a presentar propuesta, entre a «Mi propuesta» desde el botón del correo o desde el Panel de GECON. Ahí ve la invitación, carga su propuesta en PDF y la firma, y acepta uno por uno los documentos que la Unidad Gestora cargó a su nombre. Al enviar, GECON genera una constancia en PDF.",
    pasos: [
      "Pulse «Cargar mi propuesta (PDF)» y fírmela en el SIC.",
      "Revise cada documento y pulse «Acepto este documento». Si tiene algo que decir, escriba la observación: le llega a quien lo cargó.",
      "Pulse «Enviar mi propuesta y mi aceptación».",
      "Si se la devuelven, cargue y firme una versión nueva antes de enviarla otra vez.",
    ],
    nota: "Usted solo ve la invitación y sus propios documentos. El usuario y la contraseña se los entrega la Mesa de Ayuda de TI.",
    relacionadas: ["gecon-contratista-mis-contratos"],
  },
  {
    id: "gecon-verificar-propuesta",
    modulo: "GECON",
    titulo: "Verificar la propuesta del oferente",
    preguntas: [
      "cómo reviso la propuesta del oferente",
      "asignar el abogado de la propuesta",
      "devolver la propuesta al oferente",
      "propuesta válida",
      "el oferente ya envió la propuesta",
    ],
    claves: ["propuesta", "abogado", "verificar", "valida", "devolver", "oferente", "servidor designado"],
    respuesta:
      "Cuando el oferente envía la propuesta, el Servidor designado recibe el aviso y asigna el abogado de la propuesta, que queda como personal asignado del expediente. El abogado verifica la propuesta en el flujo y elige «Propuesta válida» (sigue a idoneidad) o «Devolver al oferente» (le llega el aviso y debe cargar una versión nueva).",
    pasos: [
      "Abra el expediente → pestaña «Flujo de trabajo».",
      "Servidor designado: complete «Asignar el abogado de la propuesta» eligiendo a la persona.",
      "Abogado: revise la carta de presentación y la constancia de aceptación, y elija la salida.",
    ],
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-flujo-cdcps"],
  },
  {
    id: "gecon-informe-mes",
    modulo: "GECON",
    titulo: "Informe del mes en prestación de servicios",
    preguntas: [
      "cómo hago el informe del mes",
      "cuenta de cobro del mes",
      "enviar el informe al supervisor",
      "el supervisor me devolvió el informe",
      "marcar revisado el informe",
      "documento equivalente",
      "pago mensual del contrato",
      "cómo radico la cuenta en SECOP",
    ],
    claves: ["informe del mes", "pago mensual", "cuenta de cobro", "fo132", "fo116", "fo127", "fo126", "planilla", "documento equivalente", "supervisor", "revisado", "devolver", "secop"],
    respuesta:
      "En prestación de servicios GECON prepara y firma; SECOP II radica y paga. Cada mes: el contratista carga y firma su informe de cumplimiento (A-BS-FO132), la planilla y las evidencias de cada obligación, y lo envía al supervisor. El supervisor firma el FO132, carga y firma su informe (A-BS-FO116) y el control de procesos, y lo marca revisado o lo devuelve. La Unidad Gestora carga el documento equivalente y el acta de recibo y pago parcial (A-BS-FO127), que firman el supervisor, el contratista y el Subdirector.",
    pasos: [
      "Abra el contrato → «Pago mensual: informe de cada mes» y elija el mes.",
      "Haga su parte. La pantalla dice qué falta antes de enviar, marcar revisado o aprobar.",
      "Con el pago aprobado, descargue en «Para SECOP II» los dos PDF: la cuenta de cobro, que el contratista radica en SECOP II con el ZIP de evidencias, y la aprobación del pago, que la entidad adjunta allá.",
    ],
    nota: "El último mes se paga con el acta de recibo definitivo y pago final (A-BS-FO126). Cada noche GECON consulta SECOP II y anota la cuenta radicada y su pago; nadie lo marca a mano.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-evidencias-obligaciones", "gecon-aprobar-pago", "gecon-cuentas-por-pagar"],
  },
  {
    id: "gecon-aprobar-pago",
    modulo: "GECON",
    titulo: "Aprobar o rechazar el pago del mes",
    preguntas: [
      "cómo apruebo el pago del contratista",
      "rechazar el pago del mes",
      "soy subdirector y debo aprobar un pago",
      "firmar el acta de pago parcial",
    ],
    claves: ["aprobar", "pago", "rechazar", "subdirector", "acta", "fo127", "fo126"],
    respuesta:
      "El Subdirector firma al final el acta de recibo y pago (A-BS-FO127, o la A-BS-FO126 en el último mes). Con su firma el pago queda aprobado y Tesorería recibe el aviso. Si lo rechaza, escribe el motivo y el informe vuelve al contratista.",
    pasos: [
      "Abra el aviso o el Buzón de firmas de GECON, o el informe del mes del contrato.",
      "Revise el informe y pulse «Aprobar el pago», o «Rechazar con este motivo».",
    ],
    enlaces: [{ texto: "Buzón de firmas de GECON", href: "/contratacion/buzon" }],
    relacionadas: ["gecon-informe-mes"],
  },
  {
    id: "gecon-cuentas-por-pagar",
    modulo: "GECON",
    titulo: "Cuentas por pagar (Tesorería)",
    preguntas: [
      "qué cuentas debo pagar",
      "cuentas aprobadas para pago",
      "soy de tesorería dónde veo las cuentas",
      "certificación bancaria del contratista",
      "cuándo sale la cuenta de la lista",
      "cómo marco pagada una cuenta",
    ],
    claves: ["tesoreria", "cuentas por pagar", "pago", "certificacion bancaria", "cuenta bancaria", "pagado", "secop", "marcar pagada", "comprobante de egreso"],
    respuesta:
      "Tesorería recibe el aviso de cada cuenta en el momento en que el Subdirector aprueba el pago y la ve en «Prestación de servicios → Cuentas por pagar», la más antigua primero, con los días desde la aprobación, lo que muestra SECOP II, la certificación bancaria y los dos PDF (cuenta de cobro y aprobación del pago). La cuenta sale de la lista cuando SECOP II la marca «Pagado». Si el contrato no está enlazado con SECOP II, GECON no ve el pago: Tesorería la marca pagada con el botón «Marcar pagada» y el comprobante de egreso o la referencia del pago, y queda en el historial del mes.",
    pasos: [
      "Abra GECON → Prestación de servicios → «Cuentas por pagar».",
      "Abra la certificación bancaria y los PDF de cada cuenta.",
      "Al abrir la bandeja, GECON vuelve a consultar SECOP II los contratos consultados hace más de una hora.",
      "En un contrato sin enlace con SECOP II, cuando pague, use «Marcar pagada» y escriba el comprobante o la referencia del pago.",
    ],
    enlaces: [{ texto: "Cuentas por pagar", href: "/contratacion/panel/cuentas-por-pagar" }],
  },
  {
    id: "gecon-pdf-unico",
    modulo: "GECON",
    titulo: "PDF único del expediente para SECOP II",
    preguntas: [
      "cómo descargo todo el expediente en un solo PDF",
      "unificar el expediente para SECOP",
      "PDF único",
      "foliar el expediente",
      "subir el expediente completo a SECOP",
    ],
    claves: ["pdf unico", "unificar", "foliar", "folio", "indice", "portada", "secop", "descargar"],
    respuesta:
      "El botón «PDF único», junto a las etapas del expediente, arma un solo PDF con portada, índice y folio en cada página, con los documentos que usted puede ver, en el orden del checklist de cada etapa. Los firmados van con su rótulo de firma. Lo que no es PDF ni imagen queda con una página de aviso.",
    pasos: [
      "Abra el expediente contractual.",
      "Pulse «PDF único» y espere la descarga (se descarga aunque pase de 50 MB).",
    ],
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-archivo"],
  },
  {
    id: "gecon-postcontractual-cdcps",
    modulo: "GECON",
    titulo: "Cierre del contrato de prestación de servicios",
    preguntas: [
      "cómo cierro un contrato de prestación de servicios",
      "pasar a postcontractual",
      "evaluación del proveedor",
      "acta de cierre del expediente",
      "garantías para cerrar el contrato",
      "contrato con el plazo vencido",
    ],
    claves: ["cierre", "cerrar", "postcontractual", "evaluacion", "proveedor", "fo133", "fo134", "garantias", "poliza", "plazo vencido"],
    respuesta:
      "El Jefe de Contratación pasa el contrato a Postcontractual cuando todos los meses tienen el pago aprobado y SECOP II los muestra pagados. En Postcontractual la ficha dice qué falta: la evaluación del proveedor (A-BS-FO133), que firman el supervisor y el contratista y que normalmente ya viene del informe del último mes (va con la última cuenta), y el acta de cierre (A-BS-FO134), que prepara Contratación y firma el Jefe de Contratación. Sin terminación anticipada no se requiere liquidación.",
    pasos: [
      "Abra el expediente y revise el recuadro de lo que falta.",
      "Cargue la evaluación del proveedor y luego el acta de cierre: GECON pide las firmas solo.",
    ],
    nota: "Si SECOP II muestra una póliza vigente, la ficha lo avisa para revisarla, pero no impide el cierre. Al día siguiente de vencer el plazo, GECON avisa una vez al supervisor, a la Unidad Gestora y al Jefe de Contratación con lo que falta.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-liquidacion", "gecon-archivo"],
  },
  {
    id: "gecon-roles",
    modulo: "GECON",
    titulo: "Roles de GECON",
    preguntas: [
      "qué roles hay en GECON",
      "qué puede hacer la unidad gestora",
      "qué hace el servidor designado",
      "por qué no veo un contrato",
      "tengo dos roles en GECON",
      "dependencias que aprueban",
    ],
    claves: ["rol", "roles", "unidad gestora", "servidor designado", "talento humano", "banco de proyectos", "presupuesto", "tesoreria", "consulta", "jefe de dependencia", "permisos"],
    respuesta:
      "GECON tiene roles de Administrador, Jefe y Personal de Contratación, Jefe de dependencia, Supervisor, Contratista, Unidad Gestora, Servidor designado, Talento Humano, Banco de Proyectos, Presupuesto, Tesorería y Consulta. Cada rol ve solo los expedientes de su alcance (su dependencia, los que supervisa, los que le asignan o donde tiene un paso del flujo). Una persona puede tener varios roles.",
    pasos: [
      "La tabla completa de lo que puede y no puede cada rol está en la Guía de referencia de GECON.",
      "Los roles los asigna el administrador del sistema en la ficha del usuario; la persona también necesita el módulo GECON activo.",
    ],
    enlaces: [{ texto: "Guía de referencia de GECON", href: "/contratacion/ayuda" }],
  },

  // ───────────────────────────── Negocios Verdes ─────────────────────────────
  {
    id: "negocios-verdes",
    modulo: "NEGOCIOS_VERDES",
    titulo: "Registrar y editar un negocio verde",
    preguntas: [
      "cómo registro un negocio verde",
      "editar un negocio verde",
      "subir fotos de un negocio",
      "publicar un negocio en el sitio",
      "agregar productos al negocio",
      "por qué un negocio no sale en el mapa",
    ],
    claves: ["negocios verdes", "negocio", "registrar", "editar", "fotos", "productos", "publicar", "coordenadas", "ficha", "puntaje"],
    respuesta:
      "En «Negocios» se crean y editan los negocios: datos, ubicación, fotos, productos, ficha técnica, puntajes, categorías de búsqueda y clasificación oficial. El Buscador del sitio muestra solo los publicados, y el Visor solo los publicados que tienen coordenadas.",
    pasos: [
      "Abra el panel de Negocios Verdes → «Negocios» y pulse crear, o abra uno existente.",
      "Llene la ficha y marque al menos una categoría de búsqueda.",
      "Escriba las coordenadas para que salga en el Visor (deben caer en los 13 municipios de la jurisdicción).",
      "Guarde. En el Panel, el indicador «Sin coordenadas» le muestra cuáles faltan por ubicar.",
    ],
    enlaces: [{ texto: "Negocios", href: "/negocios-verdes/admin/negocios" }],
    relacionadas: ["nv-categorias-busqueda", "nv-sitio-publico"],
  },
  {
    id: "nv-categorias-busqueda",
    modulo: "NEGOCIOS_VERDES",
    titulo: "Categorías de búsqueda y clasificación oficial",
    preguntas: [
      "qué son las categorías de búsqueda",
      "crear una categoría de búsqueda",
      "diferencia entre categoría de búsqueda y categoría oficial",
      "subcategorías y actividades productivas",
      "un negocio sin categoría",
    ],
    claves: ["categoria", "categorias de busqueda", "categorias oficiales", "subcategoria", "actividad productiva", "clasificacion", "pnnv"],
    respuesta:
      "Cada negocio tiene dos clasificaciones, ambas editables en su ficha: las categorías de búsqueda, que usa el filtro del Buscador, y la clasificación oficial del Programa Nacional de Negocios Verdes (categorías, subcategorías y actividades productivas), que también filtra el Visor. Todo negocio debe tener al menos una categoría de búsqueda; «Otros negocios verdes» sirve de comodín.",
    pasos: [
      "Para editar el catálogo, abra «Categorías de búsqueda» o «Categorías oficiales», «Subcategorías» y «Actividades productivas».",
      "Para cambiar las de un negocio, ábralo en «Negocios» y edite su ficha.",
    ],
    nota: "El catálogo lo editan quienes tienen el perfil de configuración de Negocios Verdes.",
    enlaces: [
      { texto: "Categorías de búsqueda", href: "/negocios-verdes/admin/categorias-busqueda" },
      { texto: "Categorías oficiales", href: "/negocios-verdes/admin/categorias" },
    ],
  },
  {
    id: "nv-sitio-publico",
    modulo: "NEGOCIOS_VERDES",
    titulo: "Buscador y Visor del sitio de Negocios Verdes",
    preguntas: [
      "cómo funciona el buscador de negocios verdes",
      "visor de negocios verdes",
      "geovisor de negocios verdes",
      "filtros del buscador",
      "ver el sitio público",
      "insertar el visor en otra página",
    ],
    claves: ["buscador", "visor", "geovisor", "mapa", "filtros", "sitio", "publico", "tarjetas", "incrustar"],
    respuesta:
      "El Buscador muestra el mapa a la izquierda y las tarjetas de los negocios publicados a la derecha, con tres filtros en listas desplegables: Categoría, Municipio y Reconocimiento. Cada lista cuenta según los otros filtros y oculta las opciones sin resultados; los filtros activos se ven arriba y se quitan con la «x». El Visor de Negocios Verdes muestra en el mapa los publicados con coordenadas.",
    pasos: [
      "Desde el panel, pulse el enlace al sitio público para verlo como la ciudadanía.",
      "Abra «Buscador» o «Visor» en el menú del sitio.",
    ],
    enlaces: [
      { texto: "Sitio de Negocios Verdes", href: "/negocios-verdes" },
      { texto: "Buscador", href: "/negocios-verdes/buscar" },
      { texto: "Visor", href: "/negocios-verdes/geovisor" },
    ],
  },
  {
    id: "nv-noticias",
    modulo: "NEGOCIOS_VERDES",
    titulo: "Publicar noticias de Negocios Verdes",
    preguntas: [
      "cómo publico una noticia",
      "noticias de negocios verdes",
      "editar la información del inicio",
      "quitar una noticia",
    ],
    claves: ["noticia", "noticias", "publicar", "inicio", "programa", "informacion"],
    respuesta:
      "Las noticias se administran en el panel, en «Noticias», y salen en el Inicio del sitio y en su página de noticias. La información del programa (qué son los negocios verdes y sus categorías) está en el Inicio del sitio.",
    pasos: [
      "Abra el panel → «Noticias».",
      "Cree la noticia con título, resumen, texto, imagen y enlace opcional, o edite una existente. Para retirarla del sitio, desmárquela como publicada.",
    ],
    enlaces: [
      { texto: "Noticias (panel)", href: "/negocios-verdes/admin/noticias" },
      { texto: "Noticias en el sitio", href: "/negocios-verdes/noticias" },
    ],
  },
  {
    id: "nv-personas-importar",
    modulo: "NEGOCIOS_VERDES",
    titulo: "Personas, importación y revisión de datos",
    preguntas: [
      "registrar una persona de un negocio",
      "importar negocios desde Excel",
      "exportar los negocios",
      "revisar datos con errores",
      "correos mal escritos en negocios verdes",
    ],
    claves: ["personas", "contacto", "importar", "exportar", "csv", "excel", "revision", "datos", "correo"],
    respuesta:
      "En «Personas» se registran los contactos y se vinculan a sus negocios. La importación y exportación en CSV revisa el archivo antes de cargarlo (todo o solo las filas válidas), y la revisión de datos señala correos mal escritos y coordenadas fuera de los 13 municipios.",
    enlaces: [{ texto: "Personas", href: "/negocios-verdes/admin/personas" }],
  },
  {
    id: "nv-apariencia-usuarios",
    modulo: "NEGOCIOS_VERDES",
    requiere: "NV_CONFIGURAR",
    titulo: "Apariencia del sitio y usuarios del panel",
    preguntas: [
      "cambiar el banner de negocios verdes",
      "cambiar el logo del sitio de negocios verdes",
      "dar acceso al panel de negocios verdes",
      "auditoría de negocios verdes",
    ],
    claves: ["apariencia", "banner", "logo", "usuarios", "acceso", "auditoria", "configuracion"],
    respuesta:
      "«Apariencia» cambia los logos y banners del sitio, y «Usuarios» muestra quién administra el panel. El acceso al panel se da con el perfil de Negocios Verdes en la ficha del usuario del SIC. «Auditoría» registra los cambios hechos en el panel.",
    enlaces: [
      { texto: "Apariencia", href: "/negocios-verdes/admin/apariencia" },
      { texto: "Usuarios", href: "/negocios-verdes/admin/usuarios" },
      { texto: "Auditoría", href: "/negocios-verdes/admin/auditoria" },
    ],
  },

  // ───────────────────────────── Administración ─────────────────────────────
  {
    id: "admin-usuarios-roles",
    modulo: "ADMIN",
    titulo: "Crear usuarios y asignar roles",
    preguntas: [
      "cómo creo un usuario",
      "dar permisos a un funcionario",
      "asignar un rol",
      "desactivar un usuario",
      "habilitar la firma a un usuario",
      "cambiar el cargo de una persona",
    ],
    claves: ["usuario", "crear", "rol", "perfil", "acceso", "desactivar", "firma", "cargo", "denominacion", "modulos"],
    respuesta:
      "Los usuarios se administran en «Usuarios». En la ficha de cada persona se definen sus módulos, roles, alcance por trámite, cargo (denominación del empleo) y si puede firmar.",
    pasos: [
      "Abra Administración → «Usuarios» y busque a la persona (o cree una nueva).",
      "En su ficha marque los módulos, los roles y el alcance de trámites.",
      "Revise el cargo: de él dependen quién envía memorandos y el orden de las firmas. Los reemplazos y encargos de directivos, jefes y coordinadores se registran en «Cargos y encargos», con el acto y el PDF.",
      "Guarde. La persona debe cerrar sesión y volver a entrar.",
    ],
    enlaces: [
      { texto: "Usuarios", href: "/usuarios" },
      { texto: "Cargos y encargos", href: "/usuarios/cargos" },
      { texto: "Roles", href: "/admin/roles" },
    ],
  },
  {
    id: "admin-modulos",
    modulo: "ADMIN",
    titulo: "Mostrar u ocultar módulos",
    preguntas: ["cómo oculto un módulo", "activar un módulo para los funcionarios", "módulo oculto"],
    claves: ["modulo", "ocultar", "mostrar", "visible", "oculto"],
    respuesta:
      "En Administración → «Módulos» se decide qué módulos ven los funcionarios. Un módulo oculto no sale en el menú de nadie, tampoco del administrador; el administrador puede entrar escribiendo su dirección para prepararlo. Las casillas de sitio público (Negocios Verdes, Red de monitoreo, micrositio ambiental y PQRSD) deciden qué ve la ciudadanía.",
    enlaces: [{ texto: "Módulos", href: "/admin/modulos" }],
  },
  {
    id: "admin-consecutivos",
    modulo: "ADMIN",
    titulo: "Consecutivos y numeración",
    preguntas: ["cambiar el consecutivo de memorandos", "numeración de radicados", "reiniciar consecutivo"],
    claves: ["consecutivo", "numeracion", "radicado", "memorando", "sigla"],
    respuesta:
      "En Administración → «Consecutivos» se ve y se fija el siguiente número de expedientes, conceptos técnicos, contratos, radicados y memorandos por oficina (MEMO-<código>), para cada año. «Agregar vigencia» abre otro año.",
    enlaces: [{ texto: "Consecutivos", href: "/admin/consecutivos" }],
  },
  {
    id: "admin-calendario",
    modulo: "ADMIN",
    titulo: "Calendario laboral y días hábiles",
    preguntas: ["registrar un festivo", "días no laborados", "laborar un festivo", "cómo se cuentan los días hábiles", "horario laboral"],
    claves: ["calendario", "festivo", "habiles", "jornada", "horario", "no laborado", "dia habil"],
    respuesta:
      "Los plazos se cuentan en días hábiles según el calendario laboral. Los festivos de ley se descuentan solos. En Administración → «Calendario laboral» se registra la jornada y las excepciones: «Día no laborado» (un hábil que no cuenta) o «Día hábil» (un festivo o fin de semana que sí cuenta). Al registrar una excepción, los vencimientos de las PQRSD y memorandos en curso que incluyen ese día se ajustan solos. Los correos a funcionarios salen solo en días hábiles y dentro de la jornada.",
    enlaces: [{ texto: "Calendario laboral", href: "/admin/calendario-laboral" }],
  },
  {
    id: "admin-asistente",
    modulo: "ADMIN",
    titulo: "Mejorar las respuestas del asistente",
    preguntas: ["preguntas sin respuesta del asistente", "qué preguntan los usuarios", "mejorar el asistente de ayuda"],
    claves: ["asistente", "preguntas", "sin respuesta", "mejorar", "chat"],
    respuesta:
      "Las preguntas que el asistente no supo responder quedan registradas sin datos personales en Administración → «Asistente de ayuda». Con esa lista se agregan o mejoran las guías.",
    enlaces: [{ texto: "Preguntas sin respuesta", href: "/admin/asistente" }],
  },
  // ───────────────────────────── Más guías generales ─────────────────────────────
  {
    id: "buscar-datos-asistente",
    modulo: "GENERAL",
    titulo: "Buscar datos desde este asistente",
    preguntas: [
      "puedes buscar un expediente por cédula",
      "buscar los trámites de una persona",
      "encontrar un contrato por nombre",
      "cómo busco datos en el chat",
      "qué datos puedes buscar",
    ],
    claves: ["buscar", "datos", "cedula", "nit", "nombre", "chat", "asistente", "encontrar"],
    respuesta:
      "Además de explicar, le busco datos del módulo donde está: en Trámites, expedientes y solicitantes; en GECON, contratos y contratistas; en SGDEA, radicados; en Memorandos, memorandos; en SINCA 1.0 y en VITAL, sus solicitudes; en Red de monitoreo, estaciones y puntos. Entre al módulo y escríbame la cédula, el NIT, el número o el nombre, por ejemplo «1098765432» o «busca a María Gómez». Solo le muestro lo que su usuario tiene permiso de ver.",
    nota: "Los números de documento se muestran ocultos salvo los últimos 4 dígitos, y cada búsqueda queda en la auditoría.",
  },
  {
    id: "que-es-sic",
    modulo: "GENERAL",
    titulo: "Qué es el SIC y qué módulos tiene",
    preguntas: [
      "qué es el SIC",
      "para qué sirve esta plataforma",
      "qué módulos hay",
      "qué puedo hacer en el SIC",
      "explicame la plataforma",
    ],
    claves: ["sic", "plataforma", "modulos", "que es", "sirve", "general"],
    respuesta:
      "El SIC CDMB reúne en un solo lugar la gestión de la Corporación: Trámites ambientales 2.0 (expedientes, visitas, conceptos y firmas), VITAL (solicitudes de la ventanilla del Ministerio), SINCA 1.0 (consulta del sistema anterior), SGDEA (correspondencia, expedientes documentales y TRD), Memorandos, GECON (contratación), Negocios Verdes y Red de monitoreo (aire, corrientes e hidrometeorología). En el Dashboard, el menú lateral muestra los módulos que tiene habilitados; al entrar a uno, muestra solo las opciones de ese módulo.",
    nota: "Dentro de un módulo, pregunte «qué hay en cada sección» y le muestro lo que trae cada opción de su menú.",
    relacionadas: ["volver-al-sic", "acceso-modulos", "buscar-datos-asistente"],
  },
  {
    id: "soporte-errores",
    modulo: "GENERAL",
    titulo: "El sistema muestra un error o está lento",
    preguntas: [
      "me sale un error",
      "la página no carga",
      "el sistema está lento",
      "no funciona el botón",
      "a quién reporto una falla",
      "soporte técnico",
      "pantalla en blanco",
    ],
    claves: ["error", "falla", "lento", "no carga", "soporte", "tecnologia", "mesa de ayuda", "bloqueado", "500"],
    respuesta:
      "Primero recargue la página (F5). Si sigue, cierre sesión y vuelva a entrar. Si el problema continúa, repórtelo al área de Tecnología (tecnologia@cdmb.gov.co) con la hora, la pantalla donde estaba y, si puede, una captura: con eso se revisa el registro del servidor.",
    pasos: [
      "Recargue la página o pruebe en otra pestaña.",
      "Cierre sesión y vuelva a entrar.",
      "Si persiste, escriba a Tecnología con hora, pantalla y captura.",
    ],
  },
  {
    id: "sesion",
    modulo: "GENERAL",
    titulo: "Iniciar y cerrar sesión",
    preguntas: [
      "cómo cierro sesión",
      "cómo salgo del sistema",
      "se me cerró la sesión",
      "cómo entro con mi usuario de red",
      "no puedo iniciar sesión",
      "cuenta bloqueada",
    ],
    claves: ["sesion", "salir", "cerrar", "login", "iniciar", "bloqueada", "usuario de red", "directorio activo"],
    respuesta:
      "Se entra con el usuario de red de la CDMB (el mismo del computador) o con el correo y la contraseña del SIC. Para salir use el botón de la puerta, arriba a la derecha. Por seguridad, después de varios intentos fallidos la cuenta se bloquea un rato; si no puede entrar, pídale al administrador que revise su usuario.",
    relacionadas: ["mi-cuenta-contrasena"],
  },
  {
    id: "firma-electronica-validez",
    modulo: "GENERAL",
    titulo: "Validez de la firma electrónica",
    preguntas: [
      "la firma electrónica es válida legalmente",
      "por qué no se usa la rúbrica escaneada",
      "qué datos guarda la firma",
      "firma digital o electrónica",
    ],
    claves: ["firma electronica", "validez", "ley 527", "rubrica", "legal", "hash", "sello"],
    respuesta:
      "La firma del SIC es firma electrónica (Ley 527 de 1999 y Decreto 2364 de 2012): al firmar se confirma la identidad y se guardan la huella del documento (hash SHA-256), la fecha y hora, la IP y el navegador, con sello de tiempo. No se usa imagen de rúbrica; el documento lleva un sello de texto y un QR que cualquiera puede validar.",
    relacionadas: ["validar-firma"],
  },
  {
    id: "dias-habiles",
    modulo: "GENERAL",
    titulo: "Cómo se cuentan los plazos",
    preguntas: [
      "los plazos son en días hábiles",
      "cómo se cuenta el vencimiento",
      "qué significa el semáforo de vencimiento",
      "cuándo vence una PQRSD",
    ],
    claves: ["plazo", "habiles", "vence", "vencimiento", "semaforo", "termino", "dias"],
    respuesta:
      "Los plazos del SIC se cuentan en días hábiles según el calendario laboral de la CDMB (sin fines de semana ni festivos registrados). En el SGDEA, la columna «Vence» muestra un semáforo con el término de ley de la PQRSD.",
    relacionadas: ["admin-calendario"],
  },
  {
    id: "datos-personales",
    modulo: "GENERAL",
    titulo: "Tratamiento de datos personales",
    preguntas: ["aviso de tratamiento de datos", "política de datos personales", "qué hace el SIC con mis datos", "habeas data"],
    claves: ["datos personales", "habeas data", "tratamiento", "privacidad", "ley 1581", "aviso"],
    respuesta:
      "Al entrar por primera vez el SIC le pide aceptar el aviso de tratamiento de datos personales (Ley 1581 de 2012). Los datos se usan solo para la gestión de la CDMB, cada consulta y cambio importante queda en la auditoría y los documentos de los usuarios se guardan en el almacenamiento institucional.",
  },
  {
    id: "pqrsd",
    modulo: "SGDEA",
    titulo: "PQRSD: peticiones, quejas y reclamos",
    preguntas: [
      "dónde llegan las PQRSD",
      "cómo radica el ciudadano una petición",
      "responder una queja",
      "término para responder un derecho de petición",
      "consultar una PQRSD",
    ],
    claves: ["pqrsd", "peticion", "queja", "reclamo", "sugerencia", "denuncia", "derecho de peticion"],
    respuesta:
      "El ciudadano radica su PQRSD en el formulario público «PQRSD» y la consulta con su número. Le llega al SGDEA como correspondencia recibida, con el semáforo del término de ley en la columna «Vence». Se reparte a la dependencia y se responde desde el mismo radicado.",
    pasos: [
      "Abra SGDEA → Ventanilla única → «PQRSD recibidas» (o la pestaña «PQRSD» de la bandeja de radicados).",
      "Abra la PQRSD y revise el plazo.",
      "Responda desde el radicado para que la respuesta quede enlazada.",
    ],
    enlaces: [
      { texto: "PQRSD recibidas", href: "/correspondencia?pqrsd=si" },
      { texto: "Formulario público PQRSD", href: "/pqrsd", modulo: "GENERAL" },
    ],
  },
  {
    id: "sgdea-terceros-plantillas",
    modulo: "SGDEA",
    titulo: "Terceros y plantillas del SGDEA",
    preguntas: ["registrar un tercero", "directorio de remitentes", "plantillas de oficios", "crear una plantilla de comunicación"],
    claves: ["terceros", "remitente", "destinatario", "plantilla", "directorio"],
    respuesta:
      "En SGDEA → Configuración → «Terceros» se registran las personas y entidades que envían o reciben correspondencia, y en «Plantillas» los modelos de oficios y respuestas que se usan al radicar.",
    enlaces: [
      { texto: "Terceros", href: "/correspondencia/terceros" },
      { texto: "Plantillas", href: "/correspondencia/plantillas" },
    ],
  },
  {
    id: "sgdea-prestamo-disposicion",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Préstamo y disposición final de expedientes",
    preguntas: ["prestar un expediente", "devolver un expediente prestado", "eliminar documentos que cumplieron su tiempo", "transferencia documental"],
    claves: ["prestamo", "prestar", "devolver", "disposicion", "transferencia", "eliminacion", "retencion"],
    respuesta:
      "Desde la ficha de un expediente documental se registra el préstamo y su devolución. Archivo central → «Transferencias» y «Disposición final» listan los expedientes que cumplieron su tiempo de retención según la TRD, para conservarlos, transferirlos o eliminarlos con su acta.",
    enlaces: [
      { texto: "Expedientes electrónicos", href: "/correspondencia/expedientes" },
      { texto: "Archivo central", href: "/correspondencia/disposicion" },
    ],
  },
  {
    id: "archivo-fisico-donde-esta",
    modulo: "SGDEA",
    titulo: "Saber dónde está un expediente en papel",
    preguntas: [
      "dónde está un expediente físico",
      "en qué caja está el expediente",
      "buscar un expediente en el archivo físico",
      "ubicación de un expediente en papel",
      "localizar una carpeta del archivo",
      "en qué estante está",
    ],
    claves: ["donde esta", "ubicacion", "caja", "estante", "armario", "fisico", "papel", "localizar", "deposito"],
    respuesta:
      "En «Archivo físico» el buscador «¿Dónde está un expediente?» responde con el camino completo: sede, depósito, armario, estante y caja. Si el expediente ya se digitalizó, dice cuándo se dio de baja su parte física.",
    pasos: [
      "Abra Archivo físico → «Armario y cajas».",
      "En «¿Dónde está un expediente?» escriba el número o parte del asunto y pulse «Buscar».",
      "Pulse el lugar que aparece para abrir la caja y ver su contenido.",
    ],
    enlaces: [
      { texto: "Armario y cajas", href: "/correspondencia/archivo-fisico" },
      { texto: "Expedientes físicos", href: "/correspondencia/archivo-fisico/expedientes" },
    ],
    relacionadas: ["archivo-fisico-ubicar", "archivo-fisico-digitalizar"],
  },
  {
    id: "archivo-fisico-armar",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Armar el armario: sedes, estantes y cajas",
    preguntas: [
      "cómo creo un armario",
      "crear estantes y cajas",
      "armar el archivo físico",
      "agregar una caja nueva",
      "crear varias cajas de una vez",
      "organizar el depósito del archivo",
    ],
    claves: ["armario", "estante", "caja", "carpeta", "sede", "deposito", "crear", "agregar", "lote", "numeracion"],
    respuesta:
      "El archivo físico se arma de lo grande a lo pequeño: sede o depósito, armarios, estantes, cajas y carpetas. «Armar el armario» crea de una vez sus estantes y cajas con numeración continua. Una caja se crea siempre indicando en qué armario o estante va.",
    pasos: [
      "Abra Archivo físico → «Armario y cajas» y cree la sede o el depósito con «Agregar».",
      "Entre al depósito y agregue los armarios; en cada armario use «Armar el armario» (por ejemplo, 5 estantes con 4 cajas cada uno).",
      "Para más cajas, use «Agregar cajas» eligiendo el estante; para pasar una caja a otro estante, arrástrela desde «Por colocar» o entre estantes.",
      "Para cambiar un nombre o quitar un lugar vacío, use «Estructura del archivo» (administrador).",
    ],
    enlaces: [{ texto: "Armario y cajas", href: "/correspondencia/archivo-fisico" }],
    relacionadas: ["archivo-fisico-ubicar", "archivo-fisico-rotulo"],
  },
  {
    id: "archivo-fisico-ubicar",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Guardar expedientes en una caja",
    preguntas: [
      "cómo asigno un expediente a una caja",
      "poner un expediente en una caja",
      "meter expedientes en una caja",
      "mover un expediente a otra caja",
      "sacar un expediente de la caja",
      "ubicar un expediente en el archivo",
    ],
    claves: ["asignar", "caja", "ubicar", "guardar", "mover", "sacar", "expediente", "carpeta", "estante"],
    respuesta:
      "Abra la caja y use el panel «Guardar expedientes en este lugar»: busque por número o asunto, marque los expedientes que puso en la caja y guárdelos. Si estaban en otro lugar, se mueven a esta caja.",
    pasos: [
      "Abra Archivo físico → «Armario y cajas» y entre a la caja (sede → depósito → armario → estante → caja).",
      "En «Guardar expedientes en este lugar» escriba el número o el asunto; marque los que correspondan.",
      "Si quiere, escriba un detalle como «carpeta 4» o «tomo 2» y pulse «Guardar».",
      "Para sacar un expediente, use «Sacar de aquí» en la tabla de la caja.",
    ],
    enlaces: [{ texto: "Armario y cajas", href: "/correspondencia/archivo-fisico" }],
    relacionadas: ["archivo-fisico-abrir", "archivo-fisico-rotulo"],
  },
  {
    id: "archivo-fisico-abrir",
    modulo: "SGDEA",
    titulo: "Registrar un expediente que solo existe en papel",
    preguntas: [
      "cómo registro un expediente físico",
      "abrir un expediente que está en papel",
      "expediente que no está digitalizado",
      "pasar un expediente antiguo al sistema",
      "expediente híbrido",
      "inventariar carpetas en papel",
    ],
    claves: ["fisico", "papel", "hibrido", "no digitalizado", "antiguo", "inventario", "abrir", "registrar", "soporte"],
    respuesta:
      "Con «Crear expediente físico» se registra un expediente que existe en papel: asunto, dependencia, serie y subserie de la TRD, el número que ya lleva rotulado, la fecha de apertura, el soporte, los folios y la caja donde se guarda. Después se le pueden subir las copias digitales.",
    pasos: [
      "Abra Archivo físico → «Crear expediente físico».",
      "Escriba el asunto, elija la dependencia y la serie/subserie de la TRD.",
      "Si el expediente ya tiene un número rotulado, escríbalo; si no, el sistema le asigna uno.",
      "Indique la fecha de apertura, el soporte, los folios y la caja, y pulse «Crear expediente físico».",
    ],
    enlaces: [
      { texto: "Crear expediente físico", href: "/correspondencia/archivo-fisico/expedientes/nuevo" },
      { texto: "Expedientes físicos", href: "/correspondencia/archivo-fisico/expedientes" },
    ],
    relacionadas: ["archivo-fisico-digitalizar"],
  },
  {
    id: "archivo-fisico-digitalizar",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Digitalizar un expediente y dar de baja el físico",
    preguntas: [
      "cómo paso un expediente físico a digital",
      "dar de baja la caja",
      "ya digitalicé el expediente",
      "dar de baja un expediente físico",
      "desaparecer la caja física",
      "retirar el papel después de escanear",
    ],
    claves: ["digitalizar", "digitalizado", "baja", "caja", "fisico", "escanear", "escaneado", "retirar", "papel"],
    respuesta:
      "Se sube al expediente la copia escaneada de sus documentos y, en la caja, se marca «Digitalizado: dar de baja el físico». El expediente deja de tener lugar en el archivo y queda constancia de quién, cuándo y dónde estaba. Cuando la caja queda vacía, se da de baja y desaparece del armario.",
    pasos: [
      "Abra el expediente (desde la tabla de la caja) y suba las copias digitalizadas de sus documentos.",
      "Vuelva a la caja y, en la fila del expediente, abra «Digitalizado: dar de baja el físico».",
      "Marque que todo el contenido quedó digitalizado y confirme.",
      "Cuando la caja no tenga expedientes, pulse «Dar de baja la caja».",
    ],
    nota: "La baja exige al menos una copia digital en el expediente. El índice firmado del expediente no cambia.",
    enlaces: [{ texto: "Armario y cajas", href: "/correspondencia/archivo-fisico" }],
  },
  {
    id: "archivo-fisico-rotulo",
    modulo: "SGDEA",
    titulo: "Imprimir el rótulo de una caja",
    preguntas: [
      "imprimir el rótulo de la caja",
      "etiqueta de una caja de archivo",
      "sticker de la TRD en la caja",
      "rótulos de todas las cajas",
      "código QR de la caja",
    ],
    claves: ["rotulo", "etiqueta", "sticker", "caja", "imprimir", "qr", "codigo de barras", "trd"],
    respuesta:
      "Cada caja tiene un rótulo que se arma solo con lo que contiene: las series y subseries de la TRD con su color, las fechas extremas, los folios, un código de barras y un QR que lleva a la pantalla de la caja.",
    pasos: [
      "Abra la caja y pulse «Imprimir rótulo».",
      "Para imprimir los de todo un estante o armario, ábralo y pulse «Rótulos de todas las cajas».",
    ],
    enlaces: [{ texto: "Armario y cajas", href: "/correspondencia/archivo-fisico" }],
  },
  {
    id: "sgdea-captura-correo",
    modulo: "SGDEA",
    requiere: "SGDEA_RADICAR",
    titulo: "Radicar un correo electrónico",
    preguntas: [
      "cómo radico un correo",
      "pasar un correo a correspondencia",
      "radicar un mensaje de correo electrónico",
      "cargar un archivo eml",
      "radicar correos automáticamente",
      "carpeta radicar recibidos",
    ],
    claves: ["correo", "email", "eml", "mensaje", "radicar", "buzon", "carpeta", "captura", "adjuntos"],
    respuesta:
      "En Ventanilla única → «Radicación por correo» se cargan mensajes (.eml, hasta 20 a la vez) y cada uno se radica con sus adjuntos como un solo documento. Si la entidad tiene un buzón conectado en Administración → «Cuentas de correo» (el sistema crea las carpetas solo), basta con dejar el correo en la carpeta «Radicar recibidos» o «Radicar enviados» y el sistema lo radica solo.",
    pasos: [
      "Abra Ventanilla única → «Radicación por correo».",
      "Cargue los archivos .eml de los mensajes y pulse el botón para radicarlos.",
      "O, en el correo, mueva el mensaje a la carpeta «Radicar recibidos» (o «Radicar enviados») y espere unos minutos: pasará a «Radicados».",
    ],
    nota: "El mismo mensaje no se radica dos veces.",
    enlaces: [{ texto: "Radicación por correo", href: "/correspondencia/captura-correo" }],
  },
  {
    id: "sgdea-formatos-preservacion",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Copias de preservación en PDF/A",
    preguntas: [
      "qué es pdf/a",
      "cómo convierto un documento a pdf/a",
      "formato de preservación a largo plazo",
      "dónde veo las copias pdf/a",
      "la conversión a pdf/a falla",
      "descargar la copia de preservación de un documento",
    ],
    claves: ["pdfa", "pdf/a", "preservacion", "conversion", "convertir", "formato", "largo", "plazo", "copia", "ghostscript", "libreoffice"],
    respuesta:
      "El sistema genera solo una copia en PDF/A, el formato estándar de preservación a largo plazo, de cada PDF, imagen y documento de Word o Excel de los radicados y expedientes. El original no se modifica; la copia se guarda aparte con su propia huella. Todo se ve en Administración → «Formatos de preservación».",
    pasos: [
      "Abra Administración → «Formatos de preservación».",
      "Revise el estado de las herramientas, los pendientes, las copias generadas y los errores.",
      "Pulse «Convertir ahora» para procesar los pendientes en ese momento, o «Reintentar» para volver a intentar los que fallaron.",
      "En la lista de documentos procesados, pulse «Descargar» para obtener la copia PDF/A de un documento.",
    ],
    nota: "El administrador del sistema puede elegir PDF/A-1b o PDF/A-2b, el tamaño máximo por documento y si se convierten imágenes y documentos de Word y Excel. Si la pantalla indica que falta una herramienta, avise a soporte técnico.",
    enlaces: [{ texto: "Formatos de preservación", href: "/correspondencia/formatos-preservacion" }],
  },
  {
    id: "sgdea-interoperabilidad",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Publicar expedientes con OAI-PMH y CMIS",
    preguntas: [
      "qué es oai-pmh",
      "cómo cosechan los metadatos de los expedientes otros sistemas",
      "dirección del servicio cmis",
      "interoperabilidad con otros sistemas",
      "cómo conecto un portal o un archivo histórico con el sgdea",
    ],
    claves: ["oai", "pmh", "cmis", "interoperabilidad", "cosecha", "cosechar", "dublin", "core", "metadatos", "publicar", "portal", "estandar"],
    respuesta:
      "El sistema publica los metadatos de los expedientes de acceso público con dos estándares abiertos de solo lectura: OAI-PMH 2.0 (cosecha en Dublin Core) y CMIS 1.1 (carpetas y documentos). Las direcciones y los enlaces de prueba están en Administración → «Interoperabilidad».",
    pasos: [
      "Abra Administración → «Interoperabilidad».",
      "Copie la dirección de cosecha OAI-PMH o la del servicio CMIS y entréguela a quien administra el otro sistema.",
      "Use los enlaces de ejemplo para comprobar que responden.",
    ],
    nota: "Solo se publican expedientes de acceso público. El contenido de los documentos exige iniciar sesión con permiso sobre el archivo.",
    enlaces: [{ texto: "Interoperabilidad", href: "/correspondencia/interoperabilidad" }],
  },
  {
    id: "sgdea-exportar-expediente",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Exportar un expediente completo",
    preguntas: [
      "cómo exporto un expediente completo",
      "descargar el expediente con sus documentos en un zip",
      "migrar un expediente a otro sistema",
      "qué reglas se aplican al exportar un expediente",
      "exportar con referencias cruzadas",
    ],
    claves: ["exportar", "exportacion", "migrar", "migracion", "paquete", "zip", "completo", "referencias", "cruzadas", "reglas", "informe", "transferir"],
    respuesta:
      "En la ficha del expediente, «Exportar paquete completo (ZIP)» descarga los documentos, las comunicaciones y las comunicaciones a las que se refieren, con un índice (JSON y CSV), la verificación de la huella de cada archivo y un informe de las reglas aplicadas. También se hace en Administración → «Exportación y migración».",
    pasos: [
      "Abra el expediente y pulse «Exportar paquete completo (ZIP)», o vaya a Administración → «Exportación y migración» y escriba el número.",
      "Descomprima el ZIP: indice.json e indice.csv describen cada archivo; informe-reglas.txt indica las reglas aplicadas y su resultado.",
      "En «Exportación y migración» consulte el catálogo de reglas y las últimas exportaciones.",
    ],
    nota: "Los archivos se entregan sin modificar. Los memorandos no se incluyen y los documentos retirados solo se listan. Cada exportación queda en la bitácora.",
    enlaces: [{ texto: "Exportación y migración", href: "/correspondencia/exportacion" }],
  },
  {
    id: "sgdea-escaneres",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Conectar un escáner de red y digitalizar",
    preguntas: [
      "cómo conecto un escáner al sgdea",
      "escanear a carpeta",
      "agregar un multifuncional ricoh",
      "qué es la hoja de digitalización",
      "bandeja de digitalización",
      "un documento escaneado quedó sin asignar",
    ],
    claves: ["escaner", "escanear", "multifuncional", "carpeta", "digitalizacion", "digitalizar", "bandeja", "rotulo", "hoja", "smb", "ricoh"],
    respuesta:
      "En Administración → «Escáneres» se agrega el equipo (nombre, dirección de red y responsable). El sistema crea solo la carpeta, el usuario de red y el recurso compartido, y muestra la ruta, el usuario y la contraseña para escribirlos una vez en el escáner; hay una guía por marca. Lo escaneado se asigna al radicado o expediente por el código de barras del rótulo o de la hoja de digitalización; lo que no trae código queda en Ventanilla única → «Bandeja de digitalización».",
    pasos: [
      "Abra Administración → «Escáneres» y agregue el equipo.",
      "Escriba en el escáner (escanear a carpeta, SMB) la ruta, el usuario y la contraseña que muestra la pantalla.",
      "Escanee el documento con el rótulo del radicado adherido, o precedido de la hoja de digitalización.",
      "Lo que no se asigne solo, abra Ventanilla única → «Bandeja de digitalización» y asígnelo escribiendo el número, o descártelo con motivo.",
    ],
    nota: "El sistema revisa las carpetas cada 10 minutos. Si el escáner no logra enviar, revise la dirección de red del equipo en la pantalla.",
    enlaces: [{ texto: "Escáneres", href: "/correspondencia/escaneres" }],
  },
  {
    id: "sgdea-reconocimiento-texto",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Reconocimiento de texto (OCR) de documentos escaneados",
    preguntas: [
      "qué es el ocr",
      "por qué no encuentra el texto de un pdf escaneado",
      "reconocimiento de texto de los documentos escaneados",
      "procesar ahora el ocr",
      "el ocr no funciona",
    ],
    claves: ["ocr", "reconocimiento", "texto", "escaneado", "imagen", "tesseract", "busqueda", "contenido", "idioma"],
    respuesta:
      "Los PDF escaneados y las imágenes pasan por reconocimiento óptico de caracteres en el propio servidor, al cargarlos y cada 10 minutos para los pendientes. El texto queda en la búsqueda por contenido y el archivo original no cambia. Todo se ve en Administración → «Reconocimiento de texto (OCR)».",
    pasos: [
      "Abra Administración → «Reconocimiento de texto (OCR)».",
      "Revise el estado del motor, los pendientes y el resultado de cada documento.",
      "Pulse «Procesar ahora» para no esperar la revisión programada, o «Reintentar» con los que tuvieron error.",
    ],
    nota: "El administrador del sistema puede cambiar los idiomas y el máximo de páginas por documento. Si el motor aparece como no disponible, avise a soporte técnico.",
    enlaces: [{ texto: "Reconocimiento de texto", href: "/correspondencia/reconocimiento-texto" }],
  },
  {
    id: "sgdea-almacenamiento",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Vigilar el espacio de almacenamiento",
    preguntas: [
      "cuánto espacio ocupa el sgdea",
      "cómo veo el espacio del servidor",
      "aviso de poco espacio en el almacenamiento",
      "cambiar la capacidad asignada del almacenamiento",
      "espacio del nas",
    ],
    claves: ["almacenamiento", "espacio", "servidor", "capacidad", "nas", "disco", "ocupado", "libre", "umbral", "aviso"],
    respuesta:
      "En Administración → «Almacenamiento» se ve lo que ocupan los documentos del sistema en el servidor y en la unidad de documentos, frente a la capacidad asignada, con avisos por correo al cruzar los umbrales. Las rutas y la capacidad se editan en la misma pantalla.",
    pasos: [
      "Abra Administración → «Almacenamiento».",
      "Revise lo ocupado, lo libre y el porcentaje de cada unidad.",
      "Si hace falta, edite la ruta o la capacidad asignada y guarde.",
    ],
    nota: "En una unidad compartida con otros sistemas solo se cuenta lo que ocupa la carpeta de documentos del sistema.",
    enlaces: [{ texto: "Almacenamiento", href: "/correspondencia/almacenamiento" }],
  },
  {
    id: "sgdea-complementos",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Activar o desactivar complementos",
    preguntas: [
      "cómo activo o desactivo el ocr",
      "dónde se activan los complementos",
      "desactivar la conversión a pdf/a",
      "qué herramientas tiene instaladas el sgdea",
      "plugins del sgdea",
    ],
    claves: ["complemento", "complementos", "plugin", "plugins", "activar", "desactivar", "herramienta", "instalada", "ocr"],
    respuesta:
      "En Administración → «Complementos» se ven las herramientas del servidor (reconocimiento de texto, conversión a PDF/A, digitalización, correo e interoperabilidad) con su estado. El administrador del sistema activa o desactiva cada uno con un botón; el cambio queda en la bitácora. Debajo se define, por serie, si la disposición final vencida se ejecuta automáticamente (por defecto es manual).",
    pasos: [
      "Abra Administración → «Complementos».",
      "Revise el estado de cada complemento: activo, inactivo o herramienta no instalada.",
      "Pulse «Activar» o «Desactivar»; para cambiar su configuración, «Configurar».",
    ],
    nota: "Un complemento desactivado conserva su configuración y sus resultados; solo deja de procesar documentos nuevos. Si dice «herramienta no instalada», avise a soporte técnico.",
    enlaces: [{ texto: "Complementos", href: "/correspondencia/complementos" }],
  },
  {
    id: "sgdea-tomos",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Tomos de un expediente",
    preguntas: [
      "cómo se dividen los expedientes en tomos",
      "qué es el tomo 2 de 3",
      "máximo de folios por tomo",
      "cuántos folios tiene un tomo",
    ],
    claves: ["tomo", "tomos", "folios", "maximo", "carpeta", "dividir", "expediente"],
    respuesta:
      "Cada serie define un máximo de folios por tomo. El sistema reparte los documentos del expediente en tomos en el orden del índice, sin partir ningún documento, y la ficha muestra el resumen («3 tomos») y la etiqueta «Tomo 2 de 3» en cada documento. El inventario (FUID) y el paquete de exportación usan el mismo reparto.",
    pasos: [
      "Abra el expediente: si tiene más de un tomo, la lista de documentos lo indica arriba.",
      "Para cambiar el máximo, abra «Configuración de la serie» en la ficha y edite «Máx. folios por tomo».",
    ],
    nota: "Sin máximo, el expediente es un solo tomo. La foliación es continua en todo el expediente.",
  },
  {
    id: "sgdea-clasificacion-adicional",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Clasificar un documento en otra subserie",
    preguntas: [
      "cómo clasifico un documento en dos series",
      "un documento en varias subseries",
      "clasificación adicional de una comunicación",
      "referenciar un radicado en otra serie sin duplicar",
    ],
    claves: ["clasificación", "adicional", "varias", "subseries", "serie", "referencia", "duplicar", "duplicarse"],
    respuesta:
      "En la ficha de la comunicación, la tarjeta «Clasificaciones adicionales» permite referenciarla en otras subseries sin copiar el documento. La clasificación principal sigue rigiendo la retención y la disposición final.",
    pasos: [
      "Abra la ficha de la comunicación.",
      "En «Clasificaciones adicionales» despliegue «Agregar clasificación adicional».",
      "Elija la subserie, escriba el motivo y pulse «Agregar». Para retirarla, «Quitar».",
    ],
    nota: "Cada alta o baja queda en la bitácora.",
  },
  {
    id: "sgdea-buzon-correo",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Conectar un buzón de correo para radicar",
    preguntas: [
      "cómo conecto un buzón de correo",
      "cuentas de correo gestionadas",
      "la revisión automática de correo no funciona",
      "crear la carpeta radicar recibidos",
      "agregar una cuenta de correo para radicar",
      "ventanilla de correo",
    ],
    claves: ["buzon", "cuenta", "correo", "conectar", "preparar", "carpeta", "revision", "automatica", "gestionada", "permiso"],
    respuesta:
      "En Administración → «Cuentas de correo» se registra la dirección del buzón con «Conectar buzón»: el sistema comprueba el acceso y crea en el correo las carpetas «Radicar recibidos» (y «Radicar enviados») con su subcarpeta «Radicados». La tabla de buzones muestra el estado de cada revisión y la parte superior indica si el correo institucional está conectado y si la revisión programada está al día.",
    pasos: [
      "Abra Administración → «Cuentas de correo».",
      "Registre la dirección del buzón, elija si se radica lo recibido, lo enviado o ambos, y pulse «Conectar buzón».",
      "Si aparece el aviso del permiso «Mail.ReadWrite», pida a quien administra Microsoft 365 que lo conceda a la aplicación de correo y pulse «Verificar buzón».",
      "Para probar, deje un correo en «Radicar recibidos» y pulse «Revisar ahora».",
    ],
    nota: "La revisión corre sola cada 10 minutos. Si el estado de la revisión programada indica que pasaron más de 30 minutos desde la última, avise a soporte técnico.",
    enlaces: [{ texto: "Cuentas de correo", href: "/correspondencia/cuentas-correo" }],
  },
  {
    id: "sgdea-matriz-manual",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Matriz de cumplimiento y manual de demostración",
    preguntas: [
      "dónde está la matriz moreq",
      "cumplimiento de requisitos del sgdea",
      "manual de demostración del sgdea",
      "cómo demuestro el sistema",
      "ver la evidencia de un requisito",
    ],
    claves: ["matriz", "moreq", "cumplimiento", "requisito", "manual", "demostracion", "evidencia", "porcentaje"],
    respuesta:
      "En Administración → «Cumplimiento MoReq» se ven los requisitos con su estado y la evidencia de cada uno, y en «Manual de demostración» se recorren las funciones con ejemplos y los pasos para mostrarlas.",
    enlaces: [
      { texto: "Matriz de cumplimiento MoReq", href: "/correspondencia/matriz-moreq" },
      { texto: "Manual de demostración", href: "/correspondencia/manual-demostracion" },
    ],
  },
  {
    id: "sgdea-copias-indicadores",
    modulo: "SGDEA",
    requiere: "SGDEA_ARCHIVO",
    titulo: "Copias de seguridad e indicadores de servicio",
    preguntas: [
      "cómo hago una copia de seguridad del SGDEA",
      "ver las copias de seguridad",
      "disponibilidad del sistema",
      "indicadores de servicio",
      "cuánto tarda en restaurar",
      "medir los tiempos de búsqueda",
    ],
    claves: ["copia", "seguridad", "respaldo", "indicadores", "disponibilidad", "restauracion", "recuperacion", "tiempos", "servicio"],
    respuesta:
      "En Administración → «Copias de seguridad» se ve la copia diaria, su comprobación de integridad y el historial, y se puede generar una en el momento. «Indicadores de servicio» muestra la disponibilidad, la última copia y prueba de restauración con su tiempo, y permite medir los tiempos de búsqueda con «Medir tiempos ahora».",
    enlaces: [
      { texto: "Copias de seguridad", href: "/correspondencia/copias-seguridad" },
      { texto: "Indicadores de servicio", href: "/correspondencia/indicadores-servicio" },
    ],
  },
  {
    id: "flujos-trabajo",
    modulo: "SGDEA",
    titulo: "Flujos de trabajo",
    preguntas: ["qué son los flujos de trabajo", "pasos de flujo a mi cargo", "crear un flujo de trabajo", "diseñar un proceso"],
    claves: ["flujo", "flujos", "bpmn", "pasos", "proceso", "a mi cargo"],
    respuesta:
      "Los flujos de trabajo modelan un proceso por pasos con responsables y tiempos. Los pasos que le corresponden a usted aparecen en SGDEA → Correspondencia → «Mis tareas de flujo»; los administradores los diseñan en Administración → Flujos de trabajo de cada módulo.",
    enlaces: [{ texto: "Mis tareas de flujo", href: "/correspondencia/flujos-a-cargo" }],
  },
  {
    id: "planeador-buzon",
    modulo: "TRAMITES",
    titulo: "Buzón de visitas del Planeador",
    preguntas: ["avisos de visitas", "me asignaron a una visita", "visitas sin registrar", "buzón de visitas"],
    claves: ["buzon", "visitas", "avisos", "planeador", "sin registrar", "reprogramada"],
    respuesta:
      "El Buzón de visitas reúne los avisos del Planeador: visita programada, reprogramada o cancelada, su inclusión en un equipo, visitas sin programar o sin registrar y conceptos firmados o rechazados.",
    enlaces: [{ texto: "Buzón de visitas", href: "/planeador/buzon" }],
  },
  {
    id: "estados-expediente",
    modulo: "TRAMITES",
    titulo: "Estados del expediente de trámite",
    preguntas: ["qué significa cada estado", "estado del trámite", "qué es finalizado", "expediente aprobado o negado"],
    claves: ["estado", "estados", "finalizado", "aprobado", "negado", "en tramite", "archivado"],
    respuesta:
      "El expediente avanza por los pasos del procedimiento. Aprobado o Negado se registran en el paso de decisión y no cierran el trámite antes de notificar; «Finalizado» es el estado final con su fecha de cierre. Después se cierra como expediente digital de solo lectura.",
    relacionadas: ["tramite-avanzar-paso", "tramite-finalizar"],
  },
  {
    id: "flujos-tramites",
    modulo: "TRAMITES",
    titulo: "Procedimientos y flujos de los trámites",
    preguntas: ["ver los pasos de un trámite", "requisitos de un trámite", "cuánto se demora un trámite", "flujograma del procedimiento"],
    claves: ["requisitos", "pasos", "procedimiento", "flujograma", "tiempos", "catalogo", "suit"],
    respuesta:
      "En el Catálogo de trámites, cada trámite muestra su procedimiento (M-DA-PRxx): pasos, responsables, requisitos documentales, tiempos y el flujograma.",
    enlaces: [{ texto: "Catálogo de trámites", href: "/tramites" }],
    relacionadas: ["tramite-plazos", "concesion-aguas-pasos", "ocupacion-cauces-pasos"],
  },
  {
    id: "gecon-contratista-mis-contratos",
    modulo: "GECON",
    titulo: "Soy contratista: ver mi contrato",
    preguntas: ["soy contratista dónde veo mi contrato", "mis contratos", "qué documentos me faltan", "cuándo puedo radicar mi informe"],
    claves: ["contratista", "mi contrato", "mis contratos", "faltan", "informe", "avance"],
    respuesta:
      "Como contratista ve sus contratos desde la etapa Contractual (también los terminados, con el filtro «Terminados»). En el Panel de GECON aparece el avance del plazo, los informes por mes y el siguiente paso. El rol Contratista se puede tener junto con otros roles, pero en su propio contrato usted solo actúa como contratista.",
    pasos: [
      "Abra GECON → «Expedientes contractuales».",
      "Entre a su contrato. En prestación de servicios, abra «Pago mensual: informe de cada mes» y elija el mes.",
      "Cargue sus documentos, firme su informe de cumplimiento y envíelo al supervisor.",
    ],
    nota: "Antes del contrato, como oferente, usted carga y firma su propuesta en «Mi propuesta».",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-informe-mes", "gecon-propuesta-oferente"],
  },
  {
    id: "gecon-supervisor",
    modulo: "GECON",
    titulo: "Soy supervisor de un contrato",
    preguntas: ["soy supervisor qué debo hacer", "contratos que superviso", "asignar firmantes como supervisor", "designar supervisor"],
    claves: ["supervisor", "interventor", "supervision", "designacion", "superviso"],
    respuesta:
      "El supervisor ve todas las etapas de los contratos que supervisa, carga y edita documentos (queda registro), asigna los firmantes a lo que carga el contratista y tiene su tablero de contratos. La designación de supervisor se carga en la etapa Contractual.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
    relacionadas: ["gecon-firmar"],
  },
  {
    id: "gecon-catalogo-cuantias",
    modulo: "GECON",
    requiere: "GECON_CATALOGO",
    titulo: "Catálogo de requisitos y topes de cuantía",
    preguntas: ["qué documentos pide cada modalidad", "catálogo de requisitos", "topes de cuantía", "menor cuantía del año"],
    claves: ["catalogo", "requisitos", "cuantia", "topes", "minima", "menor", "modalidad"],
    respuesta:
      "El catálogo de documentos por modalidad y tipo de contrato sale del Manual A-BS-MA01 y se administra en GECON → Configuración → Reglas del proceso → «Catálogo de requisitos». La menor cuantía de cada año se registra en «Topes de cuantía» (la mínima es el 10 %).",
    enlaces: [
      { texto: "Catálogo de requisitos", href: "/contratacion/catalogo" },
      { texto: "Topes de cuantía", href: "/contratacion/cuantias" },
    ],
  },
  {
    id: "gecon-modificaciones",
    modulo: "GECON",
    titulo: "Prórrogas, adiciones y suspensiones",
    preguntas: ["cargar una prórroga", "adición al contrato", "suspender un contrato", "acta de reinicio", "cesión del contrato"],
    claves: ["prorroga", "adicion", "suspension", "reinicio", "cesion", "modificacion", "otrosi"],
    respuesta:
      "Las actas de adición, prórroga, modificación, suspensión y reinicio, cesión y terminación anticipada se cargan en la etapa Contractual como cualquier documento del catálogo, con el CDP y el RP de la adición si la hay. El plazo y el valor vigentes llegan de SECOP II. Para una suspensión se puede crear un espacio eventual con nombre propio.",
    enlaces: [{ texto: "Expedientes contractuales", href: "/contratacion/expedientes" }],
  },
  {
    id: "vital-dashboard",
    modulo: "VITAL",
    titulo: "Estadísticas de VITAL",
    preguntas: ["cuántas solicitudes llegaron por VITAL", "dashboard de VITAL", "estadísticas de ventanilla"],
    claves: ["dashboard", "estadisticas", "vital", "cuantas", "indicadores"],
    respuesta: "El Dashboard de VITAL muestra cuántas solicitudes llegaron por periodo, por trámite y cuántas se convirtieron en trámite.",
    enlaces: [{ texto: "Dashboard de VITAL", href: "/vital/dashboard" }],
  },
  {
    id: "sinca-dashboard",
    modulo: "SINCA",
    titulo: "Estadísticas del histórico de SINCA",
    preguntas: ["dashboard de SINCA", "cuántas solicitudes hay en el histórico", "estadísticas del histórico"],
    claves: ["dashboard", "estadisticas", "sinca", "historico", "cuantas"],
    respuesta: "El Dashboard de SINCA 1.0 resume las solicitudes del sistema anterior por tipo, municipio, estado y año.",
    enlaces: [{ texto: "Dashboard de SINCA", href: "/historico" }],
  },
  {
    id: "admin-auditoria",
    modulo: "ADMIN",
    titulo: "Auditoría del sistema",
    preguntas: ["quién hizo un cambio", "ver la auditoría", "registro de accesos", "bitácora del sistema", "quién consultó un dato"],
    claves: ["auditoria", "bitacora", "registro", "quien", "accesos", "cambios", "trazabilidad"],
    respuesta:
      "La auditoría de cuentas (ingresos, creación y cambios de usuarios, configuración) está en Administración → «Auditoría». Las acciones sobre documentos y expedientes, incluidas las búsquedas de datos hechas en este asistente, quedan en la bitácora con cadena de hash del SGDEA.",
    enlaces: [
      { texto: "Auditoría", href: "/auditoria" },
      { texto: "Bitácora de auditoría del SGDEA", href: "/correspondencia/bitacora", modulo: "SGDEA" },
    ],
  },
  {
    id: "admin-apariencia-seguridad",
    modulo: "ADMIN",
    titulo: "Logo, seguridad y correo institucional",
    preguntas: ["cambiar el logo", "política de contraseñas", "intentos de inicio de sesión", "configurar el correo de notificaciones", "plantillas de correo", "tareas automáticas del sistema"],
    claves: ["logo", "apariencia", "seguridad", "contrasena", "politica", "correo", "plantillas", "procesos", "programados"],
    respuesta:
      "En Administración están: «Apariencia» (logo y sellos), «Seguridad» (política de contraseñas, intentos de ingreso y extensiones permitidas), «Correo institucional» (buzón de envío, plantillas y registro de envíos) y «Procesos programados» (tareas automáticas diarias con su resultado).",
    enlaces: [
      { texto: "Apariencia", href: "/admin/apariencia" },
      { texto: "Seguridad", href: "/admin/seguridad" },
      { texto: "Correo institucional", href: "/admin/correo" },
      { texto: "Procesos programados", href: "/admin/procesos" },
    ],
  },
  ...GUIAS_RED,
];

/** Sugerencias iniciales según el módulo donde está la persona. */
export const SUGERENCIAS_POR_MODULO: Record<ModuloAyuda, string[]> = {
  GENERAL: ["¿Qué tengo pendiente?", "¿Qué módulos hay?", "¿Cómo cambio de módulo?", "¿Cómo cambio mi contraseña?"],
  MEMORANDOS: ["¿Qué hay en cada sección?", "¿Cómo hago un memorando?", "¿Cómo proyecto un borrador?", "¿Cómo inserto una tabla?", "¿Cómo respondo un memorando?", "¿Por qué no se entregó mi memorando?"],
  TRAMITES: ["¿Qué hay en cada sección?", "¿Cómo radico un trámite?", "¿Cómo programo una visita?", "¿Cómo avanzo un paso?", "¿Cómo uso el visor?", "¿Qué es «En estudio por migrar»?"],
  VITAL: ["¿Qué hay en cada sección?", "¿Cómo convierto una solicitud en trámite?", "¿Dónde veo los anexos?"],
  SINCA: ["¿Qué hay en cada sección?", "¿Cómo busco una solicitud?", "¿Cuál es la última etapa?", "¿Cómo veo SINCA en el mapa?"],
  SGDEA: ["¿Qué hay en cada sección?", "¿Cómo radico una carta que llegó?", "¿Cómo envío un oficio?", "¿Cómo abro un expediente documental?"],
  GECON: ["¿Qué hay en cada sección?", "¿Qué me toca hacer en GECON?", "¿Cómo creo un contrato?", "¿Cómo hago el informe del mes?", "¿Cómo cargo mi propuesta?", "¿En qué paso va cada contrato?", "¿Cómo enlazo con SECOP?"],
  NEGOCIOS_VERDES: ["¿Qué hay en cada sección?", "¿Cómo registro un negocio verde?", "¿Qué son las categorías de búsqueda?", "¿Cómo publico una noticia?"],
  RED_MONITOREO: ["¿Qué hay en cada sección?", "¿Cómo consulto los datos de una estación?", "¿Qué es el ICA del aire?", "¿Cómo genero el informe mensual del aire?", "¿Cómo veo un río?"],
  TASA_RETRIBUTIVA: ["¿Qué hay en cada sección?", "¿Cómo se calcula la tasa retributiva?", "¿Cuánto paga un usuario de tasa retributiva?", "¿Qué es el factor regional?"],
  ADMIN: ["¿Qué hay en cada sección?", "¿Cómo creo un usuario?", "¿Cómo oculto un módulo?", "¿Qué preguntan los usuarios?"],
};

/** Pantalla de entrada de cada módulo (la misma del menú lateral). */
export const INICIO_MODULO: Record<ModuloAyuda, string> = {
  GENERAL: "/",
  TRAMITES: "/tramites-ambientales",
  VITAL: "/vital",
  SINCA: "/historico/solicitudes",
  SGDEA: "/correspondencia/panel",
  GECON: "/contratacion/panel",
  MEMORANDOS: "/memorandos",
  NEGOCIOS_VERDES: "/negocios-verdes/admin",
  RED_MONITOREO: "/red-monitoreo/municipio",
  TASA_RETRIBUTIVA: "/tasa-retributiva",
  ADMIN: "/usuarios",
};

/** Módulo de ayuda que corresponde a la ruta donde está la persona. */
export function moduloDeRuta(pathname: string): ModuloAyuda {
  const p = pathname || "/";
  if (p.startsWith("/memorandos")) return "MEMORANDOS";
  if (p.startsWith("/contratacion")) return "GECON";
  if (p.startsWith("/correspondencia")) return "SGDEA";
  if (p.startsWith("/historico")) return "SINCA";
  if (p.startsWith("/vital")) return "VITAL";
  if (p.startsWith("/negocios-verdes")) return "NEGOCIOS_VERDES";
  if (p.startsWith("/red-monitoreo")) return "RED_MONITOREO";
  if (p.startsWith("/tasa-retributiva")) return "TASA_RETRIBUTIVA";
  if (p.startsWith("/admin") || p.startsWith("/usuarios") || p.startsWith("/auditoria")) return "ADMIN";
  if (
    ["/tramites", "/tramites-ambientales", "/expedientes", "/expediente-electronico", "/planeador", "/firmas", "/solicitantes", "/visor-tramites"].some(
      (r) => p === r || p.startsWith(r + "/")
    )
  )
    return "TRAMITES";
  return "GENERAL";
}
