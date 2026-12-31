import { calcularIca, categoriaIca } from "@/lib/red-monitoreo";
import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import { EVENTOS_POR_FASE, type AportesIca7, type Asociacion, type EfectoEnso, type VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { ANIOS_COMPOSICION, categoriaAgua, CATEGORIAS_AGUA, media, MESES, numero, proporcionMismosMeses, PUNTOS_COMPOSICION, Z_ATIPICO, type Dia, type Proporcion } from "@/lib/red-monitoreo-estadistica";
import { decimales, enEstacion, fechaTexto, mayuscula, plural, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";

/** Cada estadístico de un algoritmo: `mide` dice qué es y en qué escala va; `lectura`, qué significa el valor obtenido. */
export type Indicador = { nombre: string; valor: string; mide: string; lectura: string };

const conSigno = (n: number, d = 2) => signo(n, decimales(Math.abs(n), d));
export const desviacion = (xs: number[]) => Math.sqrt(xs.reduce((s, x) => s + (x - media(xs)) ** 2, 0) / xs.length);

/** El nombre de un valor según los cortes de su escala. */
const grado = (x: number, cortes: [number, string][], ultimo: string) => cortes.find(([tope]) => x < tope)?.[1] ?? ultimo;
export const fuerza = (r: number) => grado(Math.abs(r), [[0.2, "muy débil"], [0.4, "débil"], [0.6, "moderada"], [0.8, "fuerte"]], "muy fuerte");

function significancia(p: number, sinEfecto: string, que = "una diferencia como esta"): Indicador {
  return {
    nombre: "Valor p",
    valor: p < 0.001 ? "< 0,001" : decimales(p, 3),
    mide: `Probabilidad de obtener ${que} o mayor si ${sinEfecto}. Límite usado: 0,05.`,
    lectura: p < 0.05 ? "Menor de 0,05: el resultado es estadísticamente significativo." : "0,05 o más: con estos datos no se comprueba el resultado (no es estadísticamente significativo).",
  };
}

export function deTendencia(m: Mineria, { unidad }: Contexto): Indicador[] {
  const t = m.tendencia;
  if (!t) return [];
  const tau = t.s / t.pares;
  const [menor, mayor] = t.entre;
  const nivel = media(m.anios.map((a) => a.valor));
  const cambio = (n: number) => signo(n, numero(Math.abs(n)));
  return [
    {
      nombre: "S de Kendall",
      valor: t.s.toLocaleString("es-CO").replace("-", "−"),
      mide: `Pares de años con aumento menos pares con disminución. Para esta serie, de −${t.pares.toLocaleString("es-CO")} a +${t.pares.toLocaleString("es-CO")}.`,
      lectura: t.s === 0 ? "Los aumentos y las disminuciones se compensan." : `Predominan ${t.s > 0 ? "los aumentos" : "las disminuciones"} por ${plural(Math.abs(t.s), "comparación", "comparaciones")}.`,
    },
    {
      nombre: "Tau de Kendall (τ)",
      valor: conSigno(tau),
      mide: "S dividido entre el número de pares: grado de monotonía de la serie, de −1 a +1.",
      lectura: `Relación ${fuerza(tau)} entre el valor y el paso de los años.`,
    },
    {
      nombre: "Z",
      valor: conSigno(t.z),
      mide: "S estandarizado. Región crítica al 95 % de confianza: |Z| ≥ 1,96.",
      lectura: Math.abs(t.z) >= 1.96 ? `Queda fuera del intervalo: hay tendencia ${t.z > 0 ? "al aumento" : "a la disminución"}.` : "Queda dentro del intervalo: no hay tendencia significativa.",
    },
    significancia(t.p, "no hubiera tendencia", "un cambio como este"),
    {
      nombre: "Pendiente de Sen (b)",
      valor: `${cambio(t.porAnio)} ${unidad} por año`,
      mide: `Mediana de las pendientes entre pares de años. Intervalo de confianza del 95 %: de ${cambio(menor)} a ${cambio(mayor)}.`,
      lectura: `${nivel > 0 ? `Equivale a ${signo(t.porAnio, `${numero(Math.round(Math.abs(t.porAnio / nivel) * 1000) / 10)} %`)} del valor medio por año. ` : ""}${menor < 0 && mayor > 0 ? "El intervalo contiene el cero: la dirección del cambio no está definida." : "El intervalo no contiene el cero: la dirección del cambio está definida."}`,
    },
  ];
}

const amplitud = (xs: number[], de: string): Indicador => {
  const a = (Math.max(...xs) - Math.min(...xs)) / media(xs);
  return { nombre: "Amplitud relativa", valor: porcentaje(a), mide: `Diferencia entre ${de}, como porcentaje del promedio.`, lectura: a < 0.05 ? "La variación es despreciable." : a < 0.25 ? "La variación es leve frente al nivel medio." : a < 0.75 ? "La variación es apreciable frente al nivel medio." : "La variación es del orden del propio nivel medio." };
};

export function deMeses(m: Mineria): Indicador[] {
  const forma = amplitud(m.mes!, "el mes más alto y el más bajo");
  if (!m.pMes) return [forma];
  const { valor: h, n, p } = m.pMes;
  const epsilon = h / (n - 1);
  return [
    { nombre: "H de Kruskal-Wallis", valor: decimales(h, 1), mide: "Separación de los rangos medios entre meses. Valor crítico con 11 grados de libertad: 19,68.", lectura: h > 19.68 ? `Es ${numero(h / 19.68)} veces el valor crítico: al menos un mes difiere de los demás.` : "No alcanza el valor crítico: los meses no se distinguen entre sí." },
    significancia(p, "los doce meses fueran iguales"),
    { nombre: "Épsilon cuadrado (ε²)", valor: decimales(epsilon), mide: "Tamaño del efecto: fracción de la varianza de los rangos explicada por el mes, de 0 a 1. Efecto grande desde 0,26.", lectura: `El ${porcentaje(epsilon)} de la variación del orden de los datos, de menor a mayor, corresponde al mes; el resto, a otras diferencias, entre ellas las de un año a otro. No indica la causa. ${p < 0.05 ? `Efecto ${grado(epsilon, [[0.08, "pequeño"], [0.26, "medio"]], "grande")}.` : "La prueba no es significativa."}` },
    forma,
  ];
}

export function deSemana(m: Mineria): Indicador[] {
  const forma = amplitud(m.semana!, "el día más alto y el más bajo");
  if (!m.pSemana) return [forma];
  const { valor: q, n, p } = m.pSemana;
  const w = q / (n * 6);
  return [
    { nombre: "Q de Friedman", valor: decimales(q, 1), mide: "Separación de los rangos medios entre días, con la semana como bloque. Valor crítico con 6 grados de libertad: 12,59.", lectura: q > 12.59 ? `Es ${numero(q / 12.59)} veces el valor crítico: al menos un día difiere de los demás.` : "No alcanza el valor crítico: los días no se distinguen entre sí." },
    significancia(p, "los siete días fueran iguales"),
    { nombre: "W de Kendall", valor: decimales(w), mide: "Tamaño del efecto: concordancia del orden de los días entre semanas, de 0 a 1.", lectura: `Concordancia ${grado(w, [[0.1, "muy baja"], [0.3, "baja"], [0.5, "moderada"]], "alta")}.${p < 0.05 && w < 0.3 ? " La diferencia entre días aparece en el promedio, pero no se presenta en muchas de las semanas." : ""}` },
    forma,
  ];
}

export function deLluvia(m: Mineria, c: Contexto): Indicador[] {
  const l = m.lluvia!;
  const donde = m.conjunto?.lluvia ? ` Valor de ${c.nombre(m.conjunto.lluvia.ejemplo)}, la estación con la diferencia más marcada.` : "";
  return [
    { nombre: "Probabilidad de superioridad (U / n₁n₂)", valor: decimales(l.superioridad), mide: `Tamaño del efecto: probabilidad de que un día con lluvia supere en concentración a uno sin lluvia. Sin efecto: 0,50.${donde}`, lectura: `Efecto ${grado(Math.abs(l.superioridad - 0.5), [[0.06, "despreciable"], [0.14, "pequeño"], [0.21, "medio"]], "grande")}.` },
    { nombre: "z", valor: decimales(Math.abs(l.z)), mide: "U estandarizado. Región crítica al 95 % de confianza: z ≥ 1,96.", lectura: Math.abs(l.z) >= 1.96 ? "Los dos grupos de días difieren." : "Los dos grupos de días no difieren." },
    significancia(l.p, "la concentración fuera igual en los días con lluvia y sin ella"),
  ];
}

export function deExcedencias(m: Mineria): Indicador[] {
  const { anios, racha, repite } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const base = dias / validos;
  const salida: Indicador[] = [
    { nombre: "Frecuencia de excedencia (E / n)", valor: `${decimales(base * 100, 1)} %`, mide: "Días en excedencia sobre días con dato válido.", lectura: dias === 0 ? "No hubo excedencias." : `Equivale a un día de cada ${numero(Math.round(validos / dias))}.` },
  ];
  if (racha) salida.push({ nombre: "Racha máxima", valor: plural(racha.dias, "día", "días"), mide: "Mayor número de días consecutivos en excedencia.", lectura: racha.dias >= 3 ? "Corresponde a un episodio de acumulación." : "Excedencia puntual, sin episodio." });
  if (dias >= 5 && repite.de >= 5) {
    const p = repite.dias / repite.de;
    salida.push({ nombre: "Persistencia", valor: porcentaje(p), mide: "Frecuencia condicional de excedencia al día siguiente. Con días independientes sería igual a la frecuencia general.", lectura: p > base * 1.5 ? `Es ${numero(p / base)} veces la frecuencia general: las excedencias se agrupan en episodios.` : "Es similar a la frecuencia general: las excedencias son independientes entre sí." });
  }
  return salida;
}

export function deCalendario(dias: Dia[], parametro: string): Indicador[] {
  const indices = dias.map((d) => calcularIca(parametro, d.valor)!);
  const sobre = indices.filter((x) => x > 100).length;
  return [
    { nombre: "ICA del aire medio", valor: numero(Math.round(media(indices))), mide: "Promedio de los índices diarios, en escala de 0 a 500.", lectura: `Corresponde a la categoría ${categoriaIca(Math.round(media(indices))).nombre}.` },
    { nombre: "ICA del aire máximo", valor: numero(Math.max(...indices)), mide: "Mayor índice diario. Dañina para grupos sensibles desde 101; dañina para la salud desde 151.", lectura: grado(Math.max(...indices), [[51, "Categoría Buena en todos los días."], [101, "Sin días por encima de la categoría Aceptable."], [151, "Categoría Dañina a la salud de grupos sensibles."]], "Categoría Dañina a la salud o superior.") },
    { nombre: "Días con índice mayor de 100", valor: porcentaje(sobre / dias.length), mide: "Fracción de los días válidos fuera de las categorías Buena y Aceptable.", lectura: sobre === 0 ? "Ningún día lo superó." : `Son ${plural(sobre, "día", "días")} de ${dias.length}.` },
  ];
}

export function deDesviaciones(m: Mineria): Indicador[] {
  const cambios = m.desviaciones.map((d) => d.cambio);
  const promedio = media(cambios);
  const mismos = cambios.filter((x) => Math.sign(x) === Math.sign(promedio)).length;
  const variacion = desviacion(cambios);
  return [
    { nombre: "Anomalía media (A)", valor: signo(promedio, porcentaje(promedio)), mide: "Promedio de las anomalías de los meses comparados.", lectura: Math.abs(promedio) < 0.05 ? "El periodo estuvo en su nivel habitual." : `El periodo estuvo ${promedio > 0 ? "por encima" : "por debajo"} de lo habitual.` },
    { nombre: "Persistencia del signo", valor: `${mismos} de ${cambios.length}`, mide: "Meses con anomalía del mismo signo que la media. Valor esperado por azar: la mitad.", lectura: mismos >= cambios.length * 0.8 ? "El desvío es sostenido." : "El desvío no es sostenido: los meses cambian de signo." },
    { nombre: "Variación entre meses", valor: `${numero(Math.round(variacion * 100))} puntos`, mide: "Desviación estándar de las anomalías, en puntos porcentuales.", lectura: Math.abs(promedio) > variacion ? "La anomalía media supera la dispersión entre meses." : "La dispersión entre meses supera la anomalía media." },
  ];
}

export function deProporcion(filas: Proporcion[]): Indicador[] {
  const [primero, ultimo] = [filas[0], filas[filas.length - 1]];
  const gruesa = ultimo.total - ultimo.fina;
  const iguales = proporcionMismosMeses(filas);
  const cambio = iguales ? iguales.anios.at(-1)!.valor - iguales.anios[0].valor : 0;
  const alcanza = ultimo.anio - primero.anio + 1 >= ANIOS_COMPOSICION;
  return [
    { nombre: "Razón PM2.5 / PM10 (P)", valor: porcentaje(ultimo.valor / 100), mide: "Fracción másica fina del PM10. Desde 60 % predomina la fracción fina; hasta 40 %, la gruesa. No identifica las fuentes.", lectura: ultimo.valor >= 60 ? "Predomina la fracción fina." : ultimo.valor <= 40 ? "Predomina la fracción gruesa." : "Mezcla de las dos fracciones." },
    { nombre: "Fracción gruesa (PM10 − PM2.5)", valor: `${decimales(gruesa, 1)} µg/m³`, mide: `Masa de las partículas entre 2,5 y 10 micrómetros en ${ultimo.anio}.`, lectura: `Frente a ${decimales(ultimo.fina, 1)} µg/m³ de partículas finas.` },
    ...(iguales ? [{ nombre: `Diferencia con ${primero.anio}`, valor: `${conSigno(cambio, 1)} puntos`, mide: `Diferencia entre el último año y el primero, en puntos porcentuales, solo con los ${plural(iguales.meses.length, "mes que tiene", "meses que tienen")} datos en los dos.`, lectura: !alcanza ? `Con menos de ${ANIOS_COMPOSICION} años no se establece un cambio de composición.` : Math.abs(cambio) < PUNTOS_COMPOSICION ? "La composición se mantiene." : `La fracción ${cambio > 0 ? "fina" : "gruesa"} pesa más que en ${primero.anio}.` }] : []),
  ];
}

export const VARIABLES: Record<VariableIca7, string> = {
  oxigeno: "oxígeno disuelto",
  sst: "sólidos suspendidos",
  dqo: "DQO",
  conductividad: "conductividad",
  nitrogenoFosforo: "relación nitrógeno/fósforo",
  ph: "pH",
  coliformes: "coliformes fecales",
};

export function deCategorias(m: Mineria, c: Contexto): Indicador[] {
  const a = m.aportes;
  const u = m.ultimaMuestra;
  if (!a || !u) return [];
  const nombre = (v: number) => CATEGORIAS_AGUA[categoriaAgua(v)].nombre;
  return [
    { nombre: "ICA7 medio", valor: decimales(a.ica7), mide: "Promedio del índice en las muestras del periodo, en escala de 0 a 1.", lectura: `Corresponde a la categoría ${nombre(a.ica7)}. Distancia a la condición óptima: ${decimales(1 - a.ica7)}.` },
    { nombre: "ICA7 de la última muestra", valor: decimales(u.valor), mide: `Índice del ${fechaTexto(u.fecha)}${enEstacion(m, u.estacionId, c)}.`, lectura: `Categoría ${nombre(u.valor)}. ${Math.abs(u.valor - a.ica7) < 0.05 ? "Está en el nivel medio del periodo." : `Está ${decimales(Math.abs(u.valor - a.ica7))} por ${u.valor > a.ica7 ? "encima" : "debajo"} del promedio del periodo.`}` },
  ];
}

export function deAportes(a: AportesIca7): Indicador[] {
  const [primera] = a.variables;
  const limitante = a.variables.reduce((x, v) => (v.limitante > x.limitante ? v : x));
  return [
    { nombre: "Pérdida total (1 − ICA7)", valor: decimales(1 - a.ica7), mide: "Distancia entre el índice medio y la condición óptima. Es la suma de lo que resta cada variable.", lectura: `Se reparte entre siete variables. La mayor parte, ${porcentaje(primera.parte)}, es de ${VARIABLES[primera.variable]}.` },
    { nombre: `Subíndice medio de ${VARIABLES[primera.variable]} (I)`, valor: decimales(primera.subindice), mide: "Condición de la variable, de 0 (la más desfavorable) a 1 (la más favorable).", lectura: grado(primera.subindice, [[0.26, "Condición crítica."], [0.51, "Condición deficiente."], [0.71, "Condición intermedia."]], "Condición favorable.") },
    { nombre: "Variable limitante", valor: VARIABLES[limitante.variable], mide: "Variable con el subíndice más bajo en el mayor número de muestras.", lectura: `Fue la más desfavorable en ${limitante.limitante.toLocaleString("es-CO")} de ${plural(a.muestras, "muestra", "muestras")} (${porcentaje(limitante.limitante / a.muestras)}).` },
  ];
}

export function deHistorico(m: Mineria): Indicador[] {
  const xs = m.meses.flatMap((f) => f.valores.filter((v): v is number => v !== null));
  const cv = desviacion(xs) / media(xs);
  const completos = m.meses.filter((f) => f.valores.every((v) => v !== null)).map((f) => f.valores as number[]);
  const salida: Indicador[] = [
    { nombre: "Coeficiente de variación", valor: porcentaje(cv), mide: "Desviación estándar de los valores mensuales sobre su promedio.", lectura: `Variabilidad ${grado(cv, [[0.15, "baja"], [0.35, "moderada"], [0.7, "alta"]], "muy alta")}.` },
  ];
  if (completos.length >= 3) {
    const picos = completos.map((f) => f.indexOf(Math.max(...f)));
    const veces = MESES.map((_, i) => picos.filter((x) => x === i).length);
    const mayor = Math.max(...veces);
    const parte = mayor / completos.length;
    salida.push({ nombre: "Repetición del mes más alto", valor: `${mayor} de ${plural(completos.length, "año", "años")}`, mide: "Años completos con el máximo en el mismo mes. Valor esperado por azar: 1 de cada 12.", lectura: mayor === 1 ? "El máximo se presenta en un mes distinto cada año." : `${mayuscula(MESES[veces.indexOf(mayor)])} concentra los máximos. ${parte >= 0.5 ? "La época del máximo es estable." : "La época del máximo cambia de un año a otro."}` });
  }
  return salida;
}

export function deAtipicos(m: Mineria, c: Contexto): Indicador[] {
  const l = m.masLejano;
  if (!l) return [];
  const parte = m.totalAtipicos / m.dias;
  return [
    { nombre: "z modificado más alto", valor: decimales(l.z, 1), mide: `Distancia estandarizada a la mediana${c.p.mejor === "menos" ? ", en escala logarítmica" : ""}, con umbral de 3,5. Registro del ${fechaTexto(l.fecha)}${enEstacion(m, l.estacionId, c)}: ${numero(l.valor)} ${c.unidad}.`, lectura: l.z >= Z_ATIPICO ? `Supera ${numero(l.z / Z_ATIPICO)} veces el umbral.` : "Por debajo del umbral: sin registros atípicos." },
    { nombre: "Mediana y MAD", valor: `${numero(l.mediana)} y ${numero(l.mad)} ${c.unidad}`, mide: c.p.red === "AIRE" && c.p.mejor === "menos" ? "Valor central y dispersión de los registros del mismo mes calendario." : "Estimadores robustos de posición y dispersión de la serie.", lectura: `El registro equivale a ${numero(l.veces)} veces la mediana.` },
    { nombre: "Frecuencia de atípicos", valor: `${decimales(parte * 100, 1)} %`, mide: "Registros sobre el umbral en el total de la serie. Valor esperado en una distribución normal: 0,05 %.", lectura: parte > 0.005 ? "Distribución de cola pesada: los extremos son más frecuentes que en una normal." : "Del orden esperado." },
  ];
}

export function deMaximos(m: Mineria, { unidad }: Contexto): Indicador[] {
  const r = m.retorno;
  if (!r) return m.atipicos[0] ? [{ nombre: "Máximo diario x₍₁₎", valor: `${numero(m.atipicos[0].valor)} ${unidad}`, mide: "Mayor lluvia registrada en un día.", lectura: m.conjunto ? "El periodo de retorno se calcula al elegir una sola estación con diez años completos o más." : "El periodo de retorno requiere diez años completos o más." }] : [];
  return [
    { nombre: "Media de los máximos anuales", valor: `${numero(r.media)} ${unidad}`, mide: `Promedio del día más lluvioso de cada año, en ${r.anios} años completos. Desviación estándar: ${numero(r.desviacion)} ${unidad}.`, lectura: `Coeficiente de variación: ${porcentaje(r.desviacion / r.media)}.` },
    { nombre: "Periodo de retorno del máximo (T)", valor: `${numero(Math.round(r.periodo))} años`, mide: `Intervalo medio de recurrencia de lluvias diarias iguales o mayores que ${numero(r.maximo)} ${unidad}.`, lectura: `Probabilidad anual de excedencia: ${decimales(100 / r.periodo, 1)} %.${r.periodo > 2 * r.anios ? " Supera el doble de la serie: es una extrapolación." : ""}` },
    { nombre: "Lluvia de diseño a 10 y 25 años", valor: `${numero(r.diez)} y ${numero(r.veinticinco)} ${unidad}`, mide: "Lluvia diaria asociada a los periodos de retorno de 10 y 25 años.", lectura: "Probabilidad anual de excedencia: 10 % y 4 %." },
  ];
}

export function deComparacion(comparadas: Comparada[], { unidad }: Contexto): Indicador[] {
  const xs = comparadas.map((e) => e.ultimo.valor);
  if (xs.length < 2) return [];
  const cv = desviacion(xs) / media(xs);
  const salida: Indicador[] = [
    { nombre: "Coeficiente de variación espacial", valor: porcentaje(cv), mide: "Desviación estándar entre estaciones, como porcentaje de su promedio.", lectura: grado(cv, [[0.15, "Las estaciones son similares: domina un nivel común."], [0.4, "Hay contrastes moderados entre sitios."]], "Hay contrastes marcados: pesan las condiciones de cada sitio.") },
  ];
  if (comparadas.every((e) => e.grupo !== null)) {
    const grupos = [0, 1, 2].map((g) => comparadas.filter((e) => e.grupo === g).map((e) => e.ultimo.valor));
    // Con valores de órdenes de magnitud distintos el agrupamiento usa el logaritmo; la varianza explicada también.
    const log = Math.min(...xs) > 0 && Math.max(...xs) / Math.min(...xs) > 100;
    const suma = (ys: number[]) => {
      const v = log ? ys.map(Math.log) : ys;
      return desviacion(v) ** 2 * v.length;
    };
    const explicada = 1 - grupos.reduce((s, g) => s + suma(g), 0) / suma(xs);
    salida.push(
      { nombre: "Centros de los grupos (μ)", valor: grupos.map((g) => numero(media(g))).join(" · "), mide: `Promedio de las estaciones de nivel bajo, medio y alto, en ${unidad}.`, lectura: `El nivel alto es ${numero(media(grupos[2]) / media(grupos[0]))} veces el bajo.` },
      { nombre: "Varianza explicada", valor: porcentaje(explicada), mide: "Fracción de la varianza entre estaciones explicada por los tres grupos.", lectura: explicada >= 0.8 ? "Los grupos están bien separados." : "Los grupos se superponen en parte: los límites entre niveles son aproximados." },
    );
  }
  return salida;
}

export function deAsociaciones(as: Asociacion[], diaria: boolean, nombre: (codigo: string) => string): Indicador[] {
  const a = as[0];
  return [
    { nombre: "Rho de Spearman (ρ) más alto", valor: conSigno(a.rho), mide: `Asociación monótona entre los rangos, de −1 a +1. Corresponde a ${nombre(a.parametro)}.`, lectura: `Relación ${a.rho > 0 ? "directa" : "inversa"} ${fuerza(a.rho)}: comparten el ${porcentaje(a.rho ** 2)} de la varianza de los rangos.` },
    ...(diaria ? [{ nombre: "Datos independientes (n*)", valor: numero(a.efectivos), mide: `Tamaño efectivo de los ${a.n.toLocaleString("es-CO")} pares medidos, corregido por autocorrelación temporal y por correlación entre estaciones.`, lectura: a.efectivos < a.n * 0.5 ? "La autocorrelación reduce la información a menos de la mitad." : "La autocorrelación es baja." }] : []),
    significancia(a.p, "los dos parámetros no tuvieran relación"),
    { nombre: "Asociaciones significativas", valor: `${as.filter((x) => x.clara).length} de ${as.length}`, mide: "Parámetros con ρ de 0,20 o más, en cualquier sentido, y valor p menor de 0,05 tras la corrección de Bonferroni.", lectura: "La interpretación se limita a estas asociaciones." },
  ];
}

export function deEnso(e: EfectoEnso): Indicador[] {
  // Dos grupos: los episodios de El Niño y los de La Niña.
  const critico = 3.84;
  const [nino, nina] = [e.fases.find((f) => f.fase === "nino")!, e.fases.find((f) => f.fase === "nina")!];
  return [
    { nombre: "Contraste El Niño − La Niña", valor: `${signo(nino.cambio - nina.cambio, numero(Math.round(Math.abs(nino.cambio - nina.cambio) * 100)))} puntos`, mide: "Diferencia entre las anomalías medias de las dos fases, en puntos porcentuales.", lectura: `El valor es ${nino.cambio > nina.cambio ? "mayor" : "menor"} en El Niño que en La Niña.` },
    { nombre: "Episodios comparados", valor: `${e.eventos.nino} y ${e.eventos.nina}`, mide: "Episodios de El Niño y de La Niña con datos. Los meses seguidos de una misma fase forman un episodio y cuentan una vez.", lectura: e.prueba ? "Alcanzan para comparar las dos fases." : `Se requieren ${EVENTOS_POR_FASE} de cada fase para la prueba.` },
    ...(e.prueba
      ? [
          { nombre: "H de Kruskal-Wallis", valor: decimales(e.prueba.valor, 1), mide: `Separación de los rangos medios entre los episodios de las dos fases. Valor crítico: ${decimales(critico)}.`, lectura: e.prueba.valor > critico ? "Las fases difieren." : "Las fases no difieren." },
          significancia(e.prueba.p, "las fases fueran iguales"),
        ]
      : []),
    { nombre: "Rho con el ONI (ρ)", valor: conSigno(e.rho), mide: "Relación entre la intensidad del fenómeno y la anomalía de cada mes, de −1 a +1.", lectura: `Relación ${e.rho > 0 ? "directa" : "inversa"} ${fuerza(e.rho)}.` },
  ];
}

