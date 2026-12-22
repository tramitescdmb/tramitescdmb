import { calcularIca, categoriaIca } from "@/lib/red-monitoreo";
import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import type { AportesIca7, Asociacion, EfectoEnso, VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { categoriaAgua, CATEGORIAS_AGUA, media, MESES, numero, Z_ATIPICO, type Dia, type Proporcion } from "@/lib/red-monitoreo-estadistica";
import { decimales, enEstacion, fechaTexto, mayuscula, plural, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";

/** Cada estadístico de un algoritmo: `mide` dice qué es y en qué escala va; `lectura`, qué significa el valor obtenido. */
export type Indicador = { nombre: string; valor: string; mide: string; lectura: string };

const conSigno = (n: number, d = 2) => signo(n, decimales(Math.abs(n), d));
export const desviacion = (xs: number[]) => Math.sqrt(xs.reduce((s, x) => s + (x - media(xs)) ** 2, 0) / xs.length);

/** El nombre de un valor según los cortes de su escala. */
const grado = (x: number, cortes: [number, string][], ultimo: string) => cortes.find(([tope]) => x < tope)?.[1] ?? ultimo;
export const fuerza = (r: number) => grado(Math.abs(r), [[0.2, "muy débil"], [0.4, "débil"], [0.6, "moderada"], [0.8, "fuerte"]], "muy fuerte");

function significancia(p: number, sinEfecto: string): Indicador {
  return {
    nombre: "Valor p",
    valor: p < 0.001 ? "< 0,001" : decimales(p, 3),
    mide: `Probabilidad de obtener un resultado igual o más marcado si ${sinEfecto}. El criterio usual es 0,05.`,
    lectura: p < 0.001 ? "Menos de 1 caso en 1.000: el azar se descarta con amplio margen." : `Equivale a ${numero(Math.round(p * 1000) / 10)} casos de cada 100. ${p < 0.05 ? "Es menor de 5, de modo que se descarta el azar." : "Es mayor de 5, de modo que no se puede descartar el azar."}`,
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
      mide: `Comparaciones entre años en que el valor subió menos aquellas en que bajó. Aquí puede ir de −${t.pares.toLocaleString("es-CO")} a +${t.pares.toLocaleString("es-CO")}.`,
      lectura: t.s === 0 ? "Los aumentos y las disminuciones se compensan." : `Predominan ${t.s > 0 ? "los aumentos" : "las disminuciones"} por ${plural(Math.abs(t.s), "comparación", "comparaciones")}.`,
    },
    {
      nombre: "Tau de Kendall (τ)",
      valor: conSigno(tau),
      mide: "S dividido entre el total de comparaciones: mide qué tan constante es el cambio, de −1 (baja todos los años) a +1 (sube todos los años).",
      lectura: `Relación ${fuerza(tau)} entre el valor y el paso de los años.`,
    },
    {
      nombre: "Z",
      valor: conSigno(t.z),
      mide: "S expresado en desviaciones estándar. Fuera del intervalo de −1,96 a +1,96 hay tendencia con 95 % de confianza.",
      lectura: Math.abs(t.z) >= 1.96 ? `Queda fuera del intervalo: hay tendencia ${t.z > 0 ? "al aumento" : "a la disminución"}.` : "Queda dentro del intervalo: la serie no se distingue de una sin tendencia.",
    },
    significancia(t.p, "no hubiera tendencia"),
    {
      nombre: "Pendiente de Sen (b)",
      valor: `${cambio(t.porAnio)} ${unidad} por año`,
      mide: `Cambio anual típico: la mediana de los cambios entre todos los pares de años. Su intervalo de confianza del 95 % va de ${cambio(menor)} a ${cambio(mayor)}.`,
      lectura: `${nivel > 0 ? `Equivale a ${signo(t.porAnio, `${numero(Math.round(Math.abs(t.porAnio / nivel) * 1000) / 10)} %`)} del valor medio por año. ` : ""}${menor < 0 && mayor > 0 ? "El intervalo contiene el cero: la dirección del cambio no está definida." : "El intervalo no contiene el cero: la dirección del cambio está definida."}`,
    },
  ];
}

const amplitud = (xs: number[], de: string): Indicador => {
  const a = (Math.max(...xs) - Math.min(...xs)) / media(xs);
  return { nombre: "Amplitud relativa", valor: porcentaje(a), mide: `Distancia entre ${de}, como porcentaje del promedio.`, lectura: a < 0.05 ? "La variación es despreciable." : a < 0.25 ? "La variación es leve frente al nivel medio." : a < 0.75 ? "La variación es apreciable frente al nivel medio." : "La variación es del orden del propio nivel medio." };
};

export function deMeses(m: Mineria): Indicador[] {
  const forma = amplitud(m.mes!, "el mes más alto y el más bajo");
  if (!m.pMes) return [forma];
  const { valor: h, n, p } = m.pMes;
  const epsilon = h / (n - 1);
  return [
    { nombre: "H de Kruskal-Wallis", valor: decimales(h, 1), mide: "Separación entre los meses al ordenar todos los datos. Vale 0 si los meses son iguales; con doce meses, el valor crítico es 19,68.", lectura: h > 19.68 ? `Es ${numero(h / 19.68)} veces el valor crítico: al menos un mes difiere de los demás.` : "No alcanza el valor crítico: los meses no se distinguen entre sí." },
    significancia(p, "todos los meses fueran iguales"),
    { nombre: "Épsilon cuadrado (ε²)", valor: decimales(epsilon), mide: "Parte de la variación entre los datos mensuales que se explica por el mes del año, de 0 a 1. Desde 0,26 el efecto es grande.", lectura: `El mes explica el ${porcentaje(epsilon)} de la variación; el resto corresponde a diferencias entre años. ${p < 0.05 ? `Efecto ${grado(epsilon, [[0.08, "pequeño"], [0.26, "medio"]], "grande")}.` : "Como la prueba no es significativa, esta parte puede deberse al azar."}` },
    forma,
  ];
}

export function deSemana(m: Mineria): Indicador[] {
  const forma = amplitud(m.semana!, "el día más alto y el más bajo");
  if (!m.pSemana) return [forma];
  const { valor: q, n, p } = m.pSemana;
  const w = q / (n * 6);
  return [
    { nombre: "Q de Friedman", valor: decimales(q, 1), mide: "Separación entre los días al ordenarlos dentro de cada semana. Vale 0 si ningún día se repite arriba o abajo; con siete días, el valor crítico es 12,59.", lectura: q > 12.59 ? `Es ${numero(q / 12.59)} veces el valor crítico: al menos un día difiere de los demás.` : "No alcanza el valor crítico: los días no se distinguen entre sí." },
    significancia(p, "todos los días fueran iguales"),
    { nombre: "W de Kendall", valor: decimales(w), mide: "Concordancia entre las semanas: 0 si cada una ordena los días de forma distinta y 1 si todas los ordenan igual.", lectura: `Concordancia ${grado(w, [[0.1, "muy baja"], [0.3, "baja"], [0.5, "moderada"]], "alta")}.${p < 0.05 && w < 0.3 ? " El ciclo existe en el promedio, pero muchas semanas no lo siguen." : ""}` },
    forma,
  ];
}

export function deLluvia(m: Mineria, c: Contexto): Indicador[] {
  const l = m.lluvia!;
  const donde = m.conjunto?.lluvia ? ` Valor de ${c.nombre(m.conjunto.lluvia.ejemplo)}, la estación con la diferencia más marcada.` : "";
  return [
    { nombre: "Probabilidad de superioridad (U / n₁n₂)", valor: decimales(l.superioridad), mide: `Probabilidad de que un día con lluvia tenga más concentración que uno sin lluvia. Con 0,50 no hay diferencia.${donde}`, lectura: `En ${numero(Math.round(l.superioridad * 100))} de cada 100 parejas de días, el lluvioso tuvo la concentración más alta. Efecto ${grado(Math.abs(l.superioridad - 0.5), [[0.06, "despreciable"], [0.14, "pequeño"], [0.21, "medio"]], "grande")}.` },
    { nombre: "z", valor: decimales(Math.abs(l.z)), mide: "Distancia entre U y el valor esperado sin efecto de la lluvia, en desviaciones estándar. Desde 1,96 los grupos difieren con 95 % de confianza.", lectura: Math.abs(l.z) >= 1.96 ? "Supera el umbral: los dos grupos de días son distintos." : "No llega al umbral: los dos grupos de días no se distinguen." },
    significancia(l.p, "la lluvia no influyera"),
  ];
}

export function deExcedencias(m: Mineria): Indicador[] {
  const { anios, racha, repite } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const base = dias / validos;
  const salida: Indicador[] = [
    { nombre: "Frecuencia de excedencia (E / n)", valor: `${decimales(base * 100, 1)} %`, mide: "Días sobre el límite entre los días medidos.", lectura: dias === 0 ? "No hubo excedencias." : `Equivale a un día de cada ${numero(Math.round(validos / dias))}.` },
  ];
  if (racha) salida.push({ nombre: "Racha máxima", valor: plural(racha.dias, "día", "días"), mide: "Mayor número de días seguidos sobre el límite. Un día que cumple o sin dato la interrumpe.", lectura: racha.dias >= 3 ? "Corresponde a un episodio de acumulación, no a un hecho aislado." : "No llega a formar un episodio." });
  if (dias >= 5 && repite.de >= 5) {
    const p = repite.dias / repite.de;
    salida.push({ nombre: "Persistencia", valor: porcentaje(p), mide: "Probabilidad de que a un día sobre el límite le siga otro. Si los días fueran independientes, sería igual a la frecuencia de excedencia.", lectura: p > base * 1.5 ? `Es ${numero(p / base)} veces la frecuencia general: las excedencias llegan agrupadas.` : "Es similar a la frecuencia general: las excedencias llegan dispersas." });
  }
  return salida;
}

export function deCalendario(dias: Dia[], parametro: string): Indicador[] {
  const indices = dias.map((d) => calcularIca(parametro, d.valor)!);
  const sobre = indices.filter((x) => x > 100).length;
  return [
    { nombre: "ICA del aire medio", valor: numero(Math.round(media(indices))), mide: "Promedio de los índices diarios, de 0 a 500. El valor 100 corresponde al límite diario de la norma.", lectura: `Corresponde a la categoría ${categoriaIca(Math.round(media(indices))).nombre}.` },
    { nombre: "ICA del aire máximo", valor: numero(Math.max(...indices)), mide: "Índice del día más alto. Desde 101 el aire es dañino para grupos sensibles; desde 151, para toda la población.", lectura: grado(Math.max(...indices), [[51, "Ni el peor día salió de la categoría Buena."], [101, "Ni el peor día superó la categoría Aceptable."], [151, "El peor día fue dañino para los grupos sensibles."]], "El peor día fue dañino para toda la población.") },
    { nombre: "Días con índice mayor de 100", valor: porcentaje(sobre / dias.length), mide: "Parte de los días medidos en que se superó el límite diario.", lectura: sobre === 0 ? "Ningún día lo superó." : `Son ${plural(sobre, "día", "días")} de ${dias.length}.` },
  ];
}

export function deDesviaciones(m: Mineria): Indicador[] {
  const cambios = m.desviaciones.map((d) => d.cambio);
  const promedio = media(cambios);
  const mismos = cambios.filter((x) => Math.sign(x) === Math.sign(promedio)).length;
  const variacion = desviacion(cambios);
  return [
    { nombre: "Anomalía media (A)", valor: signo(promedio, porcentaje(promedio)), mide: "Promedio de las anomalías de los meses mostrados. Con 0 % el periodo fue normal.", lectura: Math.abs(promedio) < 0.05 ? "El periodo estuvo en su nivel habitual." : `El periodo estuvo ${promedio > 0 ? "por encima" : "por debajo"} de lo habitual.` },
    { nombre: "Persistencia del signo", valor: `${mismos} de ${cambios.length}`, mide: "Meses con anomalía del mismo signo que el promedio. Por azar se esperaría cerca de la mitad.", lectura: mismos >= cambios.length * 0.8 ? "El desvío es sostenido y no de un mes aislado." : "El desvío no es sostenido: los meses cambian de signo." },
    { nombre: "Variación entre meses", valor: `${numero(Math.round(variacion * 100))} puntos`, mide: "Desviación estándar de las anomalías, en puntos porcentuales.", lectura: Math.abs(promedio) > variacion ? "La anomalía media supera la variación entre meses: el cambio es claro." : "La variación entre meses es mayor que la anomalía media: el cambio es poco definido." },
  ];
}

export function deProporcion(filas: Proporcion[]): Indicador[] {
  const [primero, ultimo] = [filas[0], filas[filas.length - 1]];
  const gruesa = ultimo.total - ultimo.fina;
  return [
    { nombre: "Razón PM2.5 / PM10 (P)", valor: porcentaje(ultimo.valor / 100), mide: "Parte fina de la masa de PM10. Desde 60 % predominan las partículas de combustión y secundarias; hasta 40 %, las de origen mecánico.", lectura: ultimo.valor >= 60 ? "Predomina la fracción fina." : ultimo.valor <= 40 ? "Predomina la fracción gruesa." : "Mezcla de las dos fracciones." },
    { nombre: "Fracción gruesa (PM10 − PM2.5)", valor: `${decimales(gruesa, 1)} µg/m³`, mide: `Masa de las partículas entre 2,5 y 10 micrómetros en ${ultimo.anio}: polvo de vías, suelo y obras.`, lectura: `Frente a ${decimales(ultimo.fina, 1)} µg/m³ de partículas finas.` },
    ...(filas.length > 1 ? [{ nombre: `Cambio desde ${primero.anio}`, valor: `${conSigno(ultimo.valor - primero.valor, 1)} puntos`, mide: "Diferencia entre el último año y el primero, en puntos porcentuales.", lectura: Math.abs(ultimo.valor - primero.valor) < 5 ? "La composición se mantiene." : `La composición cambió hacia la fracción ${ultimo.valor > primero.valor ? "fina" : "gruesa"}.` }] : []),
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
    { nombre: "ICA7 medio", valor: decimales(a.ica7), mide: "Promedio del índice en las muestras del periodo, de 0 (muy mala) a 1 (buena).", lectura: `Corresponde a la categoría ${nombre(a.ica7)}. Le faltan ${decimales(1 - a.ica7)} para la condición óptima.` },
    { nombre: "ICA7 de la última muestra", valor: decimales(u.valor), mide: `Índice del ${fechaTexto(u.fecha)}${enEstacion(m, u.estacionId, c)}.`, lectura: `Categoría ${nombre(u.valor)}. ${Math.abs(u.valor - a.ica7) < 0.05 ? "Está en el nivel medio del periodo." : `Está ${decimales(Math.abs(u.valor - a.ica7))} por ${u.valor > a.ica7 ? "encima" : "debajo"} del promedio del periodo.`}` },
  ];
}

export function deAportes(a: AportesIca7): Indicador[] {
  const [primera] = a.variables;
  const limitante = a.variables.reduce((x, v) => (v.limitante > x.limitante ? v : x));
  return [
    { nombre: "Pérdida total (1 − ICA7)", valor: decimales(1 - a.ica7), mide: "Distancia entre el índice medio y la condición óptima. Es la suma de lo que resta cada variable.", lectura: `Se reparte entre siete variables. La mayor parte, ${porcentaje(primera.parte)}, es de ${VARIABLES[primera.variable]}.` },
    { nombre: `Subíndice medio de ${VARIABLES[primera.variable]} (I)`, valor: decimales(primera.subindice), mide: "Condición de la variable, de 0 (la más desfavorable) a 1 (la más favorable).", lectura: grado(primera.subindice, [[0.26, "Condición crítica."], [0.51, "Condición deficiente."], [0.71, "Condición intermedia."]], "Condición favorable.") },
    { nombre: "Variable limitante", valor: VARIABLES[limitante.variable], mide: "La que tuvo el subíndice más bajo en más muestras.", lectura: `Fue la más desfavorable en ${limitante.limitante.toLocaleString("es-CO")} de ${plural(a.muestras, "muestra", "muestras")} (${porcentaje(limitante.limitante / a.muestras)}).` },
  ];
}

export function deHistorico(m: Mineria): Indicador[] {
  const xs = m.meses.flatMap((f) => f.valores.filter((v): v is number => v !== null));
  const cv = desviacion(xs) / media(xs);
  const completos = m.meses.filter((f) => f.valores.every((v) => v !== null)).map((f) => f.valores as number[]);
  const salida: Indicador[] = [
    { nombre: "Coeficiente de variación", valor: porcentaje(cv), mide: "Desviación estándar de los meses entre su promedio: mide qué tan irregular es la serie.", lectura: `Variabilidad ${grado(cv, [[0.15, "baja"], [0.35, "moderada"], [0.7, "alta"]], "muy alta")}.` },
  ];
  if (completos.length >= 3) {
    const picos = completos.map((f) => f.indexOf(Math.max(...f)));
    const veces = MESES.map((_, i) => picos.filter((x) => x === i).length);
    const mayor = Math.max(...veces);
    const parte = mayor / completos.length;
    salida.push({ nombre: "Repetición del mes más alto", valor: `${mayor} de ${plural(completos.length, "año", "años")}`, mide: "Años completos en que el mismo mes fue el más alto. Por azar, un mes lo sería en 1 de cada 12.", lectura: mayor === 1 ? "El máximo cae en un mes distinto cada año." : `${mayuscula(MESES[veces.indexOf(mayor)])} concentra los máximos. ${parte >= 0.5 ? "La época del máximo es estable." : "La época del máximo cambia de un año a otro."}` });
  }
  return salida;
}

export function deAtipicos(m: Mineria, c: Contexto): Indicador[] {
  const l = m.masLejano;
  if (!l) return [];
  const parte = m.totalAtipicos / m.dias;
  return [
    { nombre: "z modificado más alto", valor: decimales(l.z, 1), mide: `Distancia a la mediana en unidades de dispersión. El umbral es 3,5. Corresponde al ${fechaTexto(l.fecha)}${enEstacion(m, l.estacionId, c)}: ${numero(l.valor)} ${c.unidad}.`, lectura: l.z >= Z_ATIPICO ? `Supera ${numero(l.z / Z_ATIPICO)} veces el umbral.` : "No llega al umbral: ni el registro más alejado es atípico." },
    { nombre: "Mediana y MAD", valor: `${numero(l.mediana)} y ${numero(l.mad)} ${c.unidad}`, mide: "Nivel central de la serie y separación habitual de los registros frente a él.", lectura: `Lo habitual va de ${numero(Math.max(0, l.mediana - 1.4826 * l.mad))} a ${numero(l.mediana + 1.4826 * l.mad)} ${c.unidad}.` },
    { nombre: "Frecuencia de atípicos", valor: `${decimales(parte * 100, 1)} %`, mide: "Registros sobre el umbral entre todos los registros. En una distribución normal sería cercana a 0,05 %.", lectura: parte > 0.005 ? "Es mucho mayor: hay más valores extremos que en una distribución normal." : "Es del orden esperado: los extremos son excepcionales." },
  ];
}

export function deMaximos(m: Mineria, { unidad }: Contexto): Indicador[] {
  const r = m.retorno;
  if (!r) return m.atipicos[0] ? [{ nombre: "Máximo diario x₍₁₎", valor: `${numero(m.atipicos[0].valor)} ${unidad}`, mide: "Mayor lluvia registrada en un día.", lectura: m.conjunto ? "El periodo de retorno se calcula al elegir una sola estación con diez años completos o más." : "El periodo de retorno requiere diez años completos o más." }] : [];
  return [
    { nombre: "Media de los máximos anuales", valor: `${numero(r.media)} ${unidad}`, mide: `Promedio del día más lluvioso de cada año, en ${r.anios} años completos. Desviación estándar: ${numero(r.desviacion)} ${unidad}.`, lectura: `En un año normal, el día más lluvioso está cerca de ${numero(r.media)} ${unidad}.` },
    { nombre: "Periodo de retorno del máximo (T)", valor: `${numero(Math.round(r.periodo))} años`, mide: `Tiempo medio entre lluvias diarias iguales o mayores que ${numero(r.maximo)} ${unidad}.`, lectura: `Cada año hay una probabilidad de ${decimales(100 / r.periodo, 1)} % de igualarla o superarla.${r.periodo > 2 * r.anios ? " Supera el doble de la serie: es una extrapolación." : ""}` },
    { nombre: "Lluvia de diseño a 10 y 25 años", valor: `${numero(r.diez)} y ${numero(r.veinticinco)} ${unidad}`, mide: "Lluvia diaria que se iguala o supera, en promedio, una vez cada 10 y cada 25 años.", lectura: "Tienen una probabilidad anual de 10 % y 4 %." },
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
      { nombre: "Varianza explicada", valor: porcentaje(explicada), mide: "Parte de las diferencias entre estaciones que recogen los tres grupos, de 0 a 100 %.", lectura: explicada >= 0.8 ? "Los grupos están bien separados." : "Los grupos se superponen en parte: los límites entre niveles son aproximados." },
    );
  }
  return salida;
}

export function deAsociaciones(as: Asociacion[], diaria: boolean, nombre: (codigo: string) => string): Indicador[] {
  const a = as[0];
  return [
    { nombre: "Rho de Spearman (ρ) más alto", valor: conSigno(a.rho), mide: `Relación entre los puestos de los dos parámetros, de −1 (opuestos) a +1 (iguales). Corresponde a ${nombre(a.parametro)}.`, lectura: `Relación ${a.rho > 0 ? "directa" : "inversa"} ${fuerza(a.rho)}: comparten el ${porcentaje(a.rho ** 2)} de la variación de los puestos.` },
    ...(diaria ? [{ nombre: "Datos independientes (n*)", valor: numero(a.efectivos), mide: `Datos a los que equivalen los ${a.n.toLocaleString("es-CO")} pares medidos, después de descontar que un día se parece al anterior y que las estaciones cercanas varían juntas.`, lectura: a.efectivos < a.n * 0.5 ? "La muestra real informa menos de lo que indica su tamaño." : "La muestra conserva casi toda su información." }] : []),
    significancia(a.p, "los dos parámetros no estuvieran relacionados"),
    { nombre: "Asociaciones significativas", valor: `${as.filter((x) => x.clara).length} de ${as.length}`, mide: "Parámetros con ρ de 0,20 o más, en cualquier sentido, y valor p menor de 0,05 después de la corrección de Bonferroni.", lectura: "Solo estas se interpretan." },
  ];
}

export function deEnso(e: EfectoEnso): Indicador[] {
  const critico = e.fases.length === 3 ? 5.99 : 3.84;
  const [nino, nina] = [e.fases.find((f) => f.fase === "nino")!, e.fases.find((f) => f.fase === "nina")!];
  return [
    { nombre: "Contraste El Niño − La Niña", valor: `${signo(nino.cambio - nina.cambio, numero(Math.round(Math.abs(nino.cambio - nina.cambio) * 100)))} puntos`, mide: "Diferencia entre las anomalías medias de las dos fases, en puntos porcentuales.", lectura: `El valor es ${nino.cambio > nina.cambio ? "mayor" : "menor"} en El Niño que en La Niña.` },
    ...(e.prueba
      ? [
          { nombre: "H de Kruskal-Wallis", valor: decimales(e.prueba.valor, 1), mide: `Separación entre las fases. El valor crítico es ${decimales(critico)}.`, lectura: e.prueba.valor > critico ? "Lo supera: las fases son distintas." : "No lo supera: las fases no se distinguen." },
          significancia(e.prueba.p, "las fases no influyeran"),
        ]
      : []),
    { nombre: "Rho con el ONI (ρ)", valor: conSigno(e.rho), mide: "Relación entre la intensidad del fenómeno y la anomalía de cada mes, de −1 a +1.", lectura: `Relación ${e.rho > 0 ? "directa" : "inversa"} ${fuerza(e.rho)}.` },
  ];
}

