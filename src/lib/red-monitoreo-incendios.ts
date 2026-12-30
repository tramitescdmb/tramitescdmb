import { kilometrosAJurisdiccion, municipioEnJurisdiccion, veredaEnJurisdiccion } from "@/lib/jurisdiccion-cdmb-servidor";
import { diasEntre, sumarDias } from "@/lib/red-monitoreo";
import historico from "@/lib/red-monitoreo-incendios-historico.json";

/**
 * Incendios que detecta el satélite NOAA-20 (sensor VIIRS) a 300 km o menos de la jurisdicción de la CDMB, contados por día y
 * por celdas de medio grado, y uno por uno los que caen dentro de ella. El archivo histórico lo arma
 * scripts/red-monitoreo/incendios-historicos.mjs; los últimos siete días se leen del archivo abierto de la NASA y, con una clave
 * gratuita de FIRMS (`FIRMS_MAP_KEY` en el .env), también el resto del año en curso. La consulta no lleva ningún dato de la CDMB.
 */
/** Kilómetros desde el límite de la jurisdicción. */
export const RADIO = 300;
export const RADIO_CERCA = 100;
/** Días que se suman: el humo de un incendio sigue en la región después de apagado. */
export const DIAS_INCENDIOS = 5;
export const ARCHIVO = { desde: historico.desde, hasta: historico.hasta };
/** Detecciones que reúne el archivo: en toda la región consultada y dentro de los 13 municipios. */
export const totalesArchivo = () => ({
  region: Object.values(historico.dias).reduce((t, dia) => t + dia.split(" ").reduce((n, x) => n + Number(x.split(":")[1]), 0), 0),
  jurisdiccion: historico.puntos.length,
});
const FUENTE = "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_America_7d.csv";
const API = "https://firms.modaps.eosdis.nasa.gov/api";
/** Oeste, sur, este y norte: la jurisdicción y 300 km alrededor. */
const RECUADRO = "-76.5,4,-70,10.5";
/** La NASA entrega hasta cinco días por pedido. */
const DIAS_POR_PEDIDO = 5;
const PEDIDOS_A_LA_VEZ = 4;

/** Una detección dentro de la jurisdicción. `hora` es la de Colombia; `vereda` falta en los cascos urbanos y en los vacíos de la capa del DANE. */
export type PuntoIncendio = { lat: number; lon: number; fecha: string; hora: string; municipio: string; vereda: string | null };
/** Detecciones de un día: por celda («latitud,longitud» de la esquina, en medios grados) y, una por una, las de la jurisdicción. */
export type DiaIncendios = { celdas: Record<string, number>; puntos: PuntoIncendio[] };
export type Incendios = {
  dias: Map<string, DiaIncendios>;
  /** Días completos leídos de la NASA después del archivo anual; null si no ha respondido. */
  reciente: { desde: string; hasta: string } | null;
  consultado: string | null;
  /** Por qué faltan días del año en curso: no hay clave de la NASA, se están pidiendo o la NASA no los entregó. */
  falta: "clave" | "cargando" | "nasa" | null;
};

const centroCelda = (celda: string): [number, number] => {
  const [a, b] = celda.split(",").map(Number);
  return [a / 2 + 0.25, b / 2 + 0.25];
};
const DISTANCIAS = new Map(historico.celdas.map((c) => [c, kilometrosAJurisdiccion(...centroCelda(c))]));
const FIJAS = new Set(historico.fijas);

/** La NASA da el día y la hora UTC («0514»); aquí quedan en hora de Colombia. */
function enColombia(dia: string, hora: string): Pick<PuntoIncendio, "fecha" | "hora"> {
  const h = hora.padStart(4, "0");
  const local = new Date(Date.parse(`${dia}T${h.slice(0, 2)}:${h.slice(2)}:00Z`) - 5 * 3_600_000).toISOString();
  return { fecha: local.slice(0, 10), hora: local.slice(11, 16) };
}

const delArchivo = () => {
  const puntos = Map.groupBy(historico.puntos as [string, string, number, number, string, string | null][], (p) => p[0]);
  return new Map<string, DiaIncendios>(
    Object.entries(historico.dias).map(([dia, texto]) => [
      dia,
      {
        celdas: Object.fromEntries(texto.split(" ").map((t) => t.split(":").map(Number)).map(([i, n]) => [historico.celdas[i], n])),
        puntos: (puntos.get(dia) ?? []).map(([, hora, lat, lon, municipio, vereda]) => ({ lat, lon, ...enColombia(dia, hora), municipio, vereda })),
      },
    ]),
  );
};

/** Lee el archivo de siete días de la NASA con las mismas reglas del histórico: sin confianza baja y sin fuentes fijas. */
export function leerRecientes(csv: string): Record<string, DiaIncendios> {
  const [cabeza, ...filas] = csv.trim().split(/\r?\n/);
  const columnas = cabeza.split(",");
  const [la, lo, dia, hora, confianza] = ["latitude", "longitude", "acq_date", "acq_time", "confidence"].map((c) => columnas.indexOf(c));
  // Solo la versión procesada la trae: 0 es vegetación; lo demás son volcanes, industria o teas de gas.
  const tipo = columnas.indexOf("type");
  if ([la, lo, dia, hora, confianza].includes(-1)) throw new Error("El archivo de incendios de la NASA cambió de formato");
  const salida: Record<string, DiaIncendios> = {};
  for (const fila of filas) {
    const v = fila.split(",");
    const [x, y] = [Number(v[la]), Number(v[lo])];
    if (!/^\d{4}-\d\d-\d\d$/.test(v[dia] ?? "")) continue;
    const delDia = (salida[v[dia]] ??= { celdas: {}, puntos: [] });
    const celda = `${Math.floor(x * 2)},${Math.floor(y * 2)}`;
    if ((tipo !== -1 && v[tipo] !== "0") || v[confianza].startsWith("l") || !DISTANCIAS.has(celda) || FIJAS.has(`${Math.round(x * 50)},${Math.round(y * 50)}`)) continue;
    delDia.celdas[celda] = (delDia.celdas[celda] ?? 0) + 1;
    const municipio = DISTANCIAS.get(celda)! < RADIO_CERCA ? municipioEnJurisdiccion(x, y) : null;
    if (municipio) delDia.puntos.push({ lat: x, lon: y, ...enColombia(v[dia], v[hora]), municipio, vereda: veredaEnJurisdiccion(x, y, municipio) });
  }
  return salida;
}

type Lectura = { dias: Record<string, DiaIncendios>; consultado: string };
/** Días seguidos, ya completos, traídos con la clave de la NASA. */
type Atrasados = { desde: string; hasta: string; dias: Record<string, DiaIncendios> };
const VIGENCIA = 3 * 3_600_000;
/** Si la NASA no responde, no se vuelve a intentar antes de este tiempo. */
const REINTENTO = 2 * 60_000;
/** Con clave son decenas de pedidos: tras una falla se espera más. */
const REINTENTO_CLAVE = 30 * 60_000;
/** Lo que una pantalla espera la primera lectura. Después abre sin ella, y la consulta sigue por su cuenta. */
const ESPERA = 4000;
/** Los últimos días se vuelven a pedir, porque la NASA puede completar su procesamiento. */
const REVISION = 10;
type Memoria = { lectura: Lectura | null; proxima: number; enCurso: Promise<void> | null; atrasados: Atrasados | null; completando: Promise<void> | null; proximaClave: number };
// En `globalThis`: el servidor puede cargar este módulo una vez por cada pantalla.
const memoria = globalThis as typeof globalThis & { incendiosNasa?: Memoria };

const clave = () => process.env.FIRMS_MAP_KEY?.trim() || null;

/** Los errores nunca llevan la dirección consultada, porque incluye la clave. */
async function pedir(url: string): Promise<string> {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
  return r.text();
}

async function consultar(): Promise<Lectura> {
  return { dias: leerRecientes(await pedir(FUENTE)), consultado: new Date().toISOString() };
}

export type Pedido = { fuente: string; desde: string; dias: number };

/**
 * Los pedidos que cubren de `desde` a `hasta` según las fechas que la NASA declara disponibles. La versión procesada (SP) llega
 * con meses de retraso y la casi inmediata (NRT) la completa; el último día de esta todavía está incompleto.
 */
export function planPedidos(disponibles: string, desde: string, hasta: string): Pedido[] {
  const fechas = new Map(disponibles.trim().split(/\r?\n/).map((f) => f.split(",")).map(([fuente, min, max]) => [fuente, { min, max }]));
  const salida: Pedido[] = [];
  let sigue = desde;
  for (const [fuente, incompletos] of [["VIIRS_NOAA20_SP", 0], ["VIIRS_NOAA20_NRT", 1]] as const) {
    const f = fechas.get(fuente);
    if (!f?.max) continue;
    // Si entre las dos versiones quedara un hueco, solo se pide lo más reciente, para no contar como días sin incendios los que faltan.
    if (f.min > sigue) {
      salida.length = 0;
      sigue = f.min;
    }
    const ultimo = sumarDias(f.max, -incompletos);
    const fin = ultimo < hasta ? ultimo : hasta;
    while (sigue <= fin) {
      const dias = Math.min(DIAS_POR_PEDIDO, diasEntre(sigue, fin));
      salida.push({ fuente, desde: sigue, dias });
      sigue = sumarDias(sigue, dias);
    }
  }
  return salida;
}

/** Trae los días que van del archivo anual a ayer. La primera vez es todo el año; después, solo los más recientes. */
async function completar(llave: string, previo: Atrasados | null): Promise<Atrasados | null> {
  const ayer = sumarDias(new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }), -1);
  const primero = sumarDias(ARCHIVO.hasta, 1);
  const revisar = previo ? sumarDias(previo.hasta, 1 - REVISION) : primero;
  const pedidos = planPedidos(await pedir(`${API}/data_availability/csv/${llave}/ALL`), revisar > primero ? revisar : primero, ayer);
  if (!pedidos.length) return previo;
  const dias: Record<string, DiaIncendios> = {};
  for (let k = 0; k < pedidos.length; k += PEDIDOS_A_LA_VEZ) {
    await Promise.all(
      pedidos.slice(k, k + PEDIDOS_A_LA_VEZ).map(async (p) => {
        const leidos = leerRecientes(await pedir(`${API}/area/csv/${llave}/${p.fuente}/${RECUADRO}/${p.dias}/${p.desde}`));
        // Un día pedido sin filas es un día sin detecciones, y también cuenta.
        for (let d = 0; d < p.dias; d++) {
          const dia = sumarDias(p.desde, d);
          dias[dia] = leidos[dia] ?? { celdas: {}, puntos: [] };
        }
      }),
    );
  }
  const ultimo = pedidos[pedidos.length - 1];
  return { desde: previo?.desde ?? pedidos[0].desde, hasta: sumarDias(ultimo.desde, ultimo.dias - 1), dias: { ...previo?.dias, ...dias } };
}

/** Pide lo que ya venció, sin esperarlo. Mientras llega lo nuevo se usa lo anterior. */
export function prepararIncendios() {
  const m = (memoria.incendiosNasa ??= { lectura: null, proxima: 0, enCurso: null, atrasados: null, completando: null, proximaClave: 0 });
  if (!m.enCurso && Date.now() >= m.proxima) {
    m.enCurso = consultar()
      .then((lectura) => {
        m.lectura = lectura;
        m.proxima = Date.now() + VIGENCIA;
      })
      .catch((e) => {
        m.proxima = Date.now() + REINTENTO;
        console.error("Incendios: sin respuesta de la NASA", e instanceof Error ? e.message : e);
      })
      .finally(() => {
        m.enCurso = null;
      });
  }
  const llave = clave();
  if (llave && !m.completando && Date.now() >= m.proximaClave) {
    m.completando = completar(llave, m.atrasados)
      .then((atrasados) => {
        m.atrasados = atrasados;
        m.proximaClave = Date.now() + VIGENCIA;
      })
      .catch((e) => {
        m.proximaClave = Date.now() + REINTENTO_CLAVE;
        console.error("Incendios: la NASA no entregó el año en curso", e instanceof Error ? e.message : e);
      })
      .finally(() => {
        m.completando = null;
      });
  }
  return m;
}

/** El primer día y el último del archivo reciente están incompletos: solo cuentan los del medio, anteriores a hoy. */
export async function incendiosHasta(hoy: string): Promise<Incendios> {
  const dias = delArchivo();
  const m = prepararIncendios();
  if (!m.lectura && m.enCurso) {
    let reloj: NodeJS.Timeout;
    await Promise.race([m.enCurso, new Promise((r) => (reloj = setTimeout(r, ESPERA)))]).finally(() => clearTimeout(reloj));
  }
  const previos = m.atrasados;
  for (const [d, x] of Object.entries(previos?.dias ?? {})) dias.set(d, x);
  let reciente = previos && { desde: previos.desde, hasta: previos.hasta };
  let consultado: string | null = null;
  // Una lectura de hace más de un día ya no cubre los últimos días.
  if (m.lectura && Date.now() - Date.parse(m.lectura.consultado) <= 86_400_000) {
    const { dias: ultimos } = m.lectura;
    consultado = m.lectura.consultado;
    const completos = Object.keys(ultimos).sort().slice(1).filter((d) => d < hoy);
    for (const d of completos) dias.set(d, ultimos[d]);
    if (completos.length) {
      const [desde, hasta] = [completos[0], completos[completos.length - 1]];
      // Se unen solo si no queda ningún día en medio.
      reciente = reciente && desde <= sumarDias(reciente.hasta, 1) ? { desde: reciente.desde < desde ? reciente.desde : desde, hasta: reciente.hasta > hasta ? reciente.hasta : hasta } : { desde, hasta };
    }
  }
  const completo = reciente !== null && reciente.desde <= sumarDias(ARCHIVO.hasta, 1);
  const falta = completo ? null : !clave() ? "clave" : m.completando ? "cargando" : "nasa";
  return { dias, reciente, consultado, falta };
}

export const cubierto = (i: Incendios, dia: string) => (dia >= ARCHIVO.desde && dia <= ARCHIVO.hasta) || (i.reciente !== null && dia >= i.reciente.desde && dia <= i.reciente.hasta);

/** Detecciones de los cinco días que terminan en `hasta`, en la jurisdicción y a menos de 100 km de ella, y entre 100 y 300 km. Null si falta un día en las fuentes. */
export function conteo(i: Incendios, hasta: string): [number, number] | null {
  const suma: [number, number] = [0, 0];
  for (let k = 0; k < DIAS_INCENDIOS; k++) {
    const dia = sumarDias(hasta, -k);
    if (!cubierto(i, dia)) return null;
    for (const [celda, n] of Object.entries(i.dias.get(dia)?.celdas ?? {})) suma[DISTANCIAS.get(celda)! < RADIO_CERCA ? 0 : 1] += n;
  }
  return suma;
}

/** Detecciones a 300 km o menos de la jurisdicción entre dos fechas, incluidas las de ella. Los días sin archivo no suman. */
export function enRegion(i: Incendios, desde: string, hasta: string): number {
  let total = 0;
  for (const [dia, { celdas }] of i.dias) if (dia >= desde && dia <= hasta) for (const n of Object.values(celdas)) total += n;
  return total;
}

/** Los días de un periodo que la NASA todavía no publica: entre el archivo anual y la lectura reciente. */
export function sinArchivo(i: Incendios, desde: string, hasta: string): { desde: string; hasta: string } | null {
  const [a, b] = [sumarDias(ARCHIVO.hasta, 1), i.reciente ? sumarDias(i.reciente.desde, -1) : hasta];
  const hueco = { desde: a > desde ? a : desde, hasta: b < hasta ? b : hasta };
  return hueco.desde <= hueco.hasta ? hueco : null;
}

/** Las detecciones dentro de los 13 municipios entre dos fechas, de la más reciente a la más antigua. */
export const enJurisdiccion = (i: Incendios, desde: string, hasta: string): PuntoIncendio[] =>
  [...i.dias].flatMap(([dia, { puntos }]) => (dia >= desde && dia <= hasta ? puntos : [])).sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`));

/** Los puntos de una misma vereda, fecha y hora, juntos y en el orden de la lista. */
export const agruparPuntos = (puntos: PuntoIncendio[]): PuntoIncendio[][] => [...Map.groupBy(puntos, (x) => [x.municipio, x.vereda, x.fecha, x.hora].join("|")).values()];

/** Metros entre los dos puntos más alejados del grupo. */
export function separacion(puntos: PuntoIncendio[]): number {
  const metros = (a: PuntoIncendio, b: PuntoIncendio) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111_195;
  return Math.max(0, ...puntos.flatMap((a, i) => puntos.slice(i + 1).map((b) => metros(a, b))));
}
