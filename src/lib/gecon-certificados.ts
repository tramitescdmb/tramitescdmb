/**
 * GECON · Qué dicen los certificados de antecedentes que ya se cargan al expediente, y qué se puede consultar en línea.
 *
 * Solo la Procuraduría publica datos por cédula. Contraloría, Policía Nacional y REDAM solo responden en su página, con
 * verificación humana: para ellas se lee el PDF del certificado. «Sin registros» exige la frase oficial de la entidad y el
 * documento de la persona, y «registra», la frase contraria; cualquier otra cosa queda sin verificar, nunca se supone. Sin
 * dependencias del servidor.
 */
import { resumenAlertas, type AlertasDocumento, type ResumenAlertas } from "@/lib/gecon-alertas-externas";

export type ClaveCertificado = "antecedentes_disciplinarios" | "antecedentes_fiscales" | "antecedentes_judiciales" | "rnmc" | "delitos_sexuales" | "redam";

type EntidadCertificado = {
  clave: ClaveCertificado;
  entidad: string;
  tema: string;
  sitio: string;
  sinRegistros: RegExp;
  /** La Policía no dice «registra antecedentes judiciales» con una frase única: eso siempre lo lee una persona. */
  conRegistros: RegExp | null;
  siRegistra: string;
  siNoRegistra: string;
  efecto: string;
};

export const ENTIDADES_CERTIFICADO: readonly EntidadCertificado[] = [
  {
    clave: "antecedentes_disciplinarios",
    entidad: "Procuraduría",
    tema: "antecedentes disciplinarios",
    sitio: "https://apps.procuraduria.gov.co/webcert/inicio.aspx?tpo=1",
    sinRegistros: /\bNO REGISTRA SANCIONES NI INHABILIDADES VIGENTES\b/,
    conRegistros: /(?<!\bNO )\bREGISTRA (LAS SIGUIENTES|SANCIONES|INHABILIDADES)\b/,
    siRegistra: "Registra antecedentes disciplinarios",
    siNoRegistra: "No registra sanciones ni inhabilidades vigentes",
    efecto: "Una inhabilidad vigente impide contratar con el Estado (Ley 80 de 1993, art. 8).",
  },
  {
    clave: "antecedentes_fiscales",
    entidad: "Contraloría",
    tema: "responsables fiscales",
    sitio: "https://www.contraloria.gov.co/control-fiscal/responsabilidad-fiscal/certificado-de-antecedentes-fiscales",
    sinRegistros: /\bNO SE ENCUENTRA REPORTAD[OA] COMO RESPONSABLE FISCAL\b/,
    conRegistros: /(?<!\bNO )\bSE ENCUENTRA REPORTAD[OA] COMO RESPONSABLE FISCAL\b/,
    siRegistra: "Figura en el Boletín de Responsables Fiscales",
    siNoRegistra: "No figura en el Boletín de Responsables Fiscales",
    efecto: "La entidad no puede contratar con quien figure en el Boletín de Responsables Fiscales (Ley 610 de 2000, art. 60).",
  },
  {
    clave: "antecedentes_judiciales",
    entidad: "Policía Nacional",
    tema: "antecedentes judiciales",
    sitio: "https://antecedentes.policia.gov.co:7005/WebJudicial/",
    sinRegistros: /\bNO TIENE ASUNTOS PENDIENTES CON LAS AUTORIDADES JUDICIALES\b/,
    conRegistros: null,
    siRegistra: "Registra antecedentes judiciales",
    siNoRegistra: "No tiene asuntos pendientes con las autoridades judiciales",
    efecto: "La Policía usa la misma frase si la condena está extinguida o prescrita. Inhabilidades por condena: Constitución, art. 122, y Ley 80 de 1993, art. 8.",
  },
  {
    clave: "rnmc",
    entidad: "Policía Nacional",
    tema: "medidas correctivas (RNMC)",
    sitio: "https://srvcnpc.policia.gov.co/PSC/frm_cnp_consulta.aspx",
    sinRegistros: /\bNO TIENE MEDIDAS CORRECTIVAS PENDIENTES POR CUMPLIR\b/,
    conRegistros: /(?<!\bNO )\bTIENE MEDIDAS CORRECTIVAS PENDIENTES\b/,
    siRegistra: "Tiene medidas correctivas pendientes por cumplir",
    siNoRegistra: "No tiene medidas correctivas pendientes por cumplir",
    efecto: "Con una multa sin pagar seis meses después de impuesta no puede contratar con el Estado (Ley 1801 de 2016, art. 183).",
  },
  {
    clave: "delitos_sexuales",
    entidad: "Policía Nacional",
    tema: "inhabilidades por delitos sexuales contra menores",
    sitio: "https://inhabilidades.policia.gov.co:8080/",
    sinRegistros: /\bNO REGISTRA INHABILIDAD(ES)?\b/,
    conRegistros: /(?<!\bNO )\bREGISTRA INHABILIDAD(ES)?\b/,
    siRegistra: "Registra inhabilidad por delitos sexuales contra menores",
    siNoRegistra: "No registra inhabilidad por delitos sexuales contra menores",
    efecto: "Inhabilita para cargos u oficios con relación directa y habitual con menores (Ley 1918 de 2018).",
  },
  {
    clave: "redam",
    entidad: "REDAM",
    tema: "deudores alimentarios morosos",
    sitio: "https://registro.redam.gov.co",
    sinRegistros: /\bNO SE ENCUENTRA INSCRIT[OA] EN EL REGISTRO DE DEUDORES ALIMENTARIOS MOROSOS\b/,
    conRegistros: /(?<!\bNO )\bSE ENCUENTRA INSCRIT[OA] EN EL REGISTRO DE DEUDORES\b/,
    siRegistra: "Tiene inscripción en el registro de deudores alimentarios morosos",
    siNoRegistra: "No tiene inscripción en el registro de deudores alimentarios morosos",
    efecto: "No puede contratar con el Estado hasta quedar a paz y salvo (Ley 2097 de 2021, art. 6).",
  },
];

/** Lo que GECON consulta con la cédula o el NIT, para decirlo antes de consultar. */
export const CONSULTAS_EN_LINEA: readonly { fuente: string; que: string }[] = [
  { fuente: "Procuraduría (SIRI)", que: "sanciones disciplinarias e inhabilidades publicadas" },
  { fuente: "SECOP I y II", que: "multas y sanciones de contratos con entidades públicas" },
  { fuente: "Función Pública (SIGEP)", que: "si figura como Persona Expuesta Políticamente" },
  { fuente: "Cámaras de comercio", que: "registro mercantil y, con un NIT, el representante legal" },
];

export type EstadoCertificado = "SIN_REGISTROS" | "CON_REGISTROS" | "REVISAR" | "OTRO_DOCUMENTO" | "SIN_TEXTO" | "FALTA";
export type LecturaCertificado = { estado: EstadoCertificado; /** Fecha de expedición, AAAA-MM-DD. */ fecha: string | null };

const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

const normal = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/\s+/g, " ");

/** La fecha más reciente del texto que no sea futura: las normas y la expedición de la cédula son anteriores al certificado. */
export function fechaDelCertificado(texto: string, hoy: string): string | null {
  const t = normal(texto);
  const fechas: string[] = [];
  const agregar = (a: string, m: number, d: string) => {
    const dia = Number(d);
    if (m < 1 || m > 12 || dia < 1 || dia > 31) return;
    fechas.push(`${a}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`);
  };
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(20\d{2})(?!\d)/g)) agregar(m[3]!, Number(m[2]), m[1]!);
  for (const m of t.matchAll(new RegExp(`(?<!\\d)(\\d{1,2}) (?:DE )?(${MESES.join("|")}) (?:DEL? )?(20\\d{2})(?!\\d)`, "g"))) agregar(m[3]!, MESES.indexOf(m[2]!) + 1, m[1]!);
  return fechas.filter((f) => f <= hoy).sort().at(-1) ?? null;
}

/** El documento, con o sin puntos y ceros a la izquierda; un NIT puede traer su dígito de verificación. */
function mencionaDocumento(texto: string, documento: string): boolean {
  const digitos = documento.split("").join("[.,\\s]?");
  const dv = /^[89]\d{8}$/.test(documento) ? "(?:\\s?-?\\s?\\d)?" : "";
  return new RegExp(`(?<!\\d)0*${digitos}${dv}(?!\\d)`).test(texto);
}

export function leerCertificado(clave: ClaveCertificado, texto: string | null, documento: string, hoy: string): LecturaCertificado {
  const t = normal(texto ?? "");
  // Un escaneado sin texto a veces trae solo el rótulo o el número de página.
  if (t.replace(/[^A-Z]/g, "").length < 40) return { estado: "SIN_TEXTO", fecha: null };
  const fecha = fechaDelCertificado(t, hoy);
  if (!mencionaDocumento(t, documento)) return { estado: "OTRO_DOCUMENTO", fecha };
  const entidad = ENTIDADES_CERTIFICADO.find((e) => e.clave === clave)!;
  const limpio = entidad.sinRegistros.test(t);
  const registra = entidad.conRegistros?.test(t) ?? false;
  return { estado: limpio === registra ? "REVISAR" : limpio ? "SIN_REGISTROS" : "CON_REGISTROS", fecha };
}

export type CertificadoExpediente = LecturaCertificado & { clave: ClaveCertificado; documentoId: string | null };

export type ResultadoAntecedente = "REGISTRA" | "NO_REGISTRA" | "SIN_VERIFICAR";
export type FilaAntecedente = {
  clave: ClaveCertificado | "multas_secop";
  titulo: string;
  resultado: ResultadoAntecedente;
  /** Null si no se ha verificado. */
  conclusion: string | null;
  /** De dónde sale la conclusión. */
  soporte: string;
  fecha: string | null;
  efecto: string;
  sitio: string | null;
  documentoId: string | null;
};

const SOPORTE: Record<EstadoCertificado, string> = {
  SIN_REGISTROS: "Según el certificado cargado",
  CON_REGISTROS: "Según el certificado cargado",
  REVISAR: "Abra el certificado: no trae la frase con que la entidad certifica que no hay registros",
  OTRO_DOCUMENTO: "El certificado cargado no menciona este número de documento",
  SIN_TEXTO: "El certificado es una imagen o un escaneado: GECON no lo puede leer, ábralo",
  FALTA: "Falta cargar el certificado",
};

/**
 * Una fila por antecedente: registra, no registra o sin verificar. `certificados` es null fuera de un expediente. La
 * Procuraduría y SECOP se responden en línea; un certificado con registros o que no se entiende pesa más que los datos abiertos.
 */
export function filasAntecedentes(a: AlertasDocumento, certificados: readonly CertificadoExpediente[] | null): FilaAntecedente[] {
  const filas = ENTIDADES_CERTIFICADO.map((e): FilaAntecedente => {
    const c = certificados?.find((x) => x.clave === e.clave);
    const fila: FilaAntecedente = {
      clave: e.clave,
      titulo: `${e.entidad}: ${e.tema}`,
      resultado: "SIN_VERIFICAR",
      conclusion: null,
      soporte: c ? SOPORTE[c.estado] : "No se puede consultar en línea desde GECON: se verifica con el certificado",
      fecha: c?.fecha ?? null,
      efecto: e.efecto,
      sitio: e.sitio,
      documentoId: c?.documentoId ?? null,
    };
    if (c?.estado === "CON_REGISTROS") return { ...fila, resultado: "REGISTRA", conclusion: e.siRegistra };
    if (c?.estado === "SIN_REGISTROS" && e.clave !== "antecedentes_disciplinarios") return { ...fila, resultado: "NO_REGISTRA", conclusion: e.siNoRegistra };
    if (e.clave !== "antecedentes_disciplinarios") return fila;

    const enLinea = resumenAlertas(a).tono;
    if (enLinea === "alerta") {
      return { ...fila, resultado: "REGISTRA", conclusion: e.siRegistra, soporte: "Según las sanciones publicadas por la Procuraduría (SIRI). Confirme en el certificado si siguen vigentes", fecha: null };
    }
    if (c?.estado === "SIN_REGISTROS") return { ...fila, resultado: "NO_REGISTRA", conclusion: e.siNoRegistra };
    if (enLinea === "incompleto") return { ...fila, soporte: c && c.estado !== "FALTA" ? fila.soporte : "La consulta en línea quedó incompleta" };
    if (c && (c.estado === "REVISAR" || c.estado === "OTRO_DOCUMENTO")) return fila;
    return {
      ...fila,
      resultado: "NO_REGISTRA",
      conclusion: "No registra sanciones ni inhabilidades publicadas",
      soporte: `Según los datos publicados por la Procuraduría (SIRI)${c?.estado === "FALTA" ? "; falta cargar el certificado" : ""}`,
      fecha: null,
    };
  });
  const multas = a.multas;
  filas.splice(1, 0, {
    clave: "multas_secop",
    titulo: "SECOP I y II: multas y sanciones de contratos",
    resultado: !multas.ok ? "SIN_VERIFICAR" : multas.datos.length > 0 ? "REGISTRA" : "NO_REGISTRA",
    conclusion: !multas.ok ? null : multas.datos.length > 0 ? "Registra multas o sanciones contractuales" : "No registra multas ni sanciones contractuales publicadas",
    soporte: multas.ok ? "Según los datos publicados por Colombia Compra Eficiente" : "SECOP no respondió: consulte de nuevo en unos minutos",
    fecha: null,
    efecto: "Una multa no inhabilita por sí sola; el incumplimiento reiterado sí (Ley 1474 de 2011, art. 90).",
    sitio: null,
    documentoId: null,
  });
  return filas;
}

/**
 * El resultado en una frase. Dentro de un expediente cuentan todas las entidades: solo es «bien» si ninguna registra y no
 * falta ninguna por verificar. Fuera de él responde lo que se consulta en línea.
 */
export function resumenAntecedentes(a: AlertasDocumento, certificados: readonly CertificadoExpediente[] | null): ResumenAlertas {
  if (!certificados) return resumenAlertas(a);
  const filas = filasAntecedentes(a, certificados);
  const registran = filas.filter((f) => f.resultado === "REGISTRA" && f.clave !== "multas_secop");
  const faltan = filas.filter((f) => f.resultado === "SIN_VERIFICAR");
  const porVerificar = faltan.length > 0 ? `Sin verificar: ${faltan.map((f) => f.titulo).join("; ")}.` : null;
  if (registran.length > 0) {
    return { tono: "alerta", titulo: `Registra antecedentes en: ${registran.map((f) => f.titulo).join("; ")}`, detalle: ["Revise el efecto legal antes de contratar.", porVerificar].filter(Boolean).join(" ") };
  }
  if (a.multas.ok && a.multas.datos.length > 0) return { tono: "aviso", titulo: "Registra multas o sanciones de contratos en SECOP", detalle: porVerificar };
  if (faltan.length > 0) {
    return { tono: "incompleto", titulo: `No registra antecedentes en lo verificado; ${faltan.length === 1 ? "falta 1 consulta" : `faltan ${faltan.length} consultas`} por verificar`, detalle: porVerificar };
  }
  return { tono: "bien", titulo: "No registra antecedentes en ninguna de las entidades verificadas", detalle: "Procuraduría, Contraloría, Policía Nacional, REDAM y SECOP." };
}
