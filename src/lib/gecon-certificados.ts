/**
 * GECON · Qué se puede consultar en línea con la cédula o el NIT, y qué dicen los certificados cargados al expediente.
 *
 * Solo la Procuraduría publica datos por cédula. Contraloría, Policía Nacional y REDAM solo responden en su página, con
 * verificación humana: para ellas solo se lee el PDF del certificado, que no equivale a verificarlo. «Sin registros» exige la frase oficial de la entidad y el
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
  /** Fecha del PDF leído. */
  fecha: string | null;
  efecto: string;
  sitio: string | null;
  documentoId: string | null;
};

const SOPORTE: Record<EstadoCertificado, string> = {
  SIN_REGISTROS: "GECON solo leyó el PDF cargado, no lo confirmó con la entidad",
  CON_REGISTROS: "GECON solo leyó el PDF cargado, no lo confirmó con la entidad",
  REVISAR: "El PDF cargado no trae la frase con que la entidad certifica que no hay registros. Ábralo",
  OTRO_DOCUMENTO: "El PDF cargado no menciona este número de documento. Ábralo",
  SIN_TEXTO: "El PDF cargado es una imagen o un escaneado y GECON no lo puede leer",
  FALTA: "Falta cargar el certificado. GECON no puede consultar esta entidad en línea",
};

/**
 * Una fila por antecedente. «Registra» y «No registra» son solo para lo consultado en la fuente oficial (Procuraduría y
 * SECOP). Leer un PDF no es verificar, porque puede estar alterado: lo que dice se muestra como dato y la fila sigue «sin
 * verificar» (decisión del usuario, 23-dic-2026). `certificados` es null fuera de un expediente.
 */
export function filasAntecedentes(a: AlertasDocumento, certificados: readonly CertificadoExpediente[] | null): FilaAntecedente[] {
  const filas = ENTIDADES_CERTIFICADO.map((e): FilaAntecedente => {
    const c = certificados?.find((x) => x.clave === e.clave);
    const dice = c?.estado === "CON_REGISTROS" ? e.siRegistra : c?.estado === "SIN_REGISTROS" ? e.siNoRegistra : null;
    const fila: FilaAntecedente = {
      clave: e.clave,
      titulo: `${e.entidad}: ${e.tema}`,
      resultado: "SIN_VERIFICAR",
      conclusion: dice && `El PDF cargado dice: «${dice}»`,
      soporte: c ? SOPORTE[c.estado] : "GECON no puede consultar esta entidad en línea",
      fecha: c?.fecha ?? null,
      efecto: e.efecto,
      sitio: e.sitio,
      documentoId: c?.documentoId ?? null,
    };
    if (e.clave !== "antecedentes_disciplinarios") return fila;

    const enLinea = resumenAlertas(a).tono;
    if (enLinea === "alerta") {
      return { ...fila, resultado: "REGISTRA", conclusion: e.siRegistra, soporte: "Consultado en los datos publicados por la Procuraduría (SIRI). Confirme en el sitio oficial si la sanción sigue vigente", fecha: null };
    }
    if (enLinea === "incompleto") return { ...fila, soporte: "La consulta en línea quedó incompleta" };
    // El PDF contradice los datos publicados: no se afirma nada hasta que alguien lo confirme.
    if (c?.estado === "CON_REGISTROS") return fila;
    return {
      ...fila,
      resultado: "NO_REGISTRA",
      conclusion: "No registra sanciones ni inhabilidades publicadas",
      soporte: "Consultado en los datos publicados por la Procuraduría (SIRI)",
      fecha: null,
    };
  });
  const multas = a.multas;
  filas.splice(1, 0, {
    clave: "multas_secop",
    titulo: "SECOP I y II: multas y sanciones de contratos",
    resultado: !multas.ok ? "SIN_VERIFICAR" : multas.datos.length > 0 ? "REGISTRA" : "NO_REGISTRA",
    conclusion: !multas.ok ? null : multas.datos.length > 0 ? "Registra multas o sanciones contractuales" : "No registra multas ni sanciones contractuales publicadas",
    soporte: multas.ok ? "Consultado en los datos publicados por Colombia Compra Eficiente" : "SECOP no respondió: consulte de nuevo en unos minutos",
    fecha: null,
    efecto: "Una multa no inhabilita por sí sola; el incumplimiento reiterado sí (Ley 1474 de 2011, art. 90).",
    sitio: null,
    documentoId: null,
  });
  return filas;
}

const NO_EN_LINEA = "Contraloría, Policía Nacional y REDAM no se consultan en línea: siguen sin verificar.";

/** El resultado de lo consultado en línea, siempre con lo que falta por verificar. Un PDF que reporta antecedentes también alerta. */
export function resumenAntecedentes(a: AlertasDocumento, certificados: readonly CertificadoExpediente[] | null): ResumenAlertas {
  const enLinea = resumenAlertas(a);
  const reportan = ENTIDADES_CERTIFICADO.filter((e) => certificados?.some((c) => c.clave === e.clave && c.estado === "CON_REGISTROS"));
  if (enLinea.tono !== "alerta" && reportan.length > 0) {
    return {
      tono: "alerta",
      titulo: `Un PDF cargado reporta antecedentes: ${reportan.map((e) => `${e.entidad}, ${e.tema}`).join("; ")}`,
      detalle: `Confírmelo en el sitio oficial antes de contratar. ${NO_EN_LINEA}`,
    };
  }
  return { ...enLinea, detalle: [enLinea.detalle, NO_EN_LINEA].filter(Boolean).join(" ") };
}
