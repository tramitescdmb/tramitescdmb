/** `tarea` es el tipo de análisis; `formulas` va en LaTeX y corresponde a lo que calcula red-monitoreo-estadistica.ts. */
export type Tecnica = { tarea: string; algoritmo: string; formulas: string[]; donde: string };

const formula = String.raw;

export const TECNICAS = {
  mannKendall: {
    tarea: "Análisis de tendencia",
    algoritmo: "Prueba de Mann-Kendall y pendiente de Sen",
    formulas: [
      formula`S = \sum_{i<j} \operatorname{sgn}(x_j - x_i)`,
      formula`Z = \frac{S - \operatorname{sgn}(S)}{\sqrt{\operatorname{Var}(S)}}`,
      formula`b = \operatorname{mediana}\left(\frac{x_j - x_i}{t_j - t_i}\right)`,
    ],
    donde: "x: valor de cada año; t: año; b: cambio por año. Hay tendencia si |Z| es 1,96 o más.",
  },
  kruskalWallis: {
    tarea: "Análisis de estacionalidad",
    algoritmo: "Perfil mensual y prueba de Kruskal-Wallis",
    formulas: [formula`H = \frac{1}{c}\left(\frac{12}{N(N+1)} \sum_{m=1}^{12} \frac{R_m^2}{n_m} - 3(N+1)\right)`],
    donde: "R: suma de rangos del mes m; n: años con dato de ese mes; N: total de datos; c: corrección por valores repetidos. El valor p sale de la distribución ji cuadrado con 11 grados de libertad.",
  },
  friedman: {
    tarea: "Análisis de ciclos",
    algoritmo: "Perfil semanal y prueba de Friedman",
    formulas: [formula`Q = \frac{1}{c}\left(\frac{12}{n\,k(k+1)} \sum_{d=1}^{k} R_d^2 - 3n(k+1)\right)`],
    donde: "R: suma de rangos del día d; n: semanas completas; k = 7 días; c: corrección por valores repetidos. El valor p sale de la distribución ji cuadrado con 6 grados de libertad.",
  },
  mannWhitney: {
    tarea: "Comparación de grupos",
    algoritmo: "Prueba U de Mann-Whitney",
    formulas: [formula`U = R_1 - \frac{n_1(n_1+1)}{2}`, formula`z = \frac{\left|U - \frac{n_1 n_2}{2}\right| - 0{,}5}{\sigma_U}`],
    donde: "R₁: suma de rangos de los días con lluvia; n₁ y n₂: días con lluvia y sin lluvia; σ: desviación estándar de U, corregida por valores repetidos.",
  },
  rachas: {
    tarea: "Detección de eventos",
    algoritmo: "Conteo por umbral y búsqueda secuencial de la racha más larga",
    formulas: [formula`E = \sum_{d=1}^{n} \mathbf{1}(C_d > L)`, formula`r_d = \begin{cases} r_{d-1} + 1 & \text{si } C_d > L \\ 0 & \text{en otro caso} \end{cases}`],
    donde: "C: promedio de 24 horas del día d o, en los gases, su máximo de 1 u 8 horas; L: límite de la norma; E: días sobre el límite; r: días seguidos sobre el límite. La racha más larga es el mayor valor de r.",
  },
  indiceAire: {
    tarea: "Clasificación",
    algoritmo: "Interpolación lineal por tramos y clasificación por umbrales",
    formulas: [formula`ICA_{aire} = \frac{I_{alto} - I_{bajo}}{C_{alto} - C_{bajo}}\,(C - C_{bajo}) + I_{bajo}`],
    donde: "C: concentración en el tiempo de exposición de la norma; C bajo y C alto: límites del tramo de concentración; I bajo e I alto: límites del índice para ese tramo.",
  },
  anomalia: {
    tarea: "Detección de desviaciones",
    algoritmo: "Anomalía porcentual frente al promedio histórico mensual",
    formulas: [formula`A = \frac{x - \bar{x}_m}{\bar{x}_m} \times 100`],
    donde: "x: valor del mes; x̄: promedio del mismo mes en los años anteriores.",
  },
  razon: {
    tarea: "Análisis de relación",
    algoritmo: "Razón de sumas (PM2.5 / PM10)",
    formulas: [formula`P = \frac{\sum_{d=1}^{n} PM_{2.5,d}}{\sum_{d=1}^{n} PM_{10,d}} \times 100`],
    donde: "d: cada día del año con las dos mediciones y PM2.5 no mayor que PM10; n: número de días.",
  },
  categoriasAgua: {
    tarea: "Clasificación",
    algoritmo: "ICA7 del IDEAM: suma ponderada de siete subíndices y clasificación por umbrales",
    formulas: [
      formula`ICA7 = \sum_{i=1}^{7} w_i\,I_i`,
      formula`K = \begin{cases} \text{Muy mala} & ICA7 \le 0{,}25 \\ \text{Mala} & 0{,}26 \le ICA7 \le 0{,}50 \\ \text{Regular} & 0{,}51 \le ICA7 \le 0{,}70 \\ \text{Aceptable} & 0{,}71 \le ICA7 \le 0{,}90 \\ \text{Buena} & ICA7 \ge 0{,}91 \end{cases}`,
    ],
    donde:
      "I: subíndice de cada variable, de 0 a 1; w: su peso, 0,16 para el oxígeno disuelto y 0,14 para sólidos suspendidos, DQO, conductividad, relación nitrógeno/fósforo total, pH y coliformes fecales; K: categoría asignada.",
  },
  maximos: {
    tarea: "Detección de eventos",
    algoritmo: "Ordenamiento descendente",
    formulas: [formula`x_{(1)} \ge x_{(2)} \ge \dots \ge x_{(8)}`],
    donde: "x: precipitación de cada día. Se muestran los ocho valores mayores.",
  },
  puntajeZ: {
    tarea: "Detección de valores atípicos",
    algoritmo: "Puntaje z modificado (mediana y desviación absoluta mediana)",
    formulas: [formula`z_i = \frac{0{,}6745\,|x_i - \tilde{x}|}{MAD}`, formula`MAD = \operatorname{mediana}(|x_i - \tilde{x}|)`],
    donde: "x: cada registro; x̃: mediana del periodo; MAD: desviación absoluta mediana.",
  },
  kMedias: {
    tarea: "Agrupamiento",
    algoritmo: "K-medias en una dimensión (k = 3)",
    formulas: [formula`\min_{G_1, G_2, G_3} \sum_{j=1}^{3} \sum_{x \in G_j} (x - \mu_j)^2`],
    donde: "x: valor de cada estación; G: grupo; μ: promedio del grupo.",
  },
} satisfies Record<string, Tecnica>;
