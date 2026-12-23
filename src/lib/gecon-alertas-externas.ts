/**
 * Alertas de GECON por cédula o NIT, con datos abiertos de datos.gov.co (el mismo portal de SECOP II):
 *   - sanciones de la Procuraduría (SIRI, iaeu-rcn6, diaria; solo personas, por cédula);
 *   - Personas Expuestas Políticamente registradas en el SIGEP (3qxn-uc22, trimestral), con el enlace a su hoja de vida;
 *   - multas y sanciones de contratos: SECOP I (4n4q-k399, por documento) y SECOP II (it5q-hg94, que solo identifica el
 *     contrato: se cruza con los contratos del documento en jbjy-vk9h);
 *   - registro mercantil de Confecámaras (c82u-588k, mensual). Con NIT, también se consulta al representante legal.
 * Solo lectura. Orientan la revisión: no reemplazan los certificados y no aprueban ni rechazan a nadie.
 */

/**
 * En pausa por decisión del usuario (23-dic-2026): GECON solo busca en SECOP II los datos del contratista. Con `false` no se
 * muestran ni se consultan los antecedentes, las alertas ni el aviso de lo que se consulta. Para reactivarlos, `true`.
 */
export const CONSULTAS_ANTECEDENTES_ACTIVAS: boolean = false;

const URL_BASE = "https://www.datos.gov.co/resource";
const SIRI = "iaeu-rcn6";
const PEP = "3qxn-uc22";
const RUES = "c82u-588k";
const MULTAS_SECOP_I = "4n4q-k399";
const MULTAS_SECOP_II = "it5q-hg94";
const CONTRATOS_SECOP_II = "jbjy-vk9h";
const LIMITE = 200;

type Fila = Record<string, unknown>;

/** Una fuente que no respondió nunca se muestra como «sin registros». */
export type Consulta<T> = { ok: true; datos: T } | { ok: false };

export type SancionSiri = {
  numeroSiri: string | null;
  sanciones: { nombre: string; duracion: string | null }[];
  fechaEfectos: string | null;
  autoridad: string | null;
  cargo: string | null;
  entidad: string | null;
};

export type CargoPep = {
  cargo: string | null;
  entidad: string | null;
  desde: string | null;
  hasta: string | null;
  /** Sigue en el cargo o se desvinculó hace menos de dos años (Decreto 1081 de 2015, art. 2.1.4.2.3). */
  vigente: boolean;
  hojaVidaSigep: string | null;
};

export type MatriculaMercantil = {
  razonSocial: string | null;
  estado: string | null;
  activa: boolean;
  camara: string | null;
  matricula: string | null;
  ultimoAnoRenovado: string | null;
  organizacion: string | null;
  representante: { nombre: string | null; documento: string | null } | null;
};

export type MultaContrato = {
  plataforma: "SECOP I" | "SECOP II";
  entidad: string | null;
  tipo: string;
  acto: string | null;
  contrato: string | null;
  valor: number | null;
  fecha: string | null;
};

export type AlertasPersona = { documento: string; sanciones: Consulta<SancionSiri[]>; pep: Consulta<CargoPep[]> };

export type AlertasDocumento = AlertasPersona & {
  multas: Consulta<MultaContrato[]>;
  mercantil: Consulta<MatriculaMercantil[]>;
  representante: (AlertasPersona & { nombre: string | null }) | null;
};

const texto = (v: unknown) => {
  const s = typeof v === "string" || typeof v === "number" ? String(v).trim().replace(/\s+/g, " ") : "";
  return s && !/^(na|n\/a|null|no ?disponible.*)$/i.test(s) ? s : null;
};

/** «22/04/2005» de SIRI a «2005-04-22». */
export function fechaSiri(v: unknown): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto(v) ?? "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

const fechaIso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

export function duracionSiri(f: Fila): string | null {
  const parte = (v: unknown, uno: string, varios: string) => {
    const n = Number(texto(v) ?? 0);
    return Number.isFinite(n) && n > 0 ? `${n} ${n === 1 ? uno : varios}` : null;
  };
  return [parte(f.duracion_anos, "año", "años"), parte(f.duracion_mes, "mes", "meses"), parte(f.duracion_dias, "día", "días")].filter(Boolean).join(", ") || null;
}

/** SIRI trae una fila por sanción y por instancia: se agrupan por número SIRI y no se repite la misma sanción. */
export function sancionesDesdeSiri(filas: Fila[]): SancionSiri[] {
  const grupos = new Map<string, SancionSiri>();
  filas.forEach((f, i) => {
    const numeroSiri = texto(f.numero_siri);
    const clave = numeroSiri ?? `fila-${i}`;
    const g = grupos.get(clave) ?? {
      numeroSiri,
      sanciones: [],
      fechaEfectos: fechaSiri(f.fecha_efectos_juridicos),
      autoridad: null,
      cargo: texto(f.cargo),
      entidad: texto(f.entidad_sancionado),
    };
    // Queda la autoridad de la última instancia que venga en los datos.
    g.autoridad = texto(f.autoridad) ?? g.autoridad;
    const nombre = texto(f.sanciones) ?? "Sanción sin descripción";
    const duracion = duracionSiri(f);
    if (!g.sanciones.some((s) => s.nombre === nombre && s.duracion === duracion)) g.sanciones.push({ nombre, duracion });
    grupos.set(clave, g);
  });
  return [...grupos.values()].sort((a, b) => (b.fechaEfectos ?? "").localeCompare(a.fechaEfectos ?? ""));
}

export function pepDesdeFilas(filas: Fila[], hoy = new Date()): CargoPep[] {
  const limite = new Date(Date.UTC(hoy.getUTCFullYear() - 2, hoy.getUTCMonth(), hoy.getUTCDate())).toISOString().slice(0, 10);
  return filas
    .map((f) => {
      const hasta = fechaIso(f.fecha_desvinculacion);
      const url = texto((f.enlace_hoja_vida_sigep as { url?: unknown } | undefined)?.url);
      return {
        cargo: texto(f.denominacion_cargo),
        entidad: texto(f.nombre_entidad),
        desde: fechaIso(f.fecha_vinculacion),
        hasta,
        vigente: !hasta || hasta >= limite,
        // «0-0-0» es el relleno de la fuente cuando la hoja de vida no está publicada.
        hojaVidaSigep: url && /^https:\/\/www1?\.funcionpublica\.gov\.co\//.test(url) && !url.endsWith("/0-0-0") ? url : null,
      };
    })
    .sort((a, b) => (b.desde ?? "").localeCompare(a.desde ?? ""));
}

const documentoReal = (v: unknown) => {
  const d = (texto(v) ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return d.length >= 5 ? d : null;
};

/** Matrículas activas primero y, entre ellas, la renovada más recientemente. */
export function matriculasDesdeFilas(filas: Fila[]): MatriculaMercantil[] {
  return filas
    .map((f) => {
      const estado = texto(f.estado_matricula);
      const nombre = texto(f.representante_legal);
      const documento = documentoReal(f.num_identificacion_representante_legal);
      const ano = texto(f.ultimo_ano_renovado);
      return {
        razonSocial: texto(f.razon_social),
        estado,
        activa: estado === "ACTIVA",
        camara: texto(f.camara_comercio),
        matricula: texto(f.matricula),
        ultimoAnoRenovado: ano && /^[12]\d{3}$/.test(ano) ? ano : null,
        organizacion: texto(f.organizacion_juridica),
        representante: nombre || documento ? { nombre, documento } : null,
      };
    })
    .sort((a, b) => Number(b.activa) - Number(a.activa) || (b.ultimoAnoRenovado ?? "").localeCompare(a.ultimoAnoRenovado ?? ""));
}

/** Dígito de verificación de un NIT (Orden Administrativa 4 de 1989 de la DIAN). */
export function digitoVerificacion(nit: string): number {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const suma = [...nit].reverse().reduce((t, d, i) => t + Number(d) * pesos[i]!, 0) % 11;
  return suma > 1 ? 11 - suma : suma;
}

/** SECOP I trae el documento como lo escribió cada entidad: con puntos, con guion o con el dígito de verificación pegado. */
export function mismoDocumento(valor: unknown, documento: string): boolean {
  const v = (texto(valor) ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return v === documento || (/^[89]\d{8}$/.test(documento) && v === `${documento}${digitoVerificacion(documento)}`);
}

const pesosPositivos = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const definido = (v: unknown) => {
  const s = texto(v);
  return s && !/^no definido$/i.test(s) ? s : null;
};

export function multasSecopI(filas: Fila[], documento: string): MultaContrato[] {
  return filas
    .filter((f) => mismoDocumento(f.documento_contratista, documento))
    .map((f) => ({
      plataforma: "SECOP I",
      entidad: definido(f.nombre_entidad),
      tipo: "Multa o sanción",
      acto: definido(f.numero_de_resolucion),
      contrato: definido(f.numero_de_contrato),
      valor: pesosPositivos(f.valor_sancion),
      fecha: fechaIso(f.fecha_de_firmeza) ?? fechaIso(f.fecha_de_publicacion),
    }));
}

export function multasSecopII(filas: Fila[]): MultaContrato[] {
  return filas.map((f) => {
    const tipo = definido(f.tipo_de_sancion);
    return {
      plataforma: "SECOP II",
      entidad: definido(f.nombre_entidad_creadora),
      tipo: (tipo === "Otro" ? definido(f.descripcion_otro_tipo_de) : tipo) ?? "Multa o sanción",
      acto: definido(f.numero_de_acto),
      contrato: definido(f.referencia_proceso),
      valor: pesosPositivos(f.valor),
      fecha: fechaIso(f.fecha_evento),
    };
  });
}

/** Solo cuentan las publicadas: el conjunto también trae borradores y sanciones rechazadas o en espera. */
async function multasDeSecopII(documento: string): Promise<Consulta<MultaContrato[]>> {
  const publicadas = await consultar(MULTAS_SECOP_II, "starts_with(estado, 'Publicado')", (f) => f, 5000);
  if (!publicadas.ok) return publicadas;
  const ids = [...new Set(publicadas.datos.map((f) => String(f.id_contrato ?? "")).filter((x) => /^[A-Z0-9.]+$/.test(x)))];
  if (ids.length === 0) return { ok: true, datos: [] };
  // El código de proveedor de este conjunto no coincide con el de los contratos: el cruce es por contrato.
  const suyos = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const lista = ids.slice(i, i + 200).map((x) => `'${x}'`).join(",");
    const r = await consultar(CONTRATOS_SECOP_II, `documento_proveedor='${documento}' AND id_contrato in(${lista})`, (f) => f.map((x) => String(x.id_contrato)));
    if (!r.ok) return r;
    r.datos.forEach((x) => suyos.add(x));
  }
  return { ok: true, datos: multasSecopII(publicadas.datos.filter((f) => suyos.has(String(f.id_contrato)))) };
}

async function multasDe(documento: string): Promise<Consulta<MultaContrato[]>> {
  // «7%6%2…» encuentra el documento con cualquier separador; mismoDocumento descarta los demás.
  const [uno, dos] = await Promise.all([
    consultar(MULTAS_SECOP_I, `documento_contratista like '%${documento.split("").join("%")}%'`, (f) => multasSecopI(f, documento), 5000),
    multasDeSecopII(documento),
  ]);
  if (uno.ok && dos.ok) return { ok: true, datos: [...uno.datos, ...dos.datos].sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "")) };
  // Con una fuente caída no se puede decir «sin multas», pero sí mostrar las que se encontraron.
  const encontradas = [...(uno.ok ? uno.datos : []), ...(dos.ok ? dos.datos : [])];
  return encontradas.length > 0 ? { ok: true, datos: encontradas } : { ok: false };
}

async function consultar<T>(conjunto: string, where: string, convertir: (filas: Fila[]) => T, limite = LIMITE): Promise<Consulta<T>> {
  try {
    const q = new URLSearchParams({ $where: where, $limit: String(limite) });
    const token = process.env.SOCRATA_APP_TOKEN?.trim();
    const res = await fetch(`${URL_BASE}/${conjunto}.json?${q}`, {
      headers: token ? { "X-App-Token": token } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const filas: unknown = await res.json();
    if (!Array.isArray(filas)) throw new Error("respuesta inesperada");
    return { ok: true, datos: convertir(filas as Fila[]) };
  } catch (err) {
    console.error(`[gecon-alertas] ${conjunto}:`, err instanceof Error ? err.message : err);
    return { ok: false };
  }
}

async function alertasDePersona(doc: string): Promise<AlertasPersona> {
  const [sanciones, pep] = await Promise.all([
    // SIRI guarda el documento con espacios al final (15 caracteres): sin trim, la igualdad nunca encuentra a nadie.
    consultar(SIRI, `trim(numero_identificacion)='${doc}'`, sancionesDesdeSiri),
    consultar(PEP, `numero_documento=${doc}`, (f) => pepDesdeFilas(f)),
  ]);
  return { documento: doc, sanciones, pep };
}

/** `documento` ya validado con documentoValido (solo dígitos). */
export async function consultarAlertas(documento: string): Promise<AlertasDocumento> {
  if (!/^\d{5,15}$/.test(documento)) throw new Error("Documento no válido.");
  const [persona, multas, mercantil] = await Promise.all([
    alertasDePersona(documento),
    multasDe(documento),
    consultar(RUES, `numero_identificacion='${documento}' OR nit='${documento}'`, matriculasDesdeFilas),
  ]);
  const rl = mercantil.ok ? mercantil.datos.find((m) => m.representante?.documento && m.representante.documento !== documento)?.representante : null;
  const representante = rl?.documento ? { ...(await alertasDePersona(rl.documento)), nombre: rl.nombre } : null;
  return { documento, sanciones: persona.sanciones, pep: persona.pep, multas, mercantil, representante };
}

export type ResumenAlertas = { tono: "alerta" | "aviso" | "bien" | "incompleto"; titulo: string; detalle: string | null };

/**
 * Resultado en una frase. Solo es «bien» si la Procuraduría respondió por todas las personas que había que revisar;
 * SIRI publica personas, no empresas: con un NIT cuenta el representante legal.
 */
export function resumenAlertas(a: AlertasDocumento): ResumenAlertas {
  const esEmpresa = /^[89]\d{8}$/.test(a.documento);
  const personas: AlertasPersona[] = [a, ...(a.representante ? [a.representante] : [])];
  if (personas.some((p) => p.sanciones.ok && p.sanciones.datos.length > 0)) {
    return { tono: "alerta", titulo: "Registra antecedentes disciplinarios en la Procuraduría", detalle: "Verifique en el certificado si la sanción o inhabilidad sigue vigente antes de contratar." };
  }
  if (personas.some((p) => !p.sanciones.ok)) {
    return { tono: "incompleto", titulo: "Consulta incompleta: la Procuraduría no respondió", detalle: "No se puede afirmar que no tenga sanciones. Consulte de nuevo en unos minutos." };
  }
  if (esEmpresa && !a.representante) {
    return {
      tono: "incompleto",
      titulo: "Consulta incompleta: no se pudo revisar al representante legal",
      detalle: "La Procuraduría publica sanciones de personas, no de empresas. Consulte la cédula del representante legal.",
    };
  }
  if (a.multas.ok && a.multas.datos.length > 0) {
    return {
      tono: "aviso",
      titulo: "Registra multas o sanciones de contratos en SECOP",
      detalle: `${esEmpresa ? "El representante legal no" : "No"} registra sanciones publicadas en la Procuraduría. Revise si las multas configuran la inhabilidad por incumplimiento reiterado (Ley 1474 de 2011, art. 90).`,
    };
  }
  const pep = personas.some((p) => p.pep.ok && p.pep.datos.some((c) => c.vigente));
  const sinPep = personas.every((p) => p.pep.ok);
  return {
    tono: "bien",
    titulo: esEmpresa ? "El representante legal no registra sanciones ni inhabilidades publicadas en la Procuraduría" : "No registra sanciones ni inhabilidades publicadas en la Procuraduría",
    detalle:
      [
        a.multas.ok ? "Sin multas ni sanciones de contratos publicadas en SECOP." : "No se pudo revisar si tiene multas en SECOP.",
        pep ? "Figura como Persona Expuesta Políticamente: no es una sanción." : sinPep ? "Tampoco figura como Persona Expuesta Políticamente vigente." : null,
      ]
        .filter(Boolean)
        .join(" "),
  };
}
