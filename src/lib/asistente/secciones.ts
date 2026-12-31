/**
 * Qué se encuentra en cada opción del menú, módulo por módulo. Es la única lista: la usan el asistente («¿qué hay en…?»), las
 * páginas de ayuda y el recorrido por el menú de la Red de monitoreo. Una prueba compara estos nombres y direcciones con los menús
 * reales, así que al agregar, quitar o renombrar una opción hay que actualizarla aquí.
 */
import type { Capacidad, ModuloAyuda } from "@/lib/asistente/guias";

export type Seccion = {
  /** Grupo del menú que la contiene. Sin grupo, está a la vista en el menú. */
  grupo?: string;
  nombre: string;
  href: string;
  /** Qué se encuentra al abrirla. */
  encuentra: string;
  /** Quién la ve o la usa, cuando no es todo el módulo. */
  rol?: string;
  requiere?: Capacidad;
  /** La guía que explica cómo se usa. */
  guia?: string;
  /** Otros nombres con los que se pregunta. */
  tambien?: string[];
};

export type ConMenu = Exclude<ModuloAyuda, "GENERAL">;

const en = (grupo: string, secciones: Omit<Seccion, "grupo">[]): Seccion[] => secciones.map((s) => ({ grupo, ...s }));
/** Las que comparten el mismo permiso. */
const solo = (rol: string, secciones: Seccion[]): Seccion[] => secciones.map((s) => ({ rol, ...s }));

const ADMIN_SIC = "Administrador del sistema";
const ADMIN_ARCHIVO = "Administrador de archivo";
const JEFE_GECON = "Administrador o Jefe de Contratación";

export const SECCIONES_MODULO: Record<ConMenu, Seccion[]> = {
  TRAMITES: [
    { nombre: "Panel", href: "/tramites-ambientales", encuentra: "Cifras del módulo: solicitudes radicadas por mes, expedientes por estado, por tipo de trámite y por municipio, y la actividad reciente. Se filtra por trámite y por fechas.", guia: "tramite-buscar-expediente" },
    { nombre: "Catálogo de trámites", href: "/tramites", encuentra: "Todos los trámites ambientales, con sus pasos y los documentos que piden. Desde aquí se radica una solicitud.", guia: "tramite-radicar", tambien: ["catálogo"] },
    ...en("Expedientes", [
      { nombre: "Expedientes", href: "/expedientes", encuentra: "La lista de expedientes, con buscador y filtros. Al abrir uno se ven sus pasos, documentos, visitas, firmas e historia.", guia: "tramite-buscar-expediente" },
      { nombre: "Asignados a mí", href: "/expedientes?asignados=mi", encuentra: "Solo los expedientes que tiene a su cargo.", guia: "tramite-asignar", tambien: ["mis expedientes"] },
      { nombre: "Disposición final (TRD)", href: "/expedientes/disposicion", encuentra: "Expedientes cerrados, según el tiempo que deben conservarse en archivo de gestión y central, y lo que sigue al vencerse.", rol: ADMIN_SIC, tambien: ["disposición final"] },
      { nombre: "Flujos de trabajo", href: "/tramites-ambientales/flujos", encuentra: "Plantillas de tareas internas por pasos, con responsable y término, que se aplican a un expediente.", rol: "Subdirector(a) SEYCA o administrador", guia: "flujos-tramites" },
      { nombre: "Clasificación TRD", href: "/expedientes/clasificacion-trd", encuentra: "La subserie documental que corresponde a cada tipo de trámite.", rol: ADMIN_SIC },
    ]),
    { nombre: "Expediente electrónico", href: "/expediente-electronico", encuentra: "Archivo de los expedientes que terminaron y quedaron cerrados. Cada carpeta trae su índice y todos sus documentos. Es solo de consulta.", guia: "tramite-finalizar" },
    { nombre: "Visor de trámites", href: "/visor-tramites", encuentra: "Mapa de los expedientes y las visitas, con capas ambientales, medición, búsqueda por zona y reporte en PDF.", guia: "visor-tramites", tambien: ["visor", "mapa"] },
    { nombre: "En estudio por migrar", href: "/tramites-ambientales/en-estudio", encuentra: "Las solicitudes de SINCA que siguen en estado «Estudio», por tiempo sin movimiento y por tipo de trámite. Es solo de consulta.", guia: "tramites-en-estudio" },
    ...en("Tasa retributiva", [
      { nombre: "Tablero", href: "/tramites-ambientales/tasa-retributiva", encuentra: "El valor facturado por tasa retributiva en el año: por usuario, municipio y corriente receptora, con la carga vertida y el factor regional.", rol: "Personas autorizadas a consultar la tasa retributiva", guia: "tasa-retributiva", tambien: ["tasa retributiva"] },
      { nombre: "Usuarios y puntos", href: "/tramites-ambientales/tasa-retributiva/usuarios", encuentra: "Cada usuario con sus puntos de vertimiento, su factura y el cálculo de cada punto, paso a paso.", rol: "Personas autorizadas a consultar la tasa retributiva", guia: "tasa-retributiva" },
      { nombre: "Liquidador", href: "/tramites-ambientales/tasa-retributiva/liquidador", encuentra: "El cálculo de la tasa de un punto con los datos que se escriban. Muestra el resultado, no guarda ni cambia lo facturado.", rol: "Personas autorizadas a consultar la tasa retributiva", guia: "tasa-retributiva" },
      { nombre: "Cargar informes", href: "/tramites-ambientales/tasa-retributiva/cargar", encuentra: "La carga anual de los informes que exporta el sistema con el que se factura la tasa.", rol: ADMIN_SIC, guia: "tasa-retributiva" },
    ]),
    ...en("Planeador", [
      { nombre: "Calendario", href: "/planeador", encuentra: "Las visitas técnicas por día, con su expediente y su equipo. Desde aquí se programan, reprograman y registran.", guia: "visita-programar", tambien: ["visitas"] },
      { nombre: "Buzón de visitas", href: "/planeador/buzon", encuentra: "Avisos de las visitas que le asignaron, le cambiaron o están pendientes de registrar.", guia: "planeador-buzon" },
      { nombre: "Conceptos en revisión", href: "/planeador/conceptos", encuentra: "Conceptos técnicos enviados a revisión y los devueltos con observaciones.", guia: "concepto-tecnico" },
      { nombre: "Formatos de visita", href: "/planeador/formatos", encuentra: "Los formatos con los que se diligencia cada visita, con su versión publicada.", rol: "Subdirector(a) SEYCA o administrador", guia: "formatos-visita" },
      { nombre: "Actividades por paso", href: "/planeador/actividades", encuentra: "La actividad de cada paso de los trámites y el formato de visita que aplica.", rol: "Subdirector(a) SEYCA o administrador", guia: "formatos-visita" },
    ]),
    { nombre: "Solicitantes", href: "/solicitantes", encuentra: "Personas y empresas que han radicado, por cédula o NIT, con sus datos de contacto y sus expedientes.", guia: "solicitantes" },
    ...en("Firmas", [
      { nombre: "Buzón de firmas", href: "/firmas/buzon", encuentra: "Los documentos que esperan su firma o su visto bueno.", guia: "firmar-documento-tramites", tambien: ["buzón"] },
      { nombre: "Mis firmas", href: "/firmas/mis-firmas", encuentra: "Lo que ya firmó, con el PDF sellado y su ficha técnica.", guia: "validar-firma" },
      { nombre: "Rechazos al firmar", href: "/firmas/rechazos", encuentra: "Documentos que usted cargó y alguien rechazó, con el motivo.", guia: "firmar-documento-tramites" },
    ]),
    ...en("Ayuda", [
      { nombre: "Guía de referencia", href: "/tramites-ambientales/ayuda", encuentra: "El manual del módulo.", guia: "manuales" },
      { nombre: "Manual de demostración", href: "/tramites-ambientales/manual-demostracion", encuentra: "Recorrido del módulo con un expediente de ejemplo.", rol: ADMIN_SIC },
    ]),
  ],

  VITAL: [
    { nombre: "Solicitudes", href: "/vital", encuentra: "Las solicitudes que llegan de VITAL, con buscador por ID, solicitante, identificación o actividad. Cada ficha trae los datos del formulario y los anexos.", guia: "vital-solicitudes" },
    { nombre: "Recientes", href: "/vital/recientes", encuentra: "Lo último que llegó de VITAL.", guia: "vital-solicitudes" },
    { nombre: "Dashboard", href: "/vital/dashboard", encuentra: "Cifras de las solicitudes por mes, por año, por tipo de trámite y por actividad, y los solicitantes que más radican.", rol: "Quien tiene permiso del tablero", guia: "vital-dashboard", tambien: ["tablero", "estadísticas"] },
  ],

  SINCA: [
    { nombre: "Solicitudes", href: "/historico/solicitudes", encuentra: "Las solicitudes y resoluciones de SINCA 1.0. Se buscan por número de solicitud, expediente, resolución, proyecto o representante.", guia: "sinca-buscar" },
    { nombre: "NIT / Terceros", href: "/historico/nits", encuentra: "Personas y empresas que aparecen en las resoluciones de SINCA 1.0.", guia: "sinca-nits", tambien: ["terceros", "nit"] },
    { nombre: "Dashboard", href: "/historico", encuentra: "Solicitudes por año, estado, tipo de trámite y municipio, tiempo que tardaron y últimas resoluciones.", rol: "Quien tiene permiso del tablero", guia: "sinca-dashboard", tambien: ["tablero", "estadísticas"] },
    { nombre: "Minería de datos", href: "/historico/mineria", encuentra: "Análisis de las resoluciones: proyección por año, meses de mayor actividad, grupos de municipios, tiempos y casos atípicos.", rol: "Quien tiene permiso de minería", tambien: ["minería"] },
  ],

  SGDEA: [
    { nombre: "Panel de control", href: "/correspondencia/panel", encuentra: "Cifras del módulo en cuatro pestañas: Resumen, Radicación, Archivo y Sistema. Cada cifra abre la lista de los radicados que cuenta.", guia: "sgdea-panel-indicadores", tambien: ["panel"] },
    ...en("Ventanilla única", [
      { nombre: "Radicación de entrada", href: "/correspondencia/nueva", encuentra: "Formulario para radicar lo que llega a la entidad. Asigna el consecutivo del año y el término de respuesta.", rol: "Ventanilla", guia: "sgdea-radicar-recibida" },
      { nombre: "Radicación de salida", href: "/correspondencia/nueva/enviada", encuentra: "Formulario para radicar y firmar un oficio dirigido a un tercero.", rol: "Ventanilla", guia: "sgdea-radicar-enviada" },
      { nombre: "Radicación por correo", href: "/correspondencia/captura-correo", encuentra: "Mensajes de correo por radicar. Cada mensaje queda en un solo documento con sus adjuntos.", rol: "Ventanilla", guia: "sgdea-captura-correo" },
      { nombre: "Bandeja de digitalización", href: "/correspondencia/digitalizacion", encuentra: "Documentos que llegaron de los escáneres y todavía no tienen radicado o expediente.", rol: "Ventanilla", guia: "sgdea-escaneres" },
      { nombre: "PQRSD recibidas", href: "/correspondencia?pqrsd=si", encuentra: "Peticiones, quejas, reclamos, sugerencias y denuncias, con su vencimiento.", guia: "pqrsd", tambien: ["pqrsd"] },
      { nombre: "Reparto y distribución", href: "/correspondencia?tipo=RECIBIDA&estado=EN_REPARTO", encuentra: "Recibidas que esperan que se les asigne dependencia y responsable.", rol: "Quien distribuye", tambien: ["reparto"] },
      { nombre: "Pendientes de despacho", href: "/correspondencia?tipo=ENVIADA&despacho=sin_despachar", encuentra: "Oficios de salida sin registro de envío.", rol: "Ventanilla", guia: "sgdea-radicar-enviada" },
    ]),
    ...en("Correspondencia", [
      { nombre: "Bandeja de radicados", href: "/correspondencia", encuentra: "Todas las comunicaciones recibidas y enviadas, con filtros y semáforo de vencimiento.", guia: "sgdea-buscar", tambien: ["bandeja"] },
      { nombre: "Asignados a mí", href: "/correspondencia?asignadas=mi", encuentra: "Los radicados que debe atender.", guia: "sgdea-por-donde-empezar" },
      { nombre: "Términos vencidos", href: "/correspondencia?vencimiento=vencidas", encuentra: "Radicados cuyo plazo de respuesta ya pasó.", guia: "sgdea-buscar", tambien: ["vencidos"] },
      { nombre: "Mis tareas de flujo", href: "/correspondencia/flujos-a-cargo", encuentra: "Los pasos de flujos de trabajo que están a su cargo, con su término.", guia: "flujos-trabajo" },
    ]),
    ...en("Firma electrónica", [
      { nombre: "Documentos por firmar", href: "/correspondencia/buzon", encuentra: "Comunicaciones y documentos que esperan su firma o su visto bueno.", guia: "sgdea-firmas", tambien: ["buzón de firmas"] },
      { nombre: "Documentos firmados", href: "/correspondencia/mis-firmas", encuentra: "Lo que ya firmó, con su sello y su ficha técnica.", guia: "validar-firma", tambien: ["mis firmas"] },
      { nombre: "Firmas rechazadas", href: "/correspondencia/rechazos", encuentra: "Documentos suyos que alguien rechazó, con el motivo.", guia: "sgdea-firmas" },
    ]),
    ...en("Archivo de gestión", [
      { nombre: "Expedientes", href: "/correspondencia/expedientes", encuentra: "Los expedientes documentales, por dependencia y serie, con su índice y sus documentos. También se busca por el nombre de un archivo.", guia: "sgdea-expedientes" },
      { nombre: "Crear expediente", href: "/correspondencia/expedientes/nuevo", encuentra: "Formulario para abrir un expediente y clasificarlo en la TRD.", guia: "sgdea-expedientes" },
    ]),
    ...solo(ADMIN_ARCHIVO, en("Archivo central", [
      { nombre: "Transferencias", href: "/correspondencia/disposicion#transferencias", encuentra: "Expedientes que ya deben pasar al archivo central y las transferencias registradas.", guia: "sgdea-prestamo-disposicion" },
      { nombre: "Disposición final", href: "/correspondencia/disposicion#disposicion-final", encuentra: "Expedientes que cumplieron su tiempo de retención, para conservar, seleccionar o eliminar.", guia: "sgdea-prestamo-disposicion" },
      { nombre: "Actas de eliminación", href: "/correspondencia/disposicion#actas", encuentra: "Las actas de cada eliminación, con su aprobador.", guia: "sgdea-prestamo-disposicion" },
    ])),
    { nombre: "Archivo histórico", href: "/correspondencia/fondo", encuentra: "Consulta de los documentos digitalizados de los sistemas de correspondencia anteriores.", rol: "Quien tiene permiso de archivo", tambien: ["fondo histórico"] },
    ...en("Archivo físico", [
      { nombre: "Armario y cajas", href: "/correspondencia/archivo-fisico", encuentra: "Dibujo de los armarios, estantes y cajas, y lo que hay en cada una.", guia: "archivo-fisico-donde-esta", tambien: ["armario", "cajas"] },
      { nombre: "Expedientes físicos", href: "/correspondencia/archivo-fisico/expedientes", encuentra: "Expedientes en papel, en qué caja están y cuáles ya se digitalizaron.", guia: "archivo-fisico-donde-esta" },
      { nombre: "Crear expediente físico", href: "/correspondencia/archivo-fisico/expedientes/nuevo", encuentra: "Formulario para registrar un expediente que existe en papel, con su caja.", rol: "Quien tiene permiso de archivo", guia: "archivo-fisico-abrir" },
      { nombre: "Estructura del archivo", href: "/correspondencia/ubicaciones", encuentra: "Sedes, depósitos, armarios, estantes, cajas y carpetas, para crearlos, renombrarlos o desactivarlos.", rol: ADMIN_ARCHIVO, guia: "archivo-fisico-armar" },
    ]),
    ...solo(ADMIN_ARCHIVO, en("TRD y metadatos", [
      { nombre: "Tabla de retención (TRD)", href: "/correspondencia/admin", encuentra: "Dependencias, series y subseries, con su tiempo de conservación y sus versiones.", tambien: ["trd", "tabla de retención", "tabla de retención documental"] },
      { nombre: "Esquema de metadatos", href: "/correspondencia/admin/metadatos", encuentra: "Campos adicionales para la ficha de comunicaciones y expedientes.", tambien: ["metadatos"] },
      { nombre: "Vocabulario controlado", href: "/correspondencia/admin/vocabulario", encuentra: "La lista de palabras clave con la que se etiquetan las comunicaciones.", tambien: ["vocabulario"] },
    ])),
    { nombre: "Terceros", href: "/correspondencia/terceros", encuentra: "Remitentes y destinatarios: ciudadanos, empresas y entidades, con sus datos de contacto.", guia: "sgdea-terceros-plantillas" },
    { nombre: "Plantillas", href: "/correspondencia/plantillas", encuentra: "Textos preparados para oficios y respuestas, con campos que se llenan solos.", guia: "sgdea-terceros-plantillas" },
    ...solo(ADMIN_ARCHIVO, en("Administración", [
      { nombre: "Usuarios y roles", href: "/correspondencia/usuarios", encuentra: "Quién entra al SGDEA y con qué rol.", tambien: ["usuarios"] },
      { nombre: "Políticas de seguridad", href: "/correspondencia/seguridad", encuentra: "Reglas de contraseñas, intentos de ingreso y tipos de archivo permitidos." },
      { nombre: "Auditoría de cuentas", href: "/correspondencia/auditoria", encuentra: "Ingresos y cambios de usuarios." },
      { nombre: "Flujos de trabajo", href: "/correspondencia/admin/flujos", encuentra: "Plantillas de tareas por pasos, con responsable y término, y el estado de los flujos en curso.", guia: "flujos-trabajo" },
      { nombre: "Calendario laboral", href: "/admin/calendario-laboral", encuentra: "Jornada, festivos y días no laborados. De él salen los vencimientos.", guia: "dias-habiles" },
      { nombre: "Cuentas de correo", href: "/correspondencia/cuentas-correo", encuentra: "Los buzones desde los que se radican mensajes.", guia: "sgdea-buzon-correo" },
      { nombre: "PQRSD del portal web", href: "/correspondencia/pqrsd-portal", encuentra: "Radicación de las PQRSD que se presentan en el portal de la entidad, a partir del libro que entrega ese portal.", guia: "pqrsd" },
      { nombre: "Escáneres", href: "/correspondencia/escaneres", encuentra: "Los equipos conectados, su carpeta y los ajustes de escaneo recomendados.", guia: "sgdea-escaneres" },
      { nombre: "Bitácora de auditoría", href: "/correspondencia/bitacora", encuentra: "Registro de cada acción sobre radicados y expedientes, con verificación de que no se alteró.", tambien: ["bitácora"] },
      { nombre: "Copias de seguridad", href: "/correspondencia/copias-seguridad", encuentra: "Las copias diarias, su comprobación y el botón para hacer una en el momento.", guia: "sgdea-copias-indicadores" },
      { nombre: "Almacenamiento", href: "/correspondencia/almacenamiento", encuentra: "Espacio usado y libre donde se guardan los documentos, con el aviso por correo.", guia: "sgdea-almacenamiento" },
      { nombre: "Reconocimiento de texto (OCR)", href: "/correspondencia/reconocimiento-texto", encuentra: "Documentos escaneados cuyo texto ya se puede buscar y los que faltan.", guia: "sgdea-reconocimiento-texto", tambien: ["ocr", "reconocimiento de texto"] },
      { nombre: "Formatos de preservación", href: "/correspondencia/formatos-preservacion", encuentra: "Copias PDF/A de los documentos, para conservarlos a largo plazo.", guia: "sgdea-formatos-preservacion" },
      { nombre: "Complementos", href: "/correspondencia/complementos", encuentra: "Herramientas del servidor que se activan o desactivan.", guia: "sgdea-complementos" },
      { nombre: "Interoperabilidad", href: "/correspondencia/interoperabilidad", encuentra: "Publicación de los metadatos de expedientes públicos para otros sistemas (OAI-PMH y CMIS).", guia: "sgdea-interoperabilidad" },
      { nombre: "Exportación y migración", href: "/correspondencia/exportacion", encuentra: "Paquetes de expedientes completos para transferirlos o llevarlos a otro sistema.", guia: "sgdea-exportar-expediente", tambien: ["exportación"] },
      { nombre: "Reiniciar datos de prueba", href: "/correspondencia/datos-prueba", encuentra: "Borrado de los datos de prueba antes de entrar en operación." },
      { nombre: "Indicadores de servicio", href: "/correspondencia/indicadores-servicio", encuentra: "Disponibilidad, tiempos de búsqueda, recuperación y capacidad.", guia: "sgdea-copias-indicadores" },
      { nombre: "Cumplimiento MoReq", href: "/correspondencia/matriz-moreq", encuentra: "Los requisitos del modelo MoReq y dónde se cumple cada uno.", guia: "sgdea-matriz-manual", tambien: ["matriz moreq", "moreq"] },
      { nombre: "Formulario PQRSD público", href: "/pqrsd", encuentra: "El formulario con el que la ciudadanía radica en línea.", guia: "pqrsd" },
      { nombre: "Manual de demostración", href: "/correspondencia/manual-demostracion", encuentra: "Recorrido del módulo con ejemplos.", rol: ADMIN_SIC, guia: "sgdea-matriz-manual" },
    ])),
  ],

  GECON: [
    { nombre: "Panel", href: "/contratacion/panel", encuentra: "Empieza con «Le toca hacer», la lista de sus tareas con su enlace. Tiene las pestañas Pendientes, Expedientes por etapa, Indicadores, Contratos y recursos y Sistema.", guia: "gecon-le-toca-hacer", tambien: ["pendientes", "tablero"] },
    ...en("Prestación de servicios", [
      { nombre: "Solicitudes", href: "/contratacion/prestacion-servicios", encuentra: "Las solicitudes de contratos de prestación de servicios: en preparación, radicadas, devueltas y aceptadas.", rol: "Quien participa en las solicitudes", guia: "gecon-prestacion-servicios" },
      { nombre: "Nueva solicitud", href: "/contratacion/prestacion-servicios/nueva", encuentra: "Formulario de la Unidad Gestora para pedir un contrato: el oferente, el requerimiento técnico y sus documentos.", rol: "Unidad Gestora", guia: "gecon-prestacion-servicios" },
      { nombre: "Seguimiento CD-CPS", href: "/contratacion/panel/seguimiento", encuentra: "En qué paso va cada contrato de prestación de servicios, quién lo tiene, su término y el pago de cada mes.", guia: "gecon-seguimiento-cdcps", tambien: ["seguimiento"] },
      { nombre: "Cuentas por pagar", href: "/contratacion/panel/cuentas-por-pagar", encuentra: "Cuentas aprobadas que falta pagar, con la certificación bancaria y los PDF.", rol: "Tesorería", guia: "gecon-cuentas-por-pagar" },
    ]),
    ...en("Expedientes", [
      { nombre: "Expedientes contractuales", href: "/contratacion/expedientes", encuentra: "Los contratos que puede ver, con filtros por etapa, dependencia y contratista. Al abrir uno se ven el paso actual, los documentos, las firmas y los pagos.", guia: "gecon-etapas" },
      { nombre: "Nuevo expediente", href: "/contratacion/expedientes/nuevo", encuentra: "Formulario para abrir un expediente contractual, con los datos de SECOP II si ya existen.", rol: "Administrador, Jefe o Personal de Contratación", guia: "gecon-nuevo-expediente" },
    ]),
    { nombre: "Contratistas", href: "/contratacion/contratistas", encuentra: "Personas y empresas contratistas, con sus contratos por año y las vinculaciones por confirmar.", guia: "gecon-contratista" },
    ...en("Firmas", [
      { nombre: "Buzón de firmas", href: "/contratacion/buzon", encuentra: "Los documentos de contratos que esperan su firma o su visto bueno.", guia: "gecon-firmar", tambien: ["buzón"] },
      { nombre: "Mis firmas", href: "/contratacion/mis-firmas", encuentra: "Lo que ya firmó en GECON, con el PDF sellado y su ficha técnica.", guia: "validar-firma" },
      { nombre: "Rechazos al firmar", href: "/contratacion/rechazos-firma", encuentra: "Documentos que usted cargó y alguien rechazó, con el motivo.", guia: "gecon-firmar" },
    ]),
    { nombre: "Contratos cerrados", href: "/contratacion/archivo", encuentra: "Archivo de los contratos terminados. Cada uno se descarga completo en un ZIP.", guia: "gecon-archivo", tambien: ["archivo", "archivo de contratos"] },
    ...solo(ADMIN_SIC, en("Retención (TRD)", [
      { nombre: "Clasificación TRD", href: "/contratacion/clasificacion-trd", encuentra: "La subserie documental de los contratos." },
      { nombre: "Disposición final (TRD)", href: "/contratacion/disposicion", encuentra: "Contratos cerrados, según el tiempo que deben conservarse.", tambien: ["disposición final"] },
    ])),
    ...solo(JEFE_GECON, en("Reglas del proceso", [
      { nombre: "Catálogo de requisitos", href: "/contratacion/catalogo", encuentra: "Los documentos que se piden en cada etapa y modalidad, y cuáles son obligatorios.", guia: "gecon-catalogo-cuantias" },
      { nombre: "Topes de cuantía", href: "/contratacion/cuantias", encuentra: "La menor y la mínima cuantía de cada año, con su soporte.", guia: "gecon-catalogo-cuantias", tambien: ["cuantías"] },
      { nombre: "Dependencias que aprueban", href: "/contratacion/dependencias-aprobacion", encuentra: "Qué dependencia aprueba los contratos de cada oficina.", guia: "gecon-roles" },
      { nombre: "Flujos de trabajo", href: "/contratacion/flujos", encuentra: "Plantillas de tareas por pasos, con responsable y término.", guia: "gecon-flujo-cdcps" },
    ])),
    ...en("Administración", [
      { nombre: "Usuarios y roles", href: "/usuarios", encuentra: "Las cuentas y sus roles de contratación.", rol: ADMIN_SIC, guia: "gecon-roles" },
      { nombre: "Seguridad", href: "/contratacion/seguridad", encuentra: "Reglas de contraseñas e intentos de ingreso.", rol: JEFE_GECON },
      { nombre: "Auditoría de cuentas", href: "/contratacion/auditoria", encuentra: "Ingresos y cambios de usuarios.", rol: JEFE_GECON },
      { nombre: "Bitácora del GECON", href: "/contratacion/bitacora", encuentra: "Registro de cada acción sobre los contratos y sus documentos.", rol: JEFE_GECON, tambien: ["bitácora"] },
      { nombre: "Manual de demostración", href: "/contratacion/manual-demostracion", encuentra: "Recorrido del módulo con un contrato de ejemplo.", rol: ADMIN_SIC },
    ]),
  ],

  MEMORANDOS: [
    { nombre: "Bandeja", href: "/memorandos", encuentra: "Los memorandos que debe responder, los que no ha leído y los que esperan respuesta de otras oficinas. También los enviados.", guia: "memorando-bandejas" },
    { nombre: "Nuevo memorando", href: "/memorandos/nuevo", encuentra: "El formulario para redactar: destinatarios, asunto, cuerpo, anexos y vista previa. Quien no envía ve «Nuevo borrador».", guia: "memorando-crear", tambien: ["nuevo borrador"] },
    { nombre: "Borradores", href: "/memorandos/borradores", encuentra: "Los borradores que proyectó y los que su oficina le dejó para revisar, firmar y enviar.", guia: "memorando-borrador" },
    { nombre: "Expedientes", href: "/memorandos/expedientes", encuentra: "Los memorandos entregados, agrupados por oficina, subserie y año. Cada expediente se descarga en un ZIP.", guia: "memorando-expedientes" },
  ],

  NEGOCIOS_VERDES: [
    { nombre: "Panel", href: "/negocios-verdes/admin", encuentra: "Cifras y gráficas de los negocios verdes registrados.", guia: "negocios-verdes" },
    { nombre: "Negocios", href: "/negocios-verdes/admin/negocios", encuentra: "El listado de negocios, para crearlos, editarlos y publicarlos con sus fotos y su ubicación.", guia: "negocios-verdes" },
    { nombre: "Personas", href: "/negocios-verdes/admin/personas", encuentra: "Los titulares de los negocios y sus datos de contacto.", guia: "nv-personas-importar" },
    { nombre: "Noticias", href: "/negocios-verdes/admin/noticias", encuentra: "Las noticias del sitio público, en borrador y publicadas.", guia: "nv-noticias" },
    ...solo("Quien configura Negocios Verdes", [
      { nombre: "Categorías de búsqueda", href: "/negocios-verdes/admin/categorias-busqueda", encuentra: "Los grupos con los que la ciudadanía filtra los negocios.", requiere: "NV_CONFIGURAR", guia: "nv-categorias-busqueda" },
      { nombre: "Categorías oficiales", href: "/negocios-verdes/admin/categorias", encuentra: "Las categorías del programa nacional de negocios verdes.", requiere: "NV_CONFIGURAR", guia: "nv-categorias-busqueda" },
      { nombre: "Subcategorías", href: "/negocios-verdes/admin/subcategorias", encuentra: "Las divisiones de cada categoría oficial.", requiere: "NV_CONFIGURAR", guia: "nv-categorias-busqueda" },
      { nombre: "Actividades productivas", href: "/negocios-verdes/admin/actividades", encuentra: "Las actividades que se asignan a cada negocio.", requiere: "NV_CONFIGURAR" },
      { nombre: "Apariencia", href: "/negocios-verdes/admin/apariencia", encuentra: "Los logos, sellos e imágenes del sitio público.", requiere: "NV_CONFIGURAR", guia: "nv-apariencia-usuarios" },
      { nombre: "Usuarios", href: "/negocios-verdes/admin/usuarios", encuentra: "Quién administra Negocios Verdes. Las cuentas son las mismas del SIC.", requiere: "NV_CONFIGURAR", guia: "nv-apariencia-usuarios" },
    ]),
    { nombre: "Auditoría", href: "/negocios-verdes/admin/auditoria", encuentra: "Las últimas 200 acciones hechas en el módulo." },
    { nombre: "Mi cuenta", href: "/negocios-verdes/admin/cuenta", encuentra: "Los datos de su cuenta.", guia: "mi-cuenta-contrasena" },
  ],

  RED_MONITOREO: [
    ...en("Panorama", [
      { nombre: "Jurisdicción y municipios", href: "/red-monitoreo/panorama", encuentra: "Los 13 municipios en un mapa, un tema a la vez.", guia: "red-panorama", tambien: ["panorama"] },
      { nombre: "Ficha ambiental", href: "/red-monitoreo/municipio", encuentra: "Todos los temas de un municipio en una sola ficha.", guia: "red-municipio", tambien: ["ficha del municipio"] },
      { nombre: "Tablero por red", href: "/red-monitoreo/tablero", encuentra: "El resumen de una red: aire, corrientes hídricas o hidrometeorología.", guia: "red-tablero", tambien: ["tablero"] },
      { nombre: "Sismos", href: "/red-monitoreo/sismos", encuentra: "Los sismos que registraron las estaciones de la jurisdicción y cuánto se movió el suelo.", guia: "red-sismos", tambien: ["sismo", "temblor", "acelerógrafos"] },
      { nombre: "Visor", href: "/red-monitoreo/visor", encuentra: "El mapa con todas las estaciones, para buscar, medir y descargar.", guia: "red-visor", tambien: ["mapa"] },
    ]),
    { nombre: "Consulta de datos", href: "/red-monitoreo", encuentra: "Las mediciones de las estaciones y las fechas que usted elija, en gráficas y tablas.", guia: "red-consultar", tambien: ["consulta"] },
    ...en("Cumplimiento normativo", [
      { nombre: "Niveles máximos permisibles del aire", href: "/red-monitoreo/limites", encuentra: "Si el aire cumple los límites permitidos en el año, y si ya cumpliría los que vendrán en 2030.", guia: "red-limites-aire", tambien: ["niveles máximos", "límites del aire"] },
      { nombre: "Episodios de contaminación del aire", href: "/red-monitoreo/niveles", encuentra: "Los días en que el aire llegó a prevención, alerta o emergencia.", requiere: "RED_DESCARGA", guia: "red-niveles", tambien: ["episodios"] },
      { nombre: "Objetivos de calidad del recurso hídrico", href: "/red-monitoreo/rios", encuentra: "Si el agua de cada río o quebrada cumple su meta.", guia: "red-rios", tambien: ["objetivos de calidad", "corrientes"] },
      { nombre: "Marco normativo", href: "/red-monitoreo/normativa", encuentra: "Las normas del aire y del agua, con el enlace a su texto oficial.", guia: "red-normativa", tambien: ["normas", "normativa"] },
    ]),
    ...en("Minería de datos", [
      { nombre: "Análisis", href: "/red-monitoreo/mineria", encuentra: "Cómo cambia un parámetro con los años y los meses, y una explicación posible.", requiere: "RED_MINERIA", guia: "red-mineria", tambien: ["análisis estadístico", "inferencia técnica"] },
      { nombre: "Hallazgos del mes", href: "/red-monitoreo/avanzado/hallazgos", encuentra: "Lo que se apartó de lo usual en el mes.", requiere: "RED_MINERIA", guia: "red-hallazgos", tambien: ["hallazgos"] },
      { nombre: "Incendios y calidad del aire", href: "/red-monitoreo/avanzado/incendios", encuentra: "Los puntos de calor que registró el satélite, y cómo estuvo el aire esos días.", requiere: "RED_MINERIA", guia: "red-incendios", tambien: ["incendios"] },
      { nombre: "Pronóstico del aire", href: "/red-monitoreo/avanzado/pronostico", encuentra: "Cómo podría estar el aire hoy y los cuatro días siguientes.", requiere: "RED_MINERIA", guia: "red-pronostico", tambien: ["pronóstico"] },
      { nombre: "Simulador del ICA7", href: "/red-monitoreo/avanzado/simulador", encuentra: "Cómo mejoraría el agua si se redujera la contaminación.", requiere: "RED_MINERIA", guia: "red-simulador", tambien: ["simulador"] },
      { nombre: "Procesamiento", href: "/red-monitoreo/avanzado/procesamiento", encuentra: "Cuántos datos hay y cómo se revisan.", requiere: "RED_MINERIA", guia: "red-procesamiento", tambien: ["procesamiento de datos"] },
    ]),
    ...en("Datos satelitales", [
      { nombre: "Lluvia", href: "/red-monitoreo/satelite", encuentra: "La lluvia del mes en cada municipio, frente a lo normal.", guia: "red-satelitales", tambien: ["lluvia por satélite"] },
      { nombre: "Temperatura", href: "/red-monitoreo/satelite/temperatura", encuentra: "La temperatura del mes en cada municipio.", guia: "red-satelitales" },
      { nombre: "Viento", href: "/red-monitoreo/satelite/viento", encuentra: "De dónde vino el viento en el mes.", guia: "red-satelitales" },
      { nombre: "Polvo y aerosoles", href: "/red-monitoreo/satelite/polvo", encuentra: "El polvo que llega de otras regiones.", guia: "red-satelitales", tambien: ["polvo"] },
    ]),
    { nombre: "Análisis de sismos", href: "/red-monitoreo/analisis-sismos", encuentra: "A qué profundidad y de qué tamaño son los sismos, y en qué estaciones se mueve más el suelo.", guia: "red-sismos-analisis", tambien: ["sismicidad", "análisis sísmico"] },
    ...en("Informes", [
      { nombre: "Calidad del aire", href: "/red-monitoreo/informes?red=AIRE", encuentra: "El informe del aire. Se descarga en Word.", requiere: "RED_DESCARGA", guia: "red-informes", tambien: ["informe del aire"] },
      { nombre: "Corrientes hídricas", href: "/red-monitoreo/informes?red=MDC", encuentra: "El informe de ríos y quebradas. Se descarga en Word.", requiere: "RED_DESCARGA", guia: "red-informes", tambien: ["informe de corrientes"] },
      { nombre: "Reporte semanal del aire", href: "/red-monitoreo/informes/semanal", encuentra: "Una lámina con el aire de cada semana. Se descarga como imagen o en PDF.", requiere: "RED_DESCARGA", guia: "red-reporte-semanal", tambien: ["reporte semanal"] },
    ]),
    ...en("Encabezado", [
      { nombre: "Mis informes", href: "/red-monitoreo/mis-informes", encuentra: "Los informes que usted arma y guarda. Solo usted los ve.", requiere: "RED_CONSTRUCTOR", guia: "red-constructor", tambien: ["constructor de informes"] },
      { nombre: "Estado de la red", href: "/red-monitoreo/estado", encuentra: "Qué estaciones dejaron de enviar datos y desde cuándo.", requiere: "RED_DESCARGA", guia: "red-estado" },
      { nombre: "Sincronización", href: "/red-monitoreo/sincronizacion", encuentra: "Cuándo se actualizaron los datos y cuáles no entraron.", requiere: "RED_SINCRONIZAR", guia: "red-sincronizar" },
      { nombre: "Ayuda", href: "/red-monitoreo/ayuda", encuentra: "La explicación de cada parte del módulo, por temas.", guia: "red-vistas" },
    ]),
  ],

  ADMIN: [
    { nombre: "Usuarios", href: "/usuarios", encuentra: "Las cuentas del SIC. En la ficha de cada persona están sus módulos, roles, cargo y firma. El botón «Cargos y encargos» registra nombramientos y encargos.", guia: "admin-usuarios-roles", tambien: ["cargos y encargos"] },
    { nombre: "Roles", href: "/admin/roles", encuentra: "Qué puede hacer cada rol.", guia: "admin-usuarios-roles" },
    { nombre: "Auditoría", href: "/auditoria", encuentra: "Ingresos, cambios de usuarios y cambios de configuración.", guia: "admin-auditoria" },
    { nombre: "Apariencia", href: "/admin/apariencia", encuentra: "El logo y los sellos del encabezado y el pie de página.", guia: "admin-apariencia-seguridad" },
    { nombre: "Seguridad", href: "/admin/seguridad", encuentra: "Reglas de contraseñas, intentos de ingreso y tipos de archivo permitidos.", guia: "admin-apariencia-seguridad" },
    { nombre: "Módulos", href: "/admin/modulos", encuentra: "Qué módulos ven los funcionarios y qué sitios públicos están encendidos.", guia: "admin-modulos" },
    { nombre: "Consecutivos", href: "/admin/consecutivos", encuentra: "El siguiente número de expedientes, conceptos, contratos, radicados y memorandos, por año.", guia: "admin-consecutivos" },
    { nombre: "Calendario laboral", href: "/admin/calendario-laboral", encuentra: "Jornada, festivos, días no laborados y días hábiles adicionales.", guia: "admin-calendario" },
    { nombre: "Procesos programados", href: "/admin/procesos", encuentra: "Las tareas automáticas de cada día y su resultado.", guia: "admin-apariencia-seguridad" },
    { nombre: "Correo institucional", href: "/admin/correo", encuentra: "Avisos que envía el SIC, sus plantillas, las cuentas de envío y el registro de lo enviado.", guia: "admin-apariencia-seguridad", tambien: ["correo"] },
    { nombre: "Asistente de ayuda", href: "/admin/asistente", encuentra: "Las preguntas que el asistente no supo responder.", guia: "admin-asistente" },
  ],
};

export type GrupoSecciones = { nombre: string; /** Una sola opción, a la vista en el menú. */ suelta: boolean; secciones: Seccion[] };

/** Las secciones de un módulo por grupo del menú, en su orden. Las que no tienen grupo salen solas. */
export function gruposDe(modulo: ConMenu, tiene: (c: Capacidad) => boolean = () => true): GrupoSecciones[] {
  const grupos: GrupoSecciones[] = [];
  for (const s of SECCIONES_MODULO[modulo]) {
    if (s.requiere && !tiene(s.requiere)) continue;
    const ultimo = grupos.at(-1);
    if (s.grupo && ultimo && !ultimo.suelta && ultimo.nombre === s.grupo) ultimo.secciones.push(s);
    else grupos.push({ nombre: s.grupo ?? s.nombre, suelta: !s.grupo, secciones: [s] });
  }
  return grupos;
}

export const donde = (s: Seccion) => (s.grupo && s.grupo !== s.nombre ? `${s.grupo} → ${s.nombre}` : s.nombre);
