import proj4 from "proj4";

export const REDES = {
  AIRE: { nombre: "Calidad del aire", fuente: "Sistema de Vigilancia de Calidad del Aire (SVCA)" },
  MDC: { nombre: "Corrientes hídricas", fuente: "Monitoreo de corrientes" },
  RHC: { nombre: "Hidrometeorología", fuente: "Red hidrometeorológica y estaciones meteorológicas automáticas" },
} as const;
export type Red = keyof typeof REDES;

export function esRed(v: unknown): v is Red {
  return typeof v === "string" && Object.hasOwn(REDES, v);
}

export type Parametro = {
  codigo: string;
  red: Red;
  nombre: string;
  unidad: string | null;
  min: number;
  max: number;
  acumulado?: boolean;
  limite?: { valor: number; texto: string };
  /** Nivel de 24 horas que la Resolución 2254 de 2017 exige desde el 1 de enero de 2030. Solo cambia el del SO₂. */
  limite2030?: number;
  limiteAnual?: number;
  /** Nivel anual que la Resolución 2254 de 2017 exige desde el 1 de enero de 2030. */
  limiteAnual2030?: number;
  nota?: string;
  /** Tiempo de exposición de la norma. Los de 1 y 8 horas guardan el máximo del día, no el promedio. */
  exposicion?: "1 hora" | "8 horas";
  mejor?: "menos" | "mas";
};

const res2254 = (tiempo: string) => `Nivel máximo permisible ${tiempo} (Resolución 2254 de 2017, artículo 2)`;
const RES_2254 = res2254("24 horas");
const MAXIMO_8H = "Cada valor es el mayor promedio móvil de 8 horas del día. Cada promedio exige 6 horas válidas o más.";
const MAXIMO_1H = "Cada valor es el mayor promedio de 1 hora del día.";

export const PARAMETROS: Parametro[] = [
  { codigo: "PM25", red: "AIRE", nombre: "Material particulado PM2.5", unidad: "µg/m³", min: 0, max: 1000, limite: { valor: 37, texto: RES_2254 }, limiteAnual: 25, limiteAnual2030: 15, mejor: "menos" },
  { codigo: "PM10", red: "AIRE", nombre: "Material particulado PM10", unidad: "µg/m³", min: 0, max: 1500, limite: { valor: 75, texto: RES_2254 }, limiteAnual: 50, limiteAnual2030: 30, mejor: "menos" },
  { codigo: "O3", red: "AIRE", nombre: "Ozono", unidad: "µg/m³", min: 0, max: 1000, nota: "El límite de la Resolución 2254 de 2017 es de 8 horas: se evalúa con «Ozono, máximo de 8 horas».", mejor: "menos" },
  { codigo: "NO2", red: "AIRE", nombre: "Dióxido de nitrógeno", unidad: "µg/m³", min: 0, max: 5000, limiteAnual: 60, limiteAnual2030: 40, nota: "El límite anual de la Resolución 2254 de 2017 es de 60 µg/m³. El de 1 hora se evalúa con «Dióxido de nitrógeno, máximo de 1 hora».", mejor: "menos" },
  { codigo: "SO2", red: "AIRE", nombre: "Dióxido de azufre", unidad: "µg/m³", min: 0, max: 5000, limite: { valor: 50, texto: RES_2254 }, limite2030: 20, mejor: "menos" },
  { codigo: "CO", red: "AIRE", nombre: "Monóxido de carbono", unidad: "µg/m³", min: 0, max: 100000, nota: "Los límites de la Resolución 2254 de 2017 son de 1 y 8 horas: se evalúan con «Monóxido de carbono, máximo de 1 hora» y «máximo de 8 horas».", mejor: "menos" },
  { codigo: "O38H", red: "AIRE", nombre: "Ozono, máximo de 8 horas", unidad: "µg/m³", min: 0, max: 1000, exposicion: "8 horas", limite: { valor: 100, texto: res2254("8 horas") }, nota: MAXIMO_8H, mejor: "menos" },
  { codigo: "CO8H", red: "AIRE", nombre: "Monóxido de carbono, máximo de 8 horas", unidad: "µg/m³", min: 0, max: 100000, exposicion: "8 horas", limite: { valor: 5000, texto: res2254("8 horas") }, nota: MAXIMO_8H, mejor: "menos" },
  { codigo: "CO1H", red: "AIRE", nombre: "Monóxido de carbono, máximo de 1 hora", unidad: "µg/m³", min: 0, max: 100000, exposicion: "1 hora", limite: { valor: 35000, texto: res2254("1 hora") }, nota: MAXIMO_1H, mejor: "menos" },
  { codigo: "SO21H", red: "AIRE", nombre: "Dióxido de azufre, máximo de 1 hora", unidad: "µg/m³", min: 0, max: 5000, exposicion: "1 hora", limite: { valor: 100, texto: res2254("1 hora") }, nota: MAXIMO_1H, mejor: "menos" },
  { codigo: "NO21H", red: "AIRE", nombre: "Dióxido de nitrógeno, máximo de 1 hora", unidad: "µg/m³", min: 0, max: 5000, exposicion: "1 hora", limite: { valor: 200, texto: res2254("1 hora") }, nota: MAXIMO_1H, mejor: "menos" },
  { codigo: "TEMP", red: "AIRE", nombre: "Temperatura del aire", unidad: "°C", min: -10, max: 50 },
  { codigo: "HUMR", red: "AIRE", nombre: "Humedad relativa", unidad: "%", min: 0, max: 100 },
  { codigo: "PRECIP", red: "AIRE", nombre: "Precipitación", unidad: "mm", min: 0, max: 500, acumulado: true },
  { codigo: "ICA7", red: "MDC", nombre: "ICA7, índice de calidad del agua", unidad: "ICA7", min: 0, max: 1, nota: "ICA7: índice de calidad del agua del IDEAM con siete variables, de 0 (muy mala) a 1 (buena).", mejor: "mas" },
  { codigo: "ICOMI", red: "MDC", nombre: "ICOMI, índice de contaminación por mineralización", unidad: "ICOMI", min: 0, max: 1, nota: "ICOMI: índice de contaminación por mineralización, de 0 (ninguna) a 1 (muy alta). Se calcula con conductividad, dureza y alcalinidad.", mejor: "menos" },
  { codigo: "ICOMO", red: "MDC", nombre: "ICOMO, índice de contaminación por materia orgánica", unidad: "ICOMO", min: 0, max: 1, nota: "ICOMO: índice de contaminación por materia orgánica, de 0 (ninguna) a 1 (muy alta). Se calcula con DBO5, coliformes totales y saturación de oxígeno.", mejor: "menos" },
  { codigo: "ICOSUS", red: "MDC", nombre: "ICOSUS, índice de contaminación por sólidos suspendidos", unidad: "ICOSUS", min: 0, max: 1, nota: "ICOSUS: índice de contaminación por sólidos suspendidos, de 0 (ninguna) a 1 (muy alta). Se calcula con los sólidos suspendidos.", mejor: "menos" },
  { codigo: "OD", red: "MDC", nombre: "Oxígeno disuelto", unidad: "mg O₂/L", min: 0, max: 30, mejor: "mas" },
  { codigo: "SATURACION", red: "MDC", nombre: "Saturación de oxígeno", unidad: "%", min: 0, max: 300, nota: "Se calcula con el oxígeno disuelto, la temperatura del agua y la altitud del punto." },
  { codigo: "DBO5", red: "MDC", nombre: "Demanda bioquímica de oxígeno (DBO5)", unidad: "mg O₂/L", min: 0, max: 100000, mejor: "menos" },
  { codigo: "DQO", red: "MDC", nombre: "Demanda química de oxígeno (DQO)", unidad: "mg O₂/L", min: 0, max: 200000, mejor: "menos" },
  { codigo: "PH", red: "MDC", nombre: "pH", unidad: "unidades", min: 0, max: 14 },
  { codigo: "CONDUCTIVIDAD", red: "MDC", nombre: "Conductividad", unidad: "µS/cm", min: 0, max: 100000, mejor: "menos" },
  { codigo: "TEMPERATURAAGUA", red: "MDC", nombre: "Temperatura del agua", unidad: "°C", min: 0, max: 45 },
  { codigo: "TURBIEDAD", red: "MDC", nombre: "Turbiedad", unidad: "NTU", min: 0, max: 1000000, mejor: "menos" },
  { codigo: "SOLIDOSSUSPENDIDOS", red: "MDC", nombre: "Sólidos suspendidos", unidad: "mg/L", min: 0, max: 1000000, mejor: "menos" },
  { codigo: "COLIFORMESFECALES", red: "MDC", nombre: "Coliformes fecales", unidad: "NMP/100 mL", min: 0, max: 1e12, mejor: "menos" },
  { codigo: "COLIFORMESTOTALES", red: "MDC", nombre: "Coliformes totales", unidad: "NMP/100 mL", min: 0, max: 1e12, mejor: "menos" },
  { codigo: "DUREZA", red: "MDC", nombre: "Dureza total", unidad: "mg CaCO₃/L", min: 0, max: 100000 },
  { codigo: "ALCALINIDAD", red: "MDC", nombre: "Alcalinidad total", unidad: "mg CaCO₃/L", min: 0, max: 100000 },
  { codigo: "NITRATOS", red: "MDC", nombre: "Nitratos", unidad: "mg N/L", min: 0, max: 10000, mejor: "menos" },
  { codigo: "NITROGENOTOTAL", red: "MDC", nombre: "Nitrógeno total", unidad: "mg N/L", min: 0, max: 10000, nota: "Si el laboratorio no reporta el nitrógeno total, es la suma de nitrógeno Kjeldahl, nitritos y nitratos.", mejor: "menos" },
  { codigo: "FOSFOROTOTAL", red: "MDC", nombre: "Fósforo total", unidad: "mg P/L", min: 0, max: 10000, nota: "Con el fósforo total se define el ICOTRO, índice de contaminación trófica: oligotrófico (menor de 0,01 mg/L), mesotrófico (0,01 a 0,02), eutrófico (hasta 1) e hipereutrófico (mayor de 1).", mejor: "menos" },
  { codigo: "CAUDAL", red: "MDC", nombre: "Caudal en el punto", unidad: "L/s", min: 0, max: 1_000_000, nota: "Caudal medido al tomar la muestra. Con él se calcula la carga contaminante." },
  { codigo: "PRECIPITACION", red: "RHC", nombre: "Precipitación", unidad: "mm", min: 0, max: 500, acumulado: true },
  { codigo: "TEMPERATURA", red: "RHC", nombre: "Temperatura media del aire", unidad: "°C", min: -10, max: 50 },
  { codigo: "HUMEDAD", red: "RHC", nombre: "Humedad relativa media", unidad: "%", min: 0, max: 100 },
  { codigo: "CAUDAL", red: "RHC", nombre: "Caudal aforado", unidad: null, min: 0, max: 1e7 },
  { codigo: "NIVEL", red: "RHC", nombre: "Nivel medio (limnímetro)", unidad: null, min: 0, max: 1e5 },
];

/** Contaminantes con niveles de prevención, alerta y emergencia (tabla 4 de la Resolución 2254 de 2017) y el parámetro que lleva sus puntos de corte. */
export const CONTAMINANTES_NIVEL = [
  { codigo: "PM10", nombre: "PM10", tiempo: "24 horas", ica: "PM10" },
  { codigo: "PM25", nombre: "PM2.5", tiempo: "24 horas", ica: "PM25" },
  { codigo: "O3", nombre: "Ozono", tiempo: "8 horas", ica: "O38H" },
  { codigo: "SO2", nombre: "Dióxido de azufre", tiempo: "1 hora", ica: "SO21H" },
  { codigo: "NO2", nombre: "Dióxido de nitrógeno", tiempo: "1 hora", ica: "NO21H" },
  { codigo: "CO", nombre: "Monóxido de carbono", tiempo: "8 horas", ica: "CO8H" },
] as const;

/** Datos con que se arman los episodios. No se ofrecen como parámetros de consulta. */
const APOYO_NIVELES = new Map<string, Parametro>(
  CONTAMINANTES_NIVEL.flatMap(({ codigo, nombre, ica }) => {
    const { max } = PARAMETROS.find((p) => p.red === "AIRE" && p.codigo === ica)!;
    return [
      { codigo: `PICO${codigo}`, red: "AIRE" as const, nombre: `${nombre}, mayor media móvil del día`, unidad: "µg/m³", min: 0, max },
      ...[1, 2, 3].map((n) => ({ codigo: `NIVEL${n}${codigo}`, red: "AIRE" as const, nombre: `${nombre}, horas en el nivel ${n}`, unidad: "horas", min: 0, max: 48 })),
    ];
  }).map((p) => [p.codigo, p]),
);

export const esApoyoNivel = (parametro: string) => APOYO_NIVELES.has(parametro);

export function parametroDe(red: string, codigo: string): Parametro | undefined {
  return PARAMETROS.find((p) => p.red === red && p.codigo === codigo);
}

/** Series que salen de otra: el máximo de 1 u 8 horas y el apoyo de los niveles. No son mediciones aparte. */
export const esDerivada = (red: string, parametro: string) => esApoyoNivel(parametro) || Boolean(parametroDe(red, parametro)?.exposicion);

/** El nombre con su unidad, sin repetirla cuando ya hace parte del nombre (ICA7). */
export function nombreConUnidad(p: Pick<Parametro, "codigo" | "nombre" | "unidad">): string {
  return p.unidad && !p.nombre.includes(p.unidad) ? `${p.nombre} (${p.unidad})` : p.nombre;
}

/**
 * Desde cuándo es exigible el límite de 1, 8 o 24 horas de la Resolución 2254 de 2017: el 1 de enero de 2018 (artículo 26) y, para el
 * material particulado de 24 horas con los valores de la tabla 1, el 1 de julio de 2018 (artículo 2, parágrafo 1).
 */
export const limiteVigenteDesde = (parametro: string) => (parametro === "PM10" || parametro === "PM25" ? "2018-07-01" : "2018-01-01");

/** Una frase cuando el periodo empieza antes de que el límite fuera exigible; vacía si no. */
export const notaVigencia = (parametro: string, desde?: string | null) =>
  desde && desde < limiteVigenteDesde(parametro) ? `El límite es exigible desde el 1 de ${parametro === "PM10" || parametro === "PM25" ? "julio" : "enero"} de 2018: en las fechas anteriores es solo una referencia.` : "";

export function normalizarSigla(sigla: string): string {
  const s = sigla.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().replace(/SVCA$/, "");
  return s === "OZONO" ? "O3" : s;
}

export const NOTAS_SERIE: Record<string, string> = {
  "AIRE:45|PM25": "El PM2.5 de esta estación está por fuera del alcance de la acreditación.",
};

export const HORAS_MINIMAS = 18;

export function diaRepresentativo(horas: number | null): boolean {
  return horas === null || horas >= HORAS_MINIMAS;
}

export const FRACCION_MES = 0.75;

export const CATEGORIAS_ICA = [
  { max: 50, rango: "0 a 50", nombre: "Buena", fondo: "#00b050", texto: "#000000" },
  { max: 100, rango: "51 a 100", nombre: "Aceptable", fondo: "#ffff00", texto: "#000000" },
  { max: 150, rango: "101 a 150", nombre: "Dañina a la salud de grupos sensibles", fondo: "#ff6600", texto: "#000000" },
  { max: 200, rango: "151 a 200", nombre: "Dañina para la salud", fondo: "#e60000", texto: "#ffffff" },
  { max: 300, rango: "201 a 300", nombre: "Muy dañina para la salud", fondo: "#7030a0", texto: "#ffffff" },
  { max: 500, rango: "301 a 500", nombre: "Peligrosa", fondo: "#843c0c", texto: "#ffffff" },
] as const;

const ESCALA_ICA = [
  [0, 50],
  [51, 100],
  [101, 150],
  [151, 200],
  [201, 300],
  [301, 500],
] as const;

/** Tabla 6 de la Resolución 2254 de 2017. PM10 y PM2.5 en 24 horas; ozono y CO en 8 horas; SO2 y NO2 en 1 hora. */
const CORTES_ICA: Record<string, readonly (readonly [number, number])[]> = {
  PM25: [[0, 12], [13, 37], [38, 55], [56, 150], [151, 250], [251, 500]],
  PM10: [[0, 54], [55, 154], [155, 254], [255, 354], [355, 424], [425, 604]],
  // La norma no calcula el ICA de ozono de 8 horas por encima de 394 µg/m³: desde ahí queda en 301, el inicio de «Peligrosa».
  O38H: [[0, 106], [107, 138], [139, 167], [168, 207], [208, 393], [394, 394]],
  CO8H: [[0, 5094], [5095, 10819], [10820, 14254], [14255, 17688], [17689, 34862], [34863, 57703]],
  SO21H: [[0, 93], [94, 197], [198, 486], [487, 797], [798, 1583], [1584, 2629]],
  NO21H: [[0, 100], [101, 189], [190, 677], [678, 1221], [1222, 2349], [2350, 3853]],
};

/** Concentración inicial y final de cada categoría del ICA del aire. */
export const cortesIca = (parametroIca: string) => CORTES_ICA[parametroIca];

/** Desde qué concentración empiezan prevención, alerta y emergencia: los mismos cortes del ICA desde 101, 151 y 201. */
export const umbralesNivel = (parametroIca: string): number[] => CORTES_ICA[parametroIca].slice(2, 5).map(([desde]) => desde);

export function tieneIca(parametro: string): boolean {
  return Object.hasOwn(CORTES_ICA, parametro);
}

/** Tramo de la norma al que pertenece la concentración redondeada: cortes (cb, ca) e índice (ib, ia). Null si supera el último. */
export function tramoIca(parametro: string, concentracion: number) {
  const c = Math.round(concentracion);
  const i = CORTES_ICA[parametro]?.findIndex(([, alto]) => c <= alto) ?? -1;
  if (i < 0) return null;
  const [cb, ca] = CORTES_ICA[parametro][i];
  const [ib, ia] = ESCALA_ICA[i];
  return { c, cb, ca, ib, ia };
}

export function calcularIca(parametro: string, concentracion: number): number | null {
  if (!tieneIca(parametro) || !Number.isFinite(concentracion) || concentracion < 0) return null;
  const t = tramoIca(parametro, parametro === "O38H" ? Math.min(concentracion, 394) : concentracion);
  if (t && t.ca === t.cb) return t.ib;
  return t ? Math.round(((t.ia - t.ib) / (t.ca - t.cb)) * (t.c - t.cb) + t.ib) : 500;
}

export function categoriaIca(ica: number) {
  return CATEGORIAS_ICA.find((c) => ica <= c.max) ?? CATEGORIAS_ICA[CATEGORIAS_ICA.length - 1];
}

const MAGNA_BOGOTA =
  "+proj=tmerc +lat_0=4.596200416666666 +lon_0=-74.07750791666666 +k=1 +x_0=1000000 +y_0=1000000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs";

const MUNICIPIOS: Record<string, string> = {
  "1": "Bucaramanga",
  "132": "California",
  "169": "Charta",
  "255": "El Playón",
  "276": "Floridablanca",
  "307": "Girón",
  "406": "Lebrija",
  "444": "Matanza",
  "547": "Piedecuesta",
  "615": "Rionegro",
  "780": "Suratá",
  "820": "Tona",
  "867": "Vetas",
};

const enZona = (lat: number, lon: number) => lat >= 6.5 && lat <= 8.2 && lon >= -73.9 && lon <= -72.4;

function sexagesimal(texto: string): number | null {
  const m = /^\D*(\d{1,3})\D+(\d{1,2})\D+(\d{1,2}(?:[.,]\d+)?)/.exec(texto);
  return m ? Number(m[1]) + Number(m[2]) / 60 + Number(m[3].replace(",", ".")) / 3600 : null;
}

export function ubicacion(x: string, y: string, lat: string, lon: string): { latitud: number; longitud: number } | null {
  const nx = Number(x);
  const ny = Number(y);
  if (x && y && Number.isFinite(nx) && Number.isFinite(ny)) {
    if (enZona(nx, ny)) return { latitud: nx, longitud: ny };
    const [lo, la] = proj4(MAGNA_BOGOTA, "WGS84", [nx, ny]);
    if (enZona(la, lo)) return { latitud: la, longitud: lo };
  }
  const la = sexagesimal(lat);
  const lo = sexagesimal(lon);
  if (la !== null && lo !== null && enZona(la, -lo)) return { latitud: la, longitud: -lo };
  return null;
}

export type EstacionEntrada = { id: string; red: Red; codigo: string; nombre: string; tipo: string | null; municipio: string | null; latitud: number | null; longitud: number | null };
export type DatoEntrada = { estacionId: string; parametro: string; fecha: string; valor: number; horas: number | null; menorQue: boolean };

export type RechazoEntrada = { estacionId: string; parametro: string; fecha: string; valor: string; motivo: string };

/** Contaminantes del aire, con sus máximos de 1 y 8 horas. */
export const CONTAMINANTES_AIRE = PARAMETROS.filter((p) => p.red === "AIRE" && p.mejor === "menos").map((p) => p.codigo);
export const MOTIVO_CERO = "Promedio de cero: el equipo no midió";

export const MOTIVO_SIN_ESTACION = "La estación no está en la tabla de estaciones";

const cifra = (n: number) => n.toLocaleString("es-CO");

function motivoRechazo(p: Parametro | undefined, fecha: string, valor: number, horas: number | null, hoy: string): string | null {
  if (!p) return "Parámetro no reconocido";
  if (!fechaValida(fecha)) return "Fecha no válida";
  if (fecha < "1970-01-01") return "Fecha anterior a 1970";
  if (fecha > hoy) return "Fecha futura";
  if (!Number.isFinite(valor)) return "Valor vacío o no numérico";
  if (valor < p.min || valor > p.max) return `Valor fuera del rango de ${cifra(p.min)} a ${cifra(p.max)}${p.unidad ? ` ${p.unidad}` : ""}`;
  // Una concentración de exactamente cero durante un día no es una medición: es un equipo que no midió.
  if (valor === 0 && p.red === "AIRE" && CONTAMINANTES_AIRE.includes(p.codigo)) return MOTIVO_CERO;
  if (horas !== null && !Number.isInteger(horas)) return "Número de horas no válido";
  return null;
}

export function leerExtraccion(texto: string, hoy = new Date()) {
  const estaciones = new Map<string, EstacionEntrada>();
  const datos = new Map<string, DatoEntrada>();
  const rechazos: RechazoEntrada[] = [];
  const limite = hoy.toISOString().slice(0, 10);
  // Líneas que ni siquiera identifican un dato: se cuentan, pero no hay qué mostrar.
  let ilegibles = 0;
  for (const cruda of texto.split("\n")) {
    const linea = cruda.trim();
    if (!linea) continue;
    const c = linea.split("|").map((v) => v.trim());
    const red = c[1];
    if (!esRed(red) || !c[2]) {
      ilegibles++;
      continue;
    }
    const id = `${red}:${c[2]}`;
    if (c[0] === "E" && c.length === 10) {
      const u = ubicacion(c[6], c[7], c[8], c[9]);
      estaciones.set(id, { id, red, codigo: c[2], nombre: c[3] || `Estación ${c[2]}`, tipo: c[4] || null, municipio: MUNICIPIOS[c[5]] ?? null, latitud: u?.latitud ?? null, longitud: u?.longitud ?? null });
      continue;
    }
    if (c[0] !== "D" || c.length !== 8) {
      ilegibles++;
      continue;
    }
    const sigla = normalizarSigla(c[3]);
    // El índice anterior al ICA7, de 0 a 100, lo siguen enviando los extractores sin actualizar.
    if (red === "MDC" && sigla === "ICA") continue;
    const p = parametroDe(red, sigla) ?? (red === "AIRE" ? APOYO_NIVELES.get(sigla) : undefined);
    const valor = c[5] === "" ? NaN : Number(c[5]);
    const horas = c[6] === "" ? null : Number(c[6]);
    const motivo = motivoRechazo(p, c[4], valor, horas, limite);
    if (motivo) rechazos.push({ estacionId: id, parametro: sigla, fecha: c[4], valor: c[5], motivo });
    else datos.set(`${id}|${sigla}|${c[4]}`, { estacionId: id, parametro: sigla, fecha: c[4], valor, horas, menorQue: c[7] === "1" });
  }
  return { estaciones: [...estaciones.values()], datos: [...datos.values()], rechazos, rechazados: rechazos.length + ilegibles };
}

const DIA = 86_400_000;
export const sumarDias = (fecha: string, dias: number) => new Date(Date.parse(fecha) + dias * DIA).toISOString().slice(0, 10);
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA) + 1;

export function fechaValida(v: string | null | undefined): string | null {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900-01-01" && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v ? v : null;
}

export function diasPorDefecto(red: Red): number {
  return red === "AIRE" ? 7 : red === "MDC" ? 730 : 365;
}

export type Rango = { desde: string; hasta: string };

export const PERIODOS = [
  { clave: "1", nombre: "Último año", anios: 1 },
  { clave: "2", nombre: "Últimos 2 años", anios: 2 },
  { clave: "5", nombre: "Últimos 5 años", anios: 5 },
  { clave: "10", nombre: "Últimos 10 años", anios: 10 },
  { clave: "todo", nombre: "Toda la serie", anios: 0 },
] as const;
export type ClavePeriodo = (typeof PERIODOS)[number]["clave"];

export function restarAnios(fecha: string, anios: number): string {
  const f = new Date(fecha);
  const mes = f.getUTCMonth();
  f.setUTCFullYear(f.getUTCFullYear() - anios);
  if (f.getUTCMonth() !== mes) f.setUTCDate(0);
  return f.toISOString().slice(0, 10);
}

/** Los periodos se cuentan hacia atrás desde el último dato, no desde hoy: hay series que terminaron hace años. */
export function rangoDe(clave: ClavePeriodo, disponible: Rango): Rango {
  const { anios } = PERIODOS.find((p) => p.clave === clave)!;
  const desde = anios ? sumarDias(restarAnios(disponible.hasta, anios), 1) : disponible.desde;
  return { desde: desde > disponible.desde ? desde : disponible.desde, hasta: disponible.hasta };
}

export type Periodo = Rango & { clave: ClavePeriodo | null };

export function leerPeriodo(sp: { periodo?: string; desde?: string; hasta?: string }, disponible: Rango, defecto: ClavePeriodo): Periodo {
  const pedida = PERIODOS.find((p) => p.clave === sp.periodo)?.clave;
  if (pedida) return { clave: pedida, ...rangoDe(pedida, disponible) };
  const desde = fechaValida(sp.desde);
  const hasta = fechaValida(sp.hasta);
  if (!desde && !hasta) return { clave: defecto, ...rangoDe(defecto, disponible) };
  const a = desde ?? disponible.desde;
  const b = hasta ?? disponible.hasta;
  return a <= b ? { clave: null, desde: a, hasta: b } : { clave: null, desde: b, hasta: a };
}

export const MAX_DIAS_DIARIO = 92;

export function agrupaPorMes(red: Red, parametro: string, desde: string, hasta: string): boolean {
  return red !== "MDC" && parametro !== "CAUDAL" && diasEntre(desde, hasta) > MAX_DIAS_DIARIO;
}
