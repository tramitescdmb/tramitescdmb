import { db } from "@/lib/db";

export type ProcesoProgramado = {
  clave: string;
  nombre: string;
  descripcion: string;
  horario: string;
  rutaManual?: string;
};

export const PROCESOS_PROGRAMADOS: ProcesoProgramado[] = [
  {
    clave: "sgdea-respaldo",
    nombre: "Copias de seguridad del SGDEA",
    descripcion: "Copia propia del SGDEA: sus tablas y sus documentos, con huella SHA-256 de cada archivo. También se hace a mano desde SGDEA → Administración → Copias de seguridad.",
    horario: "Todos los días, 1:30 a. m.",
  },
  {
    clave: "respaldo-diario",
    nombre: "Respaldo diario",
    descripcion:
      "Copia completa de la base de datos (verificada), configuración del servidor e inventario de los documentos del NAS, con huellas SHA-256, en la propia VM; copia externa cuando se configure. Lo ejecuta el servidor (deploy/bin/respaldo-diario.sh).",
    horario: "Todos los días, 1:00 a. m.",
  },
  {
    clave: "prueba-restauracion",
    nombre: "Prueba de restauración",
    descripcion:
      "Restaura el último respaldo en una base temporal, compara tablas y filas con producción, mide el tiempo y la borra. No toca la base real. Si falla, avisa por correo.",
    horario: "Día 1 de cada mes, 4:30 a. m.",
  },
  {
    clave: "almacenamiento",
    nombre: "Vigilancia del almacenamiento",
    descripcion:
      "Lee el espacio de las unidades configuradas en SGDEA → Administración → Almacenamiento (disco del servidor y almacenamiento de documentos) y avisa por correo al pasar los umbrales o si una unidad deja de responder. Lo ejecuta el servidor (tramites-almacenamiento.timer).",
    horario: "Cada 15 minutos",
  },
  {
    clave: "digitalizacion",
    nombre: "Digitalización desde escáneres",
    descripcion:
      "Revisa las carpetas donde los escáneres de red dejan lo escaneado, guarda cada documento, lee el rótulo del radicado o la hoja de digitalización y lo asigna; lo demás queda en la bandeja de digitalización. Se configura en SGDEA → Administración → Escáneres; lo que no trae código queda en Ventanilla única → Bandeja de digitalización.",
    horario: "Cada 10 minutos",
  },
  {
    clave: "ocr",
    nombre: "Reconocimiento de texto (OCR)",
    descripcion:
      "Reconoce el texto de los PDF escaneados y de las imágenes de radicados y expedientes para que la búsqueda por contenido los encuentre. Corre en el propio servidor, al cargar el documento y para los pendientes. Se gestiona en SGDEA → Administración → Reconocimiento de texto.",
    horario: "Al cargar y cada 10 minutos",
  },
  {
    clave: "disposicion-automatica",
    nombre: "Disposición final automática",
    descripcion:
      "Ejecuta la disposición final vencida de las series que la tienen activada en SGDEA → Administración → Complementos. Las eliminaciones y selecciones quedan en un acta con el responsable definido en la serie; respeta aplazamientos, transferencias sin confirmar y documentos archivados en un expediente.",
    horario: "Cada 10 minutos",
  },
  {
    clave: "preservacion",
    nombre: "Conversión a PDF/A",
    descripcion:
      "Genera la copia de preservación a largo plazo (PDF/A) de los PDF, imágenes y documentos de Word y Excel de radicados y expedientes, sin modificar el original. Corre en el propio servidor, al cargar el documento y para los pendientes. Se gestiona en SGDEA → Administración → Formatos de preservación.",
    horario: "Al cargar y cada 10 minutos",
  },
  {
    clave: "sinca",
    nombre: "Sincronización con SINCA 1.0",
    descripcion: "Trae las resoluciones nuevas o modificadas del sistema anterior y actualiza las estadísticas por NIT.",
    horario: "Todos los días, 2:00 a. m.",
  },
  {
    clave: "sinca-estudio",
    nombre: "Solicitudes en estudio por migrar",
    descripcion:
      "Trámites ambientales: vuelve a leer de SINCA 1.0 las solicitudes en estado «Estudio» (solo metadatos, solo lectura) para el menú «En estudio por migrar» y, con la misma lectura, completa las coordenadas de las resoluciones que no las tienen. La última etapa sale de la última carga de Oracle.",
    horario: "Todos los días, después de la sincronización con SINCA (2:00 a. m.)",
    rutaManual: "/api/tramites/en-estudio/actualizar",
  },
  {
    clave: "vital",
    nombre: "Sincronización con VITAL",
    descripcion: "Consulta las solicitudes de los trámites de VITAL de los últimos 45 días y detecta trámites nuevos.",
    horario: "Todos los días, 2:30 a. m.",
  },
  {
    clave: "secop",
    nombre: "Sincronización con SECOP II",
    descripcion:
      "GECON (aparte del SIC): actualiza el espejo de solo lectura de SECOP II, vincula contratistas y supervisores con su cuenta (por documento y por directorio activo), copia los datos de la ficha a sus contratistas y envía el resumen de alertas de GECON por correo.",
    horario: "Todos los días, 3:00 a. m.",
  },
  {
    clave: "directorio",
    nombre: "Sincronización con el directorio activo",
    descripcion:
      "Consulta por cédula las cuentas temporales del SIC: cuando ya tienen credenciales en el dominio, su usuario pasa al directorio activo con sus datos. Los contratistas de GECON se cruzan desde GECON.",
    horario: "Todos los días, 3:30 a. m.",
    rutaManual: "/api/usuarios/directorio/sincronizar",
  },
  {
    clave: "cargos",
    nombre: "Cargos y encargos",
    descripcion:
      "Aplica los nombramientos y encargos programados para hoy y, el día siguiente a la fecha de fin de un encargo, le devuelve el cargo al titular y al encargado su cargo anterior. Se registran en Usuarios → Cargos y encargos. Corre con la sincronización del directorio activo.",
    horario: "Todos los días, 3:30 a. m.",
    rutaManual: "/api/usuarios/cargos/procesar",
  },
  {
    clave: "flujos-vencimientos",
    nombre: "Vencimientos de flujos de trabajo",
    descripcion:
      "Revisa los pasos de flujo en curso de todos los módulos: los vencidos quedan marcados para su responsable o avanzan solos por la salida configurada.",
    horario: "Todos los días, 6:00 a. m.",
    rutaManual: "/api/flujos/vencimientos",
  },
  {
    clave: "mantenimiento-correo",
    nombre: "Mantenimiento del correo",
    descripcion:
      "Lee los informes de no entrega del buzón remitente y suprime las direcciones inexistentes, reintenta los correos que no salieron (hasta 4 intentos en 3 días), depura el registro y avisa al administrador de rebotes, descartes y claves por vencer.",
    horario: "Todos los días, 7:00 a. m.",
    rutaManual: "/api/correo/mantenimiento",
  },
  {
    clave: "captura-correo",
    nombre: "Captura de correo electrónico",
    descripcion:
      "Revisa la carpeta de radicación de cada buzón registrado en «Cuentas de correo» y registra como radicados solo los mensajes que se dejaron allí, cada uno como un solo documento y sin repetirlos; luego los mueve a la subcarpeta «Radicados». También se ejecuta a mano desde SGDEA → Administración → Cuentas de correo gestionadas.",
    horario: "Cada 10 minutos",
  },
  {
    clave: "pqrsd-portal",
    nombre: "Importación de PQRSD del portal web",
    descripcion:
      "Radica como comunicaciones de entrada las PQRSD del libro descargado del administrador de PQRDS del portal web, con su adjunto y sin repetir las ya radicadas. Se ejecuta a mano desde SGDEA → Administración → PQRSD del portal web.",
    horario: "A demanda",
  },
  {
    clave: "alertas-correo",
    nombre: "Alertas de vencimiento por correo",
    descripcion:
      "Envía a cada persona un solo correo con sus alertas nuevas (PQRSD, memorandos, pasos de flujo y firmas sin atender; GECON envía su propio resumen), según la matriz de notificaciones. Cada alerta se envía una vez por umbral.",
    horario: "Todos los días, 7:30 a. m.; sale solo en días hábiles dentro de la jornada laboral (si no, al comenzar la siguiente jornada hábil)",
    rutaManual: "/api/correo/alertas",
  },
  {
    clave: "alertas-correo-gecon",
    nombre: "Alertas de GECON por correo",
    descripcion:
      "Resumen de alertas de GECON (informes, plazos, SECOP II, flujos y firmas de GECON), aparte del resumen del SIC. Se arma después de la sincronización con SECOP II y sale solo en días hábiles dentro de la jornada laboral.",
    horario: "Todos los días, después de la sincronización con SECOP II; envío al comenzar la jornada hábil",
  },
];

function resumirResultado(resultado: unknown): { ok: boolean; resumen: string } {
  const ok = typeof resultado === "object" && resultado !== null && "ok" in resultado ? Boolean((resultado as { ok: unknown }).ok) : true;
  let texto: string;
  try {
    texto = JSON.stringify(resultado);
  } catch {
    texto = String(resultado);
  }
  return { ok, resumen: texto.length > 1500 ? `${texto.slice(0, 1500)}…` : texto };
}

export async function registrarEjecucion<T>(clave: string, origen: "programado" | "manual", ejecutadoPorId: string | null, tarea: () => Promise<T>): Promise<T> {
  const ejecucion = await db.ejecucionProceso.create({ data: { proceso: clave, origen, ejecutadoPorId } }).catch(() => null);
  try {
    const resultado = await tarea();
    if (ejecucion) {
      const { ok, resumen } = resumirResultado(resultado);
      await db.ejecucionProceso.update({ where: { id: ejecucion.id }, data: { fin: new Date(), ok, resumen } }).catch(() => {});
    }
    return resultado;
  } catch (err) {
    if (ejecucion) {
      await db.ejecucionProceso
        .update({ where: { id: ejecucion.id }, data: { fin: new Date(), ok: false, resumen: err instanceof Error ? err.message : String(err) } })
        .catch(() => {});
    }
    throw err;
  }
}

export async function ultimasEjecuciones(porProceso = 10) {
  const filas = await db.ejecucionProceso.findMany({ orderBy: { inicio: "desc" }, take: 300 });
  const mapa = new Map<string, typeof filas>();
  for (const f of filas) {
    const lista = mapa.get(f.proceso) ?? [];
    if (lista.length < porProceso) lista.push(f);
    mapa.set(f.proceso, lista);
  }
  return mapa;
}
