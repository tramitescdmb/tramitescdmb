/**
 * Alertas de GECON por cédula o NIT, con datos abiertos de datos.gov.co (el mismo portal de SECOP II):
 *   - sanciones de la Procuraduría (SIRI, iaeu-rcn6, diaria; solo personas, por cédula);
 *   - Personas Expuestas Políticamente registradas en el SIGEP (3qxn-uc22, trimestral), con el enlace a su hoja de vida;
 *   - registro mercantil de Confecámaras (c82u-588k, mensual). Con NIT, también se consulta al representante legal.
 * Solo lectura. Orientan la revisión: no reemplazan los certificados y no aprueban ni rechazan a nadie.
 */

const URL_BASE = "https://www.datos.gov.co/resource";
const SIRI = "iaeu-rcn6";
const PEP = "3qxn-uc22";
const RUES = "c82u-588k";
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

export type AlertasPersona = { documento: string; sanciones: Consulta<SancionSiri[]>; pep: Consulta<CargoPep[]> };

export type AlertasDocumento = AlertasPersona & {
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

async function consultar<T>(conjunto: string, where: string, convertir: (filas: Fila[]) => T): Promise<Consulta<T>> {
  try {
    const q = new URLSearchParams({ $where: where, $limit: String(LIMITE) });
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
  const [persona, mercantil] = await Promise.all([
    alertasDePersona(documento),
    consultar(RUES, `numero_identificacion='${documento}' OR nit='${documento}'`, matriculasDesdeFilas),
  ]);
  const rl = mercantil.ok ? mercantil.datos.find((m) => m.representante?.documento && m.representante.documento !== documento)?.representante : null;
  const representante = rl?.documento ? { ...(await alertasDePersona(rl.documento)), nombre: rl.nombre } : null;
  return { documento, sanciones: persona.sanciones, pep: persona.pep, mercantil, representante };
}

export type ResumenAlertas = { tono: "alerta" | "bien" | "incompleto"; titulo: string; detalle: string | null };

/**
 * Resultado en una frase. Solo es «bien» si la Procuraduría respondió por todas las personas que había que revisar;
 * SIRI publica personas, no empresas: con un NIT cuenta el representante legal.
 */
export function resumenAlertas(a: AlertasDocumento): ResumenAlertas {
  const esEmpresa = /^[89]\d{8}$/.test(a.documento);
  const personas: AlertasPersona[] = [a, ...(a.representante ? [a.representante] : [])];
  if (personas.some((p) => p.sanciones.ok && p.sanciones.datos.length > 0)) {
    return { tono: "alerta", titulo: "Tiene sanciones publicadas en la Procuraduría", detalle: "Revise el detalle y el certificado antes de continuar." };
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
  const pep = personas.some((p) => p.pep.ok && p.pep.datos.some((c) => c.vigente));
  const sinPep = personas.every((p) => p.pep.ok);
  return {
    tono: "bien",
    titulo: esEmpresa ? "El representante legal no tiene sanciones ni inhabilidades publicadas en la Procuraduría" : "No tiene sanciones ni inhabilidades publicadas en la Procuraduría",
    detalle: pep ? "Figura como Persona Expuesta Políticamente: no es una sanción." : sinPep ? "Tampoco figura como Persona Expuesta Políticamente vigente." : null,
  };
}
