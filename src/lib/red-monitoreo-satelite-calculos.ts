/** Cálculos de «Datos satelitales». No consultan nada. Los meses se escriben «2026-11». */

export const esMes = (t: string | undefined): t is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(t ?? "");

const partes = (mes: string) => mes.split("-").map(Number) as [number, number];

export function sumarMeses(mes: string, n: number): string {
  const [a, m] = partes(mes);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export const diasDelMes = (mes: string) => {
  const [a, m] = partes(mes);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
};

export function mesesEntre(desde: string, hasta: string): string[] {
  const salida: string[] = [];
  for (let m = desde; m <= hasta; m = sumarMeses(m, 1)) salida.push(m);
  return salida;
}

/** «noviembre de 2026». */
export const nombreMes = (mes: string) => new Date(`${mes}-15T00:00:00Z`).toLocaleDateString("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
/** «noviembre». */
export const soloMes = (mes: string) => nombreMes(mes).split(" ")[0];
/** «nov 2026», para los ejes. */
export const mesCorto = (mes: string) => new Date(`${mes}-15T00:00:00Z`).toLocaleDateString("es-CO", { month: "short", year: "2-digit", timeZone: "UTC" }).replace(" de ", " ").replace(".", "");

/** Promedio de [valor, peso] sin los valores que faltan; NaN si no queda ninguno. */
export function ponderado(pares: [number, number][]): number {
  let suma = 0;
  let total = 0;
  for (const [v, p] of pares) {
    if (!Number.isFinite(v)) continue;
    suma += v * p;
    total += p;
  }
  return total ? suma / total : NaN;
}

export const media = (v: number[]) => ponderado(v.map((x) => [x, 1]));

/** Ajuste de la lluvia del satélite en un punto: el de las estaciones con normales, con más peso las cercanas. `m` es el mes, de 0 a 11. */
export function factorEn(normales: { lat: number; lon: number; factor: number[] }[], lat: number, lon: number, m: number): number {
  return ponderado(normales.map((e) => [e.factor[m], 1 / Math.max((lat - e.lat) ** 2 + (lon - e.lon) ** 2, 1e-4)]));
}

/** Lugar que ocupa un año entre los mismos meses de todos los años, contando desde el menor y desde el mayor (1 = el extremo). */
export function puesto(valores: { anio: number; valor: number }[], anio: number) {
  const validos = valores.filter((v) => Number.isFinite(v.valor));
  const actual = validos.find((v) => v.anio === anio);
  if (!actual) return null;
  return { menor: validos.filter((v) => v.valor < actual.valor).length + 1, mayor: validos.filter((v) => v.valor > actual.valor).length + 1, de: validos.length };
}

export const SECTORES = ["norte", "nororiente", "oriente", "suroriente", "sur", "suroccidente", "occidente", "noroccidente"] as const;

/** Sector de donde viene el viento: 0 es el norte y siguen cada 45°. */
export const sectorDe = (grados: number) => Math.floor((((grados % 360) + 360 + 22.5) % 360) / 45);

/** Porcentaje del tiempo en cada sector y el sector dominante. */
export function rosa(conteos: number[]) {
  const total = conteos.reduce((t, n) => t + n, 0);
  const porcentajes = conteos.map((n) => (total ? (100 * n) / total : 0));
  const dominante = porcentajes.indexOf(Math.max(...porcentajes));
  return { porcentajes, dominante, total };
}

/** El mes pedido en la dirección, si está entre el primero y el último; si no, el último. */
export function elegirMes(pedido: string | string[] | undefined, primero: string, ultimo: string): string {
  const mes = [pedido].flat()[0];
  return esMes(mes) && mes >= primero && mes <= ultimo ? mes : ultimo;
}

/** La temperatura del aire baja 5,8 °C por cada 1.000 m de altura en las estaciones de la jurisdicción (2024-2026). */
export const GRADIENTE = -0.0058;
/** Con menos estaciones en el mes no se estima. */
export const MINIMO_ESTACIONES = 5;

/**
 * Temperatura según la altura, a partir de las estaciones de un mes: cada una se lleva al nivel del mar y se toma el valor
 * central, que no se mueve por un sensor malo. null si son muy pocas.
 */
export function rectaPorAltura(estaciones: { altura: number; media: number }[]): ((altura: number) => number) | null {
  if (estaciones.length < MINIMO_ESTACIONES) return null;
  const v = estaciones.map((e) => e.media - GRADIENTE * e.altura).sort((a, b) => a - b);
  const nivelDelMar = (v[Math.floor((v.length - 1) / 2)] + v[Math.ceil((v.length - 1) / 2)]) / 2;
  return (altura) => nivelDelMar + GRADIENTE * altura;
}

const unDecimal = (v: number) => v.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Cuánto se apartó el mes de lo normal cuando hay varias fuentes (el modelo y las estaciones con normal): se dice el rango,
 * no una sola cifra. Si no coinciden en el sentido, no se afirma que fue más cálido ni más frío.
 */
export function apartamiento(valores: number[]): { tono: string; cuanto: string } {
  const v = valores.map((x) => Math.round(x * 10) / 10);
  const [menor, mayor] = [Math.min(...v), Math.max(...v)];
  if (menor > 0 || mayor < 0) {
    const calido = menor > 0;
    const [a, b] = calido ? [menor, mayor] : [-mayor, -menor];
    const cifras = a === b ? `cerca de ${unDecimal(a)}` : `entre ${unDecimal(a)} y ${unDecimal(b)}`;
    return { tono: `más ${calido ? "cálido" : "frío"} de lo normal`, cuanto: `${cifras} °C por ${calido ? "encima" : "debajo"}` };
  }
  const conSigno = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${unDecimal(Math.abs(x))}`;
  return { tono: "cercano a lo normal", cuanto: menor === mayor ? "sin diferencia" : `entre ${conSigno(menor)} y ${conSigno(mayor)} °C, según la fuente` };
}

/** El municipio pedido en la dirección, si es de la jurisdicción. */
export function elegirMunicipio(pedido: string | string[] | undefined, municipios: string[]): string | undefined {
  const m = [pedido].flat()[0];
  return m && municipios.includes(m) ? m : undefined;
}

/** «cerca de lo normal», «38 % menos que lo normal» o «20 % más que lo normal». */
export function frenteALoNormal(valor: number, normal: number): string {
  const d = Math.round((valor / normal - 1) * 100);
  return Math.abs(d) < 10 ? "cerca de lo normal" : `${Math.abs(d)} % ${d < 0 ? "menos" : "más"} que lo normal`;
}

/** Significado y seguimiento de la lluvia de un mes frente a la normal, con el mismo margen de `frenteALoNormal`. */
export function lecturaFrenteALoNormal(valor: number, normal: number): { significado: string; seguimiento: string } {
  const d = Math.round((valor / normal - 1) * 100);
  if (Math.abs(d) < 10) return { significado: "Por lo anterior, la lluvia fue la esperada para la época.", seguimiento: "En consecuencia, se recomienda continuar el seguimiento mensual." };
  return d < 0
    ? { significado: "Por lo anterior, el mes aportó menos agua de la usual a las corrientes.", seguimiento: "En consecuencia, se recomienda revisar los caudales y los niveles de las corrientes." }
    : { significado: "Por lo anterior, el mes aportó más agua de la usual, condición que favorece las crecientes y los deslizamientos.", seguimiento: "En consecuencia, se recomienda vigilar los niveles de las corrientes y las zonas de ladera." };
}

/** «el segundo noviembre más seco de 26»; null si no está entre los cinco extremos. */
export function extremo(p: { menor: number; mayor: number; de: number } | null, mes: string, bajo: string, alto: string): string | null {
  if (!p || p.de < 5) return null;
  const orden = ["", "", "segundo ", "tercer ", "cuarto ", "quinto "];
  const [lugar, como] = p.menor <= p.mayor ? [p.menor, bajo] : [p.mayor, alto];
  return lugar <= 5 ? `el ${orden[lugar]}${soloMes(mes)} más ${como} de ${p.de}` : null;
}
