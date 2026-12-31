/** `latex` corresponde a lo que calcula red-monitoreo-estadistica.ts; `explica` dice qué estima la fórmula y cuál es su valor crítico. */
export type FormulaExplicada = { latex: string; explica: string };
/** `tarea` es el tipo de análisis; `donde`, el significado de cada símbolo. */
export type Tecnica = { tarea: string; algoritmo: string; formulas: FormulaExplicada[]; donde: string };

const formula = String.raw;

const PENDIENTE_SEN = "Mediana de las pendientes entre todos los pares de años. Es un estimador robusto frente a años extremos.";
const Z_TENDENCIA = "S normalizado por su desviación estándar, con corrección de continuidad. La tendencia es significativa con |Z| ≥ 1,96 (95 % de confianza).";

export const TECNICAS = {
  mannKendall: {
    tarea: "Análisis de tendencia",
    algoritmo: "Prueba de Mann-Kendall y pendiente de Sen",
    formulas: [
      {
        latex: formula`S = \sum_{i<j} \operatorname{sgn}(x_j - x_i)`,
        explica: "Suma de los signos de las diferencias entre cada año y los posteriores. S > 0 corresponde a predominio de aumentos; S < 0, de disminuciones.",
      },
      { latex: formula`Z = \frac{S - \operatorname{sgn}(S)}{\sqrt{\operatorname{Var}(S)}}`, explica: Z_TENDENCIA },
      { latex: formula`b = \operatorname{mediana}\left(\frac{x_j - x_i}{t_j - t_i}\right)`, explica: PENDIENTE_SEN },
    ],
    donde: "x: valor de cada año; t: año; i y j: dos años, el segundo posterior al primero; sgn: signo de la diferencia (1, 0 o −1); Var: varianza; b: cambio por año.",
  },
  kendallRegional: {
    tarea: "Análisis de tendencia",
    algoritmo: "Prueba regional de Kendall y pendiente de Sen",
    formulas: [
      {
        latex: formula`S = \sum_{e=1}^{m} \sum_{i<j} \operatorname{sgn}(x_{e,j} - x_{e,i})`,
        explica: "Suma de los estadísticos S de cada estación, calculados solo con sus propios años. El ingreso o retiro de estaciones no se confunde con un cambio de nivel.",
      },
      {
        latex: formula`\operatorname{Var}(S) = \sum_{e} \operatorname{Var}(S_e) + 2\sum_{e<f} \operatorname{Cov}(S_e, S_f)`,
        explica: "Varianza de S bajo la hipótesis nula. La covarianza corrige la correlación espacial entre estaciones próximas, que de otro modo sobreestima la significancia.",
      },
      { latex: formula`Z = \frac{S - \operatorname{sgn}(S)}{\sqrt{\operatorname{Var}(S)}}`, explica: Z_TENDENCIA },
      { latex: formula`b = \operatorname{mediana}\left(\frac{x_{e,j} - x_{e,i}}{t_j - t_i}\right)`, explica: `${PENDIENTE_SEN} Reúne los pares de todas las estaciones.` },
    ],
    donde: "x: valor anual de la estación e; m: número de estaciones; t: año; i y j: dos años, el segundo posterior al primero; sgn: signo de la diferencia; Cov: covarianza entre dos estaciones; b: cambio por año.",
  },
  kruskalWallis: {
    tarea: "Análisis de estacionalidad",
    algoritmo: "Perfil mensual y prueba de Kruskal-Wallis",
    formulas: [
      {
        latex: formula`H = \frac{1}{c}\left(\frac{12}{N(N+1)} \sum_{m=1}^{12} \frac{R_m^2}{n_m} - 3(N+1)\right)`,
        explica: "Contraste no paramétrico sobre los rangos de los valores mensuales. H aumenta cuando los rangos medios difieren entre meses. La estacionalidad es significativa con H > 19,68 (ji cuadrado, 11 grados de libertad, p < 0,05).",
      },
    ],
    donde: "R: suma de los rangos del mes m; n: años con dato de ese mes; N: total de datos mensuales; c: corrección por valores repetidos. El valor p procede de la distribución ji cuadrado con 11 grados de libertad.",
  },
  friedman: {
    tarea: "Análisis de ciclos",
    algoritmo: "Perfil semanal y prueba de Friedman",
    formulas: [
      {
        latex: formula`Q = \frac{1}{c}\left(\frac{12}{n\,k(k+1)} \sum_{d=1}^{k} R_d^2 - 3n(k+1)\right)`,
        explica: "Contraste no paramétrico de bloques: los siete días se ordenan dentro de cada semana, lo que elimina el efecto de la temporada. El ciclo semanal es significativo con Q > 12,59 (ji cuadrado, 6 grados de libertad, p < 0,05).",
      },
    ],
    donde: "R: suma de los rangos del día d; n: semanas completas; k = 7 días; c: corrección por valores repetidos. El valor p procede de la distribución ji cuadrado con 6 grados de libertad.",
  },
  mannWhitney: {
    tarea: "Comparación de grupos",
    algoritmo: "Prueba U de Mann-Whitney",
    formulas: [
      {
        latex: formula`U = R_1 - \frac{n_1(n_1+1)}{2}`,
        explica: "Número de pares en que la concentración del día con lluvia supera la del día sin lluvia. Bajo la hipótesis nula, U es la mitad de los n₁n₂ pares.",
      },
      {
        latex: formula`z = \frac{\left|U - \frac{n_1 n_2}{2}\right| - 0{,}5}{\sigma_U}`,
        explica: "Distancia estandarizada entre U y su valor esperado, con corrección de continuidad. Los grupos difieren con z ≥ 1,96 (95 % de confianza).",
      },
      {
        latex: formula`z_c = z\sqrt{\frac{1 - r_C\,r_L}{1 + r_C\,r_L}}`,
        explica: "Los días seguidos son similares entre sí; por esta razón, aportan menos información que días independientes. z se reduce según la similitud de cada día con el anterior, y z_c es el que se compara con 1,96.",
      },
    ],
    donde: "r_C y r_L: correlación de un día con el siguiente en la concentración (sin el promedio de su grupo) y en la presencia de lluvia; R₁: suma de los rangos de los días con lluvia; n₁ y n₂: días con lluvia y sin lluvia; σ: desviación estándar de U, corregida por valores repetidos.",
  },
  rachas: {
    tarea: "Detección de eventos",
    algoritmo: "Conteo por umbral y búsqueda secuencial de la racha más larga",
    formulas: [
      { latex: formula`E = \sum_{d=1}^{n} \mathbf{1}(C_d > L)`, explica: "Número de días con concentración mayor que el nivel máximo permisible. Un valor igual al límite no es excedencia." },
      {
        latex: formula`r_d = \begin{cases} r_{d-1} + 1 & \text{si } C_d > L \\ 0 & \text{en otro caso} \end{cases}`,
        explica: "Días consecutivos en excedencia. Un día que cumple o sin dato válido interrumpe la racha; se reporta la de mayor longitud.",
      },
    ],
    donde: "C: promedio de 24 horas del día d o, en los gases, su máximo de 1 u 8 horas; L: límite de la norma; n: días medidos; E: días sobre el límite; r: días seguidos sobre el límite.",
  },
  indiceAire: {
    tarea: "Clasificación",
    algoritmo: "ICA del aire: interpolación lineal por tramos y clasificación por umbrales",
    formulas: [
      {
        latex: formula`ICA_{aire} = \frac{I_{alto} - I_{bajo}}{C_{alto} - C_{bajo}}\,(C - C_{bajo}) + I_{bajo}`,
        explica: "Interpolación lineal de la concentración entre los puntos de corte de la Resolución 2254 de 2017, en escala de 0 a 500. La categoría corresponde al intervalo del índice.",
      },
    ],
    donde: "C: concentración en el tiempo de exposición de la norma; C bajo y C alto: límites del tramo de concentración; I bajo e I alto: límites del índice para ese tramo.",
  },
  anomalia: {
    tarea: "Detección de desviaciones",
    algoritmo: "Anomalía porcentual frente al promedio del mismo mes en los años anteriores",
    formulas: [
      {
        latex: formula`A = \frac{x - \bar{x}_m}{\bar{x}_m} \times 100`,
        explica: "Diferencia entre el valor del mes y el promedio de los años anteriores, como porcentaje de este. Descuenta la estacionalidad.",
      },
    ],
    donde: "A: anomalía; x: valor del mes; x̄: promedio del mismo mes en los años anteriores.",
  },
  razon: {
    tarea: "Análisis de relación",
    algoritmo: "Razón de sumas (PM2.5 / PM10)",
    formulas: [
      {
        latex: formula`P = \frac{\sum_{d=1}^{n} PM_{2.5,d}}{\sum_{d=1}^{n} PM_{10,d}} \times 100`,
        explica: "Fracción másica fina del PM10. La razón de sumas pondera cada día por su concentración y evita el sesgo de los días con PM10 muy bajo.",
      },
    ],
    donde: "d: cada día del año con las dos mediciones y PM2.5 no mayor que PM10; n: número de días.",
  },
  categoriasAgua: {
    tarea: "Clasificación",
    algoritmo: "ICA7 del IDEAM: suma ponderada de siete subíndices y clasificación por umbrales",
    formulas: [
      {
        latex: formula`ICA7 = \sum_{i=1}^{7} w_i\,I_i`,
        explica: "Suma ponderada de los subíndices de calidad de siete variables, cada uno entre 0 (desfavorable) y 1 (favorable). Los pesos suman 1.",
      },
      {
        latex: formula`K = \begin{cases} \text{Muy mala} & ICA7 \le 0{,}25 \\ \text{Mala} & 0{,}26 \le ICA7 \le 0{,}50 \\ \text{Regular} & 0{,}51 \le ICA7 \le 0{,}70 \\ \text{Aceptable} & 0{,}71 \le ICA7 \le 0{,}90 \\ \text{Buena} & ICA7 \ge 0{,}91 \end{cases}`,
        explica: "Clasificación por intervalos del IDEAM, con el índice redondeado a dos decimales.",
      },
    ],
    donde:
      "I: subíndice de cada variable, de 0 a 1; w: su peso, 0,16 para el oxígeno disuelto y 0,14 para sólidos suspendidos, DQO, conductividad, relación nitrógeno/fósforo total, pH y coliformes fecales; K: categoría asignada.",
  },
  escalaColor: {
    tarea: "Análisis visual de la serie",
    algoritmo: "Promedio mensual en mapa de calor (escala de color lineal)",
    formulas: [
      {
        latex: formula`t = \frac{x - x_{min}}{x_{max} - x_{min}}`,
        explica: "Normalización lineal entre el mínimo (color claro) y el máximo (color oscuro) de la tabla. La escala es relativa a la serie y no indica cumplimiento de la norma.",
      },
    ],
    donde: "x: valor del mes; x mín y x máx: valores más bajo y más alto de la tabla; t: intensidad del color.",
  },
  maximos: {
    tarea: "Detección de eventos",
    algoritmo: "Ordenamiento de mayor a menor",
    formulas: [
      {
        latex: formula`x_{(1)} \ge x_{(2)} \ge \dots \ge x_{(8)}`,
        explica: "Estadísticos de orden de la precipitación diaria: x₍₁₎ es el máximo. Se listan los ocho primeros.",
      },
    ],
    donde: "x: precipitación de cada día.",
  },
  puntajeZ: {
    tarea: "Detección de valores atípicos",
    algoritmo: "Puntaje z modificado (mediana y desviación absoluta mediana)",
    formulas: [
      {
        latex: formula`MAD = \operatorname{mediana}(|x_i - \tilde{x}|)`,
        explica: "Estimador robusto de dispersión. No lo alteran los valores extremos que se busca detectar, a diferencia de la desviación estándar.",
      },
      {
        latex: formula`z_i = \frac{0{,}6745\,|x_i - \tilde{x}|}{MAD}`,
        explica: "Distancia a la mediana en unidades de MAD. El factor 0,6745 la hace equivalente a la desviación estándar en una distribución normal. Umbral de atípico: z ≥ 3,5 (Iglewicz y Hoaglin, 1993).",
      },
    ],
    donde: "x: cada registro o, en las concentraciones, su logaritmo, porque los valores altos son más frecuentes que en una distribución simétrica; en el aire cada registro se compara con los de su mismo mes calendario; x̃: mediana del periodo; MAD: desviación absoluta mediana.",
  },
  kMedias: {
    tarea: "Agrupamiento",
    algoritmo: "K-medias en una dimensión (k = 3)",
    formulas: [
      {
        latex: formula`\min_{G_1, G_2, G_3} \sum_{j=1}^{3} \sum_{x \in G_j} (x - \mu_j)^2`,
        explica: "Partición de las estaciones en tres grupos con mínima suma de cuadrados dentro de los grupos.",
      },
    ],
    donde: "x: valor de cada estación; G: grupo; μ: promedio del grupo.",
  },
  gumbel: {
    tarea: "Análisis de extremos",
    algoritmo: "Distribución de Gumbel de los máximos anuales",
    formulas: [
      {
        latex: formula`F(x) = e^{-e^{-(x-u)/\alpha}}`,
        explica: "Probabilidad de no excedencia del máximo anual de lluvia diaria. Es la distribución de valores extremos tipo I, de uso general en hidrología.",
      },
      {
        latex: formula`\alpha = \frac{\sqrt{6}}{\pi}\,s \qquad u = \bar{x} - 0{,}5772\,\alpha`,
        explica: "Parámetros de escala y localización estimados por el método de los momentos con los máximos anuales de la estación.",
      },
      {
        latex: formula`T = \frac{1}{1 - F(x)}`,
        explica: "Periodo de retorno: inverso de la probabilidad anual de excedencia. T = 25 años equivale a 4 % en cada año.",
      },
    ],
    donde: "x: lluvia máxima diaria de un año; x̄ y s: promedio y desviación estándar de los máximos anuales; u: moda; α: escala; T: periodo de retorno, en años.",
  },
  spearman: {
    tarea: "Análisis de asociación",
    algoritmo: "Correlación de Spearman con corrección de Bonferroni",
    formulas: [
      {
        latex: formula`\rho = \frac{\sum_i (R_i - \bar{R})(Q_i - \bar{Q})}{\sqrt{\sum_i (R_i - \bar{R})^2 \sum_i (Q_i - \bar{Q})^2}}`,
        explica: "Correlación de Pearson aplicada a los rangos. Mide asociación monótona, lineal o no, entre −1 y +1, y es robusta frente a valores extremos.",
      },
      {
        latex: formula`n^* = n\,\frac{1 - r_1 r_2}{1 + r_1 r_2}`,
        explica: "Tamaño efectivo de la muestra, corregido por la autocorrelación de primer orden de las dos series diarias.",
      },
      {
        latex: formula`p = k\,P\left(|Z| \ge |\operatorname{artanh}\rho|\,\sqrt{\tfrac{n^* - 3}{1{,}06}}\right)`,
        explica: "Valor p con la transformación de Fisher y la varianza de Fieller para rangos, multiplicado por el número de contrastes (Bonferroni).",
      },
    ],
    donde: "R y Q: rangos de los dos parámetros; n: pares de datos; r₁ y r₂: correlación de cada serie con su día anterior; n*: datos independientes equivalentes; k: parámetros comparados.",
  },
  enso: {
    tarea: "Comparación de grupos",
    algoritmo: "Anomalías por fase del ONI y prueba de Kruskal-Wallis",
    formulas: [
      {
        latex: formula`a = \frac{x - \bar{x}_m}{\bar{x}_m}`,
        explica: "Anomalía relativa de cada mes frente al promedio del mismo mes del año. Descuenta la estacionalidad.",
      },
      {
        latex: formula`H = \frac{1}{c}\left(\frac{12}{N(N+1)} \sum_{f} \frac{R_f^2}{n_f} - 3(N+1)\right)`,
        explica: "Contraste no paramétrico sobre los rangos de los episodios. Los meses seguidos de una misma fase se parecen entre sí, por lo que cada episodio aporta un solo valor: el promedio de sus anomalías. Requiere cuatro episodios de El Niño y cuatro de La Niña.",
      },
    ],
    donde: "x: valor del mes; x̄: promedio de ese mes del año; f: fase (El Niño o La Niña); R: suma de rangos; n: episodios de la fase; N: total de episodios; c: corrección por valores repetidos.",
  },
  aportesIca7: {
    tarea: "Descomposición de un índice",
    algoritmo: "Pérdida ponderada por variable del ICA7",
    formulas: [
      {
        latex: formula`1 - ICA7 = \sum_{i=1}^{7} w_i\,(1 - I_i)`,
        explica: "Descomposición aditiva de la distancia entre el índice y su valor óptimo, según el peso y el subíndice de cada variable.",
      },
    ],
    donde: "I: subíndice medio de la variable, de 0 a 1; w: su peso, 0,16 para el oxígeno disuelto y 0,14 para las demás.",
  },
} satisfies Record<string, Tecnica>;
