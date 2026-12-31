import { desdePlanas } from "@/lib/coordenadas";
import type { Parametro } from "@/lib/red-monitoreo";
import { mediana } from "@/lib/red-monitoreo-estadistica";

export type Objetivo = { min?: number; max?: number };
type Unidad = { nombre: string; norma: string; tramos: Record<string, { uso: string; nitrogeno?: number; objetivos: Record<string, Objetivo> }> };

const tramo = (uso: string, dbo5: number, sst: number, od: number, mas: { ph?: number; dqo?: number; nitratos?: number; coliformes?: number; nitrogeno?: number } = {}) => ({
  uso,
  /** Nitrógeno total máximo, en mg N/L: se usa en la carga y no en el porcentaje de cumplimiento. */
  nitrogeno: mas.nitrogeno,
  objetivos: {
    DBO5: { max: dbo5 },
    ...(mas.dqo && { DQO: { max: mas.dqo } }),
    SOLIDOSSUSPENDIDOS: { max: sst },
    OD: { min: od },
    ...(mas.ph && { PH: { min: mas.ph, max: 9 } }),
    ...(mas.nitratos && { NITRATOS: { max: mas.nitratos } }),
    ...(mas.coliformes && { COLIFORMESFECALES: { max: mas.coliformes } }),
  } as Record<string, Objetivo>,
});

/**
 * Objetivos de calidad por tramo. Fuente: CDMB, «Evaluación de cumplimiento de objetivos de calidad 2020-2025» (octubre de 2026): Alto Lebrija - Lebrija Medio, Cáchira Sur, Chicamocha y Sogamoso.
 * Los tramos 6 a 12 siguen el Acuerdo 1075 de 2006 donde el informe lo resume distinto: pH del Salamaga, pH y coliformes del Suratá y el Cachirí, y quebrada La Angula como tramo 9.
 * Los nitratos del informe están en µg N/L; aquí en mg N/L, como los datos de la red.
 * Nitrógeno total: las mismas tablas (µg N/L, aquí en mg N/L) y, en el Salamaga, el anexo del Acuerdo 1075. El Suratá, el Negro, el Lebrija y el Cachirí no lo fijan; ningún tramo fija fósforo total.
 * El río Umpalá y el río Jordán con sus afluentes no están entre los 13 tramos del Acuerdo 1075 ni en los informes: no tienen objetivos.
 * Río de Oro: valores y usos del artículo tercero del Acuerdo 1368 de 2018 (oxígeno de los tramos B a E, 5 mg/L; la tabla 26 del informe imprime 6).
 * Río Manco, RM-01: el informe lo evalúa con los valores del tramo 4, aunque la tabla 7 imprime «Tramo 1».
 * LP-01: el informe repite las coordenadas de CH-01; se conservan las del informe 2014-2019.
 */
export const UNIDADES = {
  oro: {
    nombre: "Río de Oro",
    norma: "Acuerdo CDMB 1368 de 2018",
    tramos: {
      A: tramo("Doméstico", 3, 150, 6, { ph: 7, nitratos: 1, coliformes: 2000, nitrogeno: 1 }),
      B: tramo("Agrícola", 12, 150, 5, { ph: 7, nitratos: 1.17, coliformes: 1000, nitrogeno: 2 }),
      C: tramo("Agrícola", 12, 150, 5, { ph: 7, nitratos: 1.17, coliformes: 1000, nitrogeno: 2 }),
      D: tramo("Agrícola", 20, 150, 5, { ph: 7, nitratos: 1.17, coliformes: 1000, nitrogeno: 5 }),
      E: tramo("Agrícola", 20, 150, 5, { ph: 7, nitratos: 1.17, coliformes: 1000, nitrogeno: 5 }),
    },
  },
  frio: {
    nombre: "Río Frío",
    norma: "Resolución CDMB 1910 de 2022",
    tramos: {
      1: tramo("Doméstico", 3, 30, 8, { ph: 7, nitratos: 1, coliformes: 50, nitrogeno: 1 }),
      2: tramo("Doméstico", 3, 30, 8, { ph: 7, nitratos: 1, coliformes: 50, nitrogeno: 1 }),
      3: tramo("Agrícola", 10, 60, 6, { ph: 7, nitratos: 1, coliformes: 500, nitrogeno: 2 }),
      4: tramo("Agrícola", 10, 60, 6, { ph: 7, nitratos: 1.17, coliformes: 500, nitrogeno: 5 }),
      5: tramo("Industrial", 20, 100, 5, { ph: 7, nitratos: 1.17, coliformes: 1000, nitrogeno: 5 }),
      6: tramo("Industrial", 20, 100, 5, { ph: 7, nitratos: 1.17, coliformes: 1000, nitrogeno: 5 }),
    },
  },
  surata: {
    nombre: "Río Suratá",
    norma: "Acuerdo CDMB 1075 de 2006",
    tramos: { 6: tramo("Doméstico", 3, 200, 6, { ph: 7, coliformes: 2000 }), 7: tramo("Estético", 20, 200, 5) },
  },
  tona: {
    nombre: "Río Tona",
    norma: "Resolución CDMB 1901 de 2023",
    tramos: {
      2: tramo("Doméstico, agrícola y pecuario", 3, 20, 8, { ph: 7, nitratos: 0.8, coliformes: 20, nitrogeno: 1 }),
      3: tramo("Doméstico", 3, 20, 7, { ph: 7, nitratos: 0.9, coliformes: 50, nitrogeno: 2 }),
      4: tramo("Doméstico y estético", 3, 20, 6, { ph: 7, nitratos: 1.1, coliformes: 100, nitrogeno: 5 }),
    },
  },
  negro: { nombre: "Río Negro", norma: "Acuerdo CDMB 1075 de 2006", tramos: { 8: tramo("Contacto primario", 2, 100, 6, { ph: 7, coliformes: 200 }) } },
  salamaga: { nombre: "Río Salamaga", norma: "Acuerdo CDMB 1075 de 2006", tramos: { 10: tramo("Agrícola", 10, 200, 6, { ph: 4.5, coliformes: 1000, nitrogeno: 2 }) } },
  lebrija: { nombre: "Río Lebrija", norma: "Acuerdo CDMB 1075 de 2006", tramos: { 9: tramo("Estético", 30, 100, 2), 12: tramo("Estético", 30, 200, 4) } },
  cachira: { nombre: "Río Cachirí", norma: "Acuerdo CDMB 1075 de 2006", tramos: { 11: tramo("Contacto primario", 3, 100, 6, { ph: 7, coliformes: 200 }) } },
  playon: {
    nombre: "Río Playonero",
    norma: "Resolución CDMB 1687 de 2025",
    tramos: {
      4: tramo("Recreativo e industrial", 2, 50, 7, { ph: 7, dqo: 15, nitratos: 0.3, coliformes: 800, nitrogeno: 10 }),
      5: tramo("Pecuario, agrícola y recreativo", 2, 20, 7.5, { ph: 7, dqo: 15, nitratos: 0.1, coliformes: 400, nitrogeno: 5 }),
    },
  },
  manco: {
    nombre: "Río Manco",
    norma: "Resolución CDMB 1688 de 2025",
    tramos: {
      2: tramo("Doméstico, agrícola y pecuario", 4, 20, 7.5, { ph: 7, dqo: 25, nitratos: 0.1, coliformes: 400, nitrogeno: 5 }),
      3: tramo("Recreativo", 5, 50, 7, { ph: 7, dqo: 40, nitratos: 0.3, coliformes: 800, nitrogeno: 10 }),
      4: tramo("Recreativo", 5, 50, 7, { ph: 7, dqo: 40, nitratos: 0.3, coliformes: 800, nitrogeno: 10 }),
    },
  },
  sucio: {
    nombre: "Río Sucio",
    norma: "Resolución CDMB 1689 de 2025",
    tramos: {
      2: tramo("Doméstico", 2, 20, 7.5, { ph: 7, dqo: 10, nitratos: 0.1, coliformes: 200, nitrogeno: 5 }),
      4: tramo("Industrial", 5, 50, 7, { ph: 7, dqo: 20, nitratos: 0.3, coliformes: 800, nitrogeno: 10 }),
    },
  },
} satisfies Record<string, Unidad>;

export type ClaveUnidad = keyof typeof UNIDADES;

/** Coordenadas planas (MAGNA-SIRGAS, origen nacional), unidad hidrográfica y tramo de cada punto, de los mismos informes. La base de origen no trae las coordenadas. */
const PUNTOS: Record<string, readonly [number, number, ClaveUnidad?, string?]> = {
  // oro, tramo A
  "RO-O-10": [5000641, 2339277, "oro", "A"],
  "RO-06": [5000019, 2335885, "oro", "A"],
  "RO-05": [4995466, 2330332, "oro", "A"],
  "QRG-O-01": [5000039, 2335811, "oro", "A"],
  // oro, tramo B
  "RO-O-2PA": [4990195, 2328529, "oro", "B"],
  "RO-04": [4984255, 2328493, "oro", "B"],
  "SO-01": [4991392, 2328704, "oro", "B"],
  "QG-01": [4992228, 2328243, "oro", "B"],
  "LT-02": [4997044, 2336718, "oro", "B"],
  "LT-01": [4990162, 2328820, "oro", "B"],
  // oro, tramo C
  "RO-O-4N": [4981233, 2329952, "oro", "C"],
  "RO-O-4H": [4982225, 2334043, "oro", "C"],
  "LR-03": [4989901, 2335119, "oro", "C"],
  "LR-02C": [4987317, 2335602, "oro", "C"],
  "LR-02B": [4986917, 2335197, "oro", "C"],
  "LR-02A": [4986075, 2334511, "oro", "C"],
  "LR-02": [4985745, 2334313, "oro", "C"],
  "LR-O-01": [4982248, 2333639, "oro", "C"],
  // oro, tramo D
  "RO-4A": [4981505, 2336851, "oro", "D"],
  "RO-02": [4981705, 2339612, "oro", "D"],
  "LF-01": [4988383, 2344820, "oro", "D"],
  "CS-01": [4988389, 2343078, "oro", "D"],
  "LI-03": [4986831, 2341802, "oro", "D"],
  "LI-01": [4981448, 2340452, "oro", "D"],
  "MA-01": [4986559, 2341643, "oro", "D"],
  "GY-01": [4986400, 2341702, "oro", "D"],
  "DC-01": [4983160, 2340632, "oro", "D"],
  // oro, tramo E
  "RO-O-2A": [4982113, 2344899, "oro", "E"],
  "RO-01": [4983291, 2347848, "oro", "E"],
  "CA-01": [4981530, 2342208, "oro", "E"],
  "CY-01": [4982210, 2343719, "oro", "E"],
  "AR-01": [4982894, 2345980, "oro", "E"],
  "LN-01": [4983146, 2346692, "oro", "E"],
  "CH-01": [4983302, 2347186, "oro", "E"],
  "LP-01": [4983571, 2347928, "oro", "E"],
  // frio, tramo 1
  "RF-07": [4997731, 2346204, "frio", "1"],
  "RF-06": [4994768, 2345145, "frio", "1"],
  // frio, tramo 2
  "RF-03": [4992601, 2339751, "frio", "2"],
  // frio, tramo 3
  "RF-02": [4992026, 2339095, "frio", "3"],
  "CR-01": [4992205, 2339025, "frio", "3"],
  // frio, tramo 4
  "RF-SU": [4988735, 2338712, "frio", "4"],
  "RF-ZA": [4986768, 2338675, "frio", "4"],
  "SU-01": [4988827, 2338792, "frio", "4"],
  "CU-01": [4986388, 2338920, "frio", "4"],
  "ZA-01": [4986080, 2338703, "frio", "4"],
  // frio, tramo 5
  "RF-P": [4986082, 2338649, "frio", "5"],
  "RF-B": [4985224, 2338139, "frio", "5"],
  "RF-01": [4983233, 2337998, "frio", "5"],
  "MS-05": [4992691, 2334708, "frio", "5"],
  "AZ-07": [4990074, 2337774, "frio", "5"],
  "AZ-1A": [4985132, 2338113, "frio", "5"],
  // frio, tramo 6
  "RF-1A": [4981775, 2338659, "frio", "6"],
  // surata, tramo 6
  "SA-07": [5002425, 2372917, "surata", "6"],
  "SA-06": [5001468, 2370537, "surata", "6"],
  "SA-05": [4997162, 2362727, "surata", "6"],
  "SA-03": [4987780, 2348666, "surata", "6"],
  "JU-01": [5003504, 2362820, "surata", "6"],
  "RCH-01": [4997001, 2362521, "surata", "6"],
  "VO-01": [5015251, 2366812, "surata", "6"],
  "QSA-01": [5015073, 2367604, "surata", "6"],
  "RV-05": [5013083, 2366632, "surata", "6"],
  "RV-02": [5006852, 2369882, "surata", "6"],
  "RV-01": [5002014, 2370891, "surata", "6"],
  "JA-01": [5014276, 2365236, "surata", "6"],
  "AP-01": [5011054, 2366164, "surata", "6"],
  "LB-02": [5011037, 2373413, "surata", "6"],
  "QLB-01": [5006728, 2369928, "surata", "6"],
  // QLB-01 en los informes; la base de origen lo registra como LB-01.
  "LB-01": [5006728, 2369928, "surata", "6"],
  // surata, tramo 7
  "SA-01": [4984911, 2349456, "surata", "7"],
  // tona, tramo 2
  "RT-02": [5003550, 2354035, "tona", "2"],
  "RT-02A": [5003149, 2353132, "tona", "2"],
  // tona, tramo 3
  "RT-01A": [4997098, 2350835, "tona", "3"],
  "QGD-01": [4997090, 2350802, "tona", "3"],
  "QAN-01": [4996584, 2350715, "tona", "3"],
  // tona, tramo 4
  "RT-01B": [4994203, 2349283, "tona", "4"],
  // negro, tramo 8
  "SC-01": [4983339, 2362442, "negro", "8"],
  "RN-01": [4983292, 2356609, "negro", "8"],
  "PAL-01": [4987525, 2363728, "negro", "8"],
  "SM-01": [4983253, 2362571, "negro", "8"],
  "TAM-01": [4985355, 2360591, "negro", "8"],
  // salamaga, tramo 10
  "SL-05": [4986031, 2375743, "salamaga", "10"],
  "SL-04": [4980162, 2373224, "salamaga", "10"],
  "SG-01A": [4980115, 2373278, "salamaga", "10"],
  "GU-01": [4984684, 2378757, "salamaga", "10"],
  // lebrija, tramos 12 y 9 (La Angula)
  "RL-02": [4982701, 2355085, "lebrija", "12"],
  "RL-03": [4981454, 2355058, "lebrija", "12"],
  "RL-07": [4971757, 2362530, "lebrija", "12"],
  "RL-08": [4967293, 2370448, "lebrija", "12"],
  // La tabla 9 del informe no los trae, pero la tabla 10 los evalúa con el objetivo del tramo 12 desde 2023. Coordenadas: Informe Anual de Calidad de Agua 2025.
  "RL-09": [4952648, 2377815, "lebrija", "12"],
  "RL-10": [4938312, 2395513, "lebrija", "12"],
  "QABU-02": [4986681, 2355049, "lebrija", "12"],
  "QABU-01": [4985669, 2353384, "lebrija", "12"],
  "LA-04": [4973974, 2342698, "lebrija", "9"],
  "LA-03": [4974535, 2344388, "lebrija", "9"],
  "LA-01": [4974542, 2356469, "lebrija", "9"],
  "CAP-01": [4934018, 2399679, "lebrija", "12"],
  "MU-01": [4926524, 2406255, "lebrija", "12"],
  // cachira, tramo 11
  "RC-03": [5000839, 2383411, "cachira", "11"],
  "RC-02A": [4976936, 2381203, "cachira", "11"],
  "RC-01": [4967646, 2370464, "cachira", "11"],
  "ROM-01": [4989932, 2385479, "cachira", "11"],
  // playon
  "PY-02A": [4977265, 2383786, "playon", "4"],
  "PY-01": [4976654, 2381267, "playon", "5"],
  // manco
  "RM-03": [5003370, 2327579, "manco", "2"],
  "RM-02": [4999955, 2321735, "manco", "3"],
  "RM-01": [5000852, 2312048, "manco", "4"],
  "UP-01": [5000797, 2312027],
  // sucio
  "RS-03": [4964224, 2352125, "sucio", "2"],
  "RS-01": [4939806, 2349762, "sucio", "4"],
  // Sin tramo con objetivos en los informes: coordenadas del Informe Anual de Calidad de Agua 2025
  "PES-01": [5013145, 2352230],
  // Fuera de los informes de 2026: coordenadas del informe 2014-2019
  "QA-02": [5007990, 2345388],
  "QA-01": [5013567, 2351947],
  "RJ-01": [5014689, 2351959],
};

/** Puntos de cada corriente, de aguas arriba a aguas abajo. La que lleva unidad muestra también los afluentes en el cumplimiento. */
export const CORRIENTES: { clave: string; nombre: string; puntos: string[]; unidad?: ClaveUnidad }[] = [
  { clave: "oro", nombre: "Río de Oro", unidad: "oro", puntos: ["RO-O-10", "RO-06", "RO-05", "RO-O-2PA", "RO-04", "RO-O-4N", "RO-O-4H", "RO-4A", "RO-02", "RO-O-2A", "RO-01"] },
  { clave: "frio", nombre: "Río Frío", unidad: "frio", puntos: ["RF-07", "RF-06", "RF-03", "RF-02", "RF-SU", "RF-ZA", "RF-P", "RF-B", "RF-01", "RF-1A"] },
  { clave: "surata", nombre: "Río Suratá", unidad: "surata", puntos: ["SA-07", "SA-06", "SA-05", "SA-03", "SA-01"] },
  { clave: "tona", nombre: "Río Tona", unidad: "tona", puntos: ["RT-02", "RT-02A", "RT-01A", "RT-01B"] },
  { clave: "lebrija", nombre: "Río Lebrija", unidad: "lebrija", puntos: ["RL-02", "RL-03", "RL-07", "RL-08", "RL-09", "RL-10"] },
  { clave: "negro", nombre: "Río Negro", unidad: "negro", puntos: ["SC-01", "RN-01"] },
  { clave: "salamaga", nombre: "Río Salamaga", unidad: "salamaga", puntos: ["SL-05", "SL-04"] },
  { clave: "cachira", nombre: "Río Cachirí", unidad: "cachira", puntos: ["RC-03", "RC-02A", "RC-01"] },
  { clave: "playon", nombre: "Río Playonero", unidad: "playon", puntos: ["PY-02A", "PY-01"] },
  { clave: "manco", nombre: "Río Manco", unidad: "manco", puntos: ["RM-03", "RM-02", "RM-01"] },
  { clave: "sucio", nombre: "Río Sucio", unidad: "sucio", puntos: ["RS-03", "RS-01"] },
  { clave: "vetas", nombre: "Río Vetas", puntos: ["RV-05", "RV-02", "RV-01"] },
  { clave: "lato", nombre: "Río Lato", puntos: ["LT-02", "LT-01"] },
  { clave: "aburrido", nombre: "Quebrada El Aburrido", puntos: ["QABU-02", "QABU-01"] },
  { clave: "angula", nombre: "Quebrada La Angula", puntos: ["LA-04", "LA-03", "LA-01"] },
  { clave: "baja", nombre: "Quebrada La Baja", puntos: ["LB-02", "QLB-01", "LB-01"] },
  { clave: "iglesia", nombre: "Quebrada La Iglesia", puntos: ["LI-03", "LI-01"] },
  { clave: "mensuli", nombre: "Quebrada Mensulí", puntos: ["MS-05", "AZ-07", "AZ-1A"] },
  { clave: "ruitoque", nombre: "Quebrada Ruitoque", puntos: ["LR-03", "LR-02C", "LR-02B", "LR-02A", "LR-02", "LR-O-01"] },
];

export const PUNTOS_CON_COORDENADAS = Object.keys(PUNTOS);

/** El código como lo escribe el informe: sin espacios («RV - 05» es RV-05). */
/** La red del río Tona antepone otro código al del punto: «RC2/RT-02A» es RT-02A en los informes que fijan los objetivos. */
export const codigoPunto = (codigo: string) => codigo.replace(/\s+/g, "").toUpperCase().replace(/^RC\d+\//, "");

/** Completa las coordenadas de un punto de agua cuando la base de origen no las trae. */
export function conCoordenadas<T extends { red: string; codigo: string; latitud: number | null; longitud: number | null }>(e: T): T {
  const p = e.red === "MDC" && (e.latitud === null || e.longitud === null) ? PUNTOS[codigoPunto(e.codigo)] : undefined;
  if (!p) return e;
  const { lat, lon } = desdePlanas(p[0], p[1]);
  return { ...e, latitud: lat, longitud: lon };
}

export const puntosDeUnidad = (unidad: ClaveUnidad) => Object.keys(PUNTOS).filter((k) => PUNTOS[k][2] === unidad);

/** Puntos sueltos, sin recorrido ni tramo: la fuente que les asigna el Informe Anual de Calidad de Agua 2025. */
const FUENTES = [
  { nombre: "Río Umpalá", puntos: ["UP-01"] },
  { nombre: "Río Jordán", puntos: ["RJ-01"] },
  { nombre: "Afluentes del río Jordán", puntos: ["QA-01", "QA-02", "PES-01"] },
];

/** La corriente del punto y su lugar en el informe. Los afluentes sin recorrido propio van después de la corriente de su unidad. */
export function corrienteDe(codigo: string): { nombre: string; orden: number } {
  const i = CORRIENTES.findIndex((c) => c.puntos.includes(codigo));
  if (i >= 0) return { nombre: CORRIENTES[i].nombre, orden: i + CORRIENTES[i].puntos.indexOf(codigo) / 100 };
  const unidad = PUNTOS[codigo]?.[2];
  const j = CORRIENTES.findIndex((c) => c.unidad && c.unidad === unidad);
  if (j >= 0) return { nombre: `Afluentes del ${CORRIENTES[j].nombre.replace(/^R/, "r")}`, orden: j + 0.5 };
  const f = FUENTES.findIndex((x) => x.puntos.includes(codigo));
  return f >= 0 ? { nombre: FUENTES[f].nombre, orden: CORRIENTES.length + f } : { nombre: "Otras corrientes", orden: CORRIENTES.length + FUENTES.length };
}

/** Tramo, uso y objetivos del punto. Null si el punto no tiene tramo asignado. */
export function tramoDe(codigo: string) {
  const [, , unidad, clave] = PUNTOS[codigo] ?? [];
  if (!unidad || !clave) return null;
  const u: Unidad = UNIDADES[unidad];
  return { clave, norma: u.norma, ...u.tramos[clave] };
}

/** Concentración máxima con la que se calcula la carga máxima de un punto. */
export function objetivoCarga(codigo: string, parametro: string): number | undefined {
  const t = tramoDe(codigo);
  return parametro === "NITROGENOTOTAL" ? t?.nitrogeno : t?.objetivos[parametro]?.max;
}

const cifra = (n: number) => n.toLocaleString("es-CO");
export const textoObjetivo = ({ min, max }: Objetivo) => (min !== undefined && max !== undefined ? `entre ${cifra(min)} y ${cifra(max)}` : min !== undefined ? `mínimo ${cifra(min)}` : `máximo ${cifra(max!)}`);

/** «máximo permisible: 50 NMP/100 mL»: qué pide el objetivo. Recibe lo que devuelve `textoObjetivo`. */
export function loPermitido(objetivo: string, unidad = ""): string {
  const [clase, ...resto] = objetivo.split(" ");
  const cuanto = `${resto.join(" ")} ${unidad}`.trim();
  if (clase === "máximo") return `máximo permisible: ${cuanto}`;
  if (clase === "mínimo") return `mínimo requerido: ${cuanto}`;
  return `rango admisible: ${`${objetivo} ${unidad}`.trim()}`;
}

/** Para un valor que se sale del objetivo: «1.700 NMP/100 mL; máximo permisible: 50 NMP/100 mL. No cumple». */
export const medidoYPermitido = (valor: string, unidad: string, objetivo: string) => `${`${valor} ${unidad}`.trim()}; ${loPermitido(objetivo, unidad)}. No cumple`;

/** «Cumplimiento: 2 de 6 análisis». */
export const cuantosCumplen = (cumplen: number, evaluados: number) => `Cumplimiento: ${cumplen.toLocaleString("es-CO")} de ${evaluados.toLocaleString("es-CO")} análisis`;

export const cumple = (valor: number, { min, max }: Objetivo) => (min === undefined || valor >= min) && (max === undefined || valor <= max);

/** Muestras que cumplen el objetivo. Se omite la muestra bajo el límite del método cuando ese límite supera el objetivo: no se sabe si cumple. */
export function cumplimiento(muestras: { valor: number; menorQue: boolean }[], objetivo: Objetivo): { cumplen: number; total: number } {
  const utiles = muestras.filter((m) => !(m.menorQue && objetivo.max !== undefined && m.valor > objetivo.max));
  return { cumplen: utiles.filter((m) => cumple(m.valor, objetivo)).length, total: utiles.length };
}

export const CUMPLE = { nombre: "Cumple el objetivo", fondo: "#43a047", texto: "#000000" };
export const NO_CUMPLE = { nombre: "No cumple el objetivo", fondo: "#e57373", texto: "#000000" };
export const PARCIAL = { nombre: "Cumple en parte", fondo: "#fdd835", texto: "#000000" };
export const claseCumplimiento = (cumplen: number, total: number) => (cumplen === total ? CUMPLE : cumplen * 2 >= total ? PARCIAL : NO_CUMPLE);

export type PuntoRecorrido = { codigo: string; nombre: string; valor: number; muestras: number };

/** El tramo entre dos puntos seguidos donde más desmejora el parámetro. Null si no desmejora o si no tiene sentido «mejor». */
export function mayorDeterioro(puntos: PuntoRecorrido[], mejor: Parametro["mejor"]): { de: PuntoRecorrido; a: PuntoRecorrido; cambio: number } | null {
  if (!mejor) return null;
  let peor: { de: PuntoRecorrido; a: PuntoRecorrido; cambio: number } | null = null;
  for (let i = 1; i < puntos.length; i++) {
    const cambio = puntos[i].valor - puntos[i - 1].valor;
    const perdida = mejor === "mas" ? -cambio : cambio;
    if (perdida > 0 && (!peor || perdida > Math.abs(peor.cambio))) peor = { de: puntos[i - 1], a: puntos[i], cambio };
  }
  return peor;
}

/** Mediana de cada año con muestras. */
export function medianasAnuales(puntos: { fecha: string; valor: number }[]): Map<number, number> {
  const porAnio = new Map<number, number[]>();
  for (const p of puntos) {
    const a = Number(p.fecha.slice(0, 4));
    porAnio.set(a, [...(porAnio.get(a) ?? []), p.valor]);
  }
  return new Map([...porAnio].map(([a, xs]) => [a, mediana(xs)]));
}
