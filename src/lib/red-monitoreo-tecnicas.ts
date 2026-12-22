/** `latex` corresponde a lo que calcula red-monitoreo-estadistica.ts; `explica` dice qué hace la fórmula y cómo se lee su resultado. */
export type FormulaExplicada = { latex: string; explica: string };
/** `tarea` es el tipo de análisis; `donde`, el significado de cada símbolo. */
export type Tecnica = { tarea: string; algoritmo: string; formulas: FormulaExplicada[]; donde: string };

const formula = String.raw;

const PENDIENTE_SEN = "Calcula el cambio por año entre cada par de años y toma el valor central. Al usar la mediana, un año muy alto o muy bajo no altera el resultado.";
const Z_TENDENCIA = "Divide S entre su desviación estándar, para saber si es más grande de lo que se espera por azar. Con |Z| de 1,96 o más hay tendencia, con 95 % de confianza.";

export const TECNICAS = {
  mannKendall: {
    tarea: "Análisis de tendencia",
    algoritmo: "Prueba de Mann-Kendall y pendiente de Sen",
    formulas: [
      {
        latex: formula`S = \sum_{i<j} \operatorname{sgn}(x_j - x_i)`,
        explica: "Compara cada año con todos los posteriores: suma 1 si el valor subió, resta 1 si bajó y no suma si es igual. S positivo indica que predominan los aumentos; S negativo, las disminuciones.",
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
        explica: "Compara los años de cada estación solo con los de la misma estación: suma 1 si el valor subió y resta 1 si bajó. Después suma todas las estaciones. Así, una estación nueva o retirada no se confunde con un cambio de nivel.",
      },
      {
        latex: formula`\operatorname{Var}(S) = \sum_{e} \operatorname{Var}(S_e) + 2\sum_{e<f} \operatorname{Cov}(S_e, S_f)`,
        explica: "Mide cuánto puede variar S por azar. La covarianza tiene en cuenta que las estaciones cercanas suben y bajan juntas, y evita contar la misma evidencia varias veces.",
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
        explica: "Ordena todos los datos mensuales de menor a mayor y les asigna su puesto. Si los meses fueran iguales, cada uno sumaría puestos parecidos y H sería cercano a 0. H crece cuando unos meses reúnen los puestos altos y otros los bajos. Con 12 meses, hay temporada definida si H supera 19,68 (p < 0,05).",
      },
    ],
    donde: "R: suma de los puestos del mes m; n: años con dato de ese mes; N: total de datos mensuales; c: corrección por valores repetidos. El valor p sale de la distribución ji cuadrado con 11 grados de libertad.",
  },
  friedman: {
    tarea: "Análisis de ciclos",
    algoritmo: "Perfil semanal y prueba de Friedman",
    formulas: [
      {
        latex: formula`Q = \frac{1}{c}\left(\frac{12}{n\,k(k+1)} \sum_{d=1}^{k} R_d^2 - 3n(k+1)\right)`,
        explica: "Dentro de cada semana ordena los siete días del valor más bajo (1) al más alto (7) y suma los puestos de cada día. Como compara días de la misma semana, no lo afectan las temporadas. Si un día queda casi siempre arriba o abajo, Q crece. Hay ciclo semanal si Q supera 12,59 (p < 0,05).",
      },
    ],
    donde: "R: suma de los puestos del día d; n: semanas completas; k = 7 días; c: corrección por valores repetidos. El valor p sale de la distribución ji cuadrado con 6 grados de libertad.",
  },
  mannWhitney: {
    tarea: "Comparación de grupos",
    algoritmo: "Prueba U de Mann-Whitney",
    formulas: [
      {
        latex: formula`U = R_1 - \frac{n_1(n_1+1)}{2}`,
        explica: "Cuenta las veces en que un día con lluvia tuvo una concentración mayor que un día sin lluvia, al comparar todos los pares posibles. Si la lluvia no influyera, U sería la mitad de los pares.",
      },
      {
        latex: formula`z = \frac{\left|U - \frac{n_1 n_2}{2}\right| - 0{,}5}{\sigma_U}`,
        explica: "Mide qué tan lejos está U de esa mitad, en desviaciones estándar. Con z de 1,96 o más, los dos grupos son distintos con 95 % de confianza.",
      },
    ],
    donde: "R₁: suma de los puestos de los días con lluvia; n₁ y n₂: días con lluvia y sin lluvia; σ: desviación estándar de U, corregida por valores repetidos.",
  },
  rachas: {
    tarea: "Detección de eventos",
    algoritmo: "Conteo por umbral y búsqueda secuencial de la racha más larga",
    formulas: [
      { latex: formula`E = \sum_{d=1}^{n} \mathbf{1}(C_d > L)`, explica: "Recorre los días medidos y suma 1 cada vez que la concentración supera el límite. Un valor igual al límite no se cuenta." },
      {
        latex: formula`r_d = \begin{cases} r_{d-1} + 1 & \text{si } C_d > L \\ 0 & \text{en otro caso} \end{cases}`,
        explica: "Cuenta los días seguidos sobre el límite. El contador vuelve a 0 cuando un día cumple o no tiene dato. La racha más larga es el mayor valor que alcanza.",
      },
    ],
    donde: "C: promedio de 24 horas del día d o, en los gases, su máximo de 1 u 8 horas; L: límite de la norma; n: días medidos; E: días sobre el límite; r: días seguidos sobre el límite.",
  },
  indiceAire: {
    tarea: "Clasificación",
    algoritmo: "Interpolación lineal por tramos y clasificación por umbrales",
    formulas: [
      {
        latex: formula`ICA_{aire} = \frac{I_{alto} - I_{bajo}}{C_{alto} - C_{bajo}}\,(C - C_{bajo}) + I_{bajo}`,
        explica: "Convierte la concentración en un índice de 0 a 500. Busca el tramo de la norma donde cae la concentración, mide qué parte del tramo ha recorrido y la traslada a la escala del índice. La categoría es la del tramo.",
      },
    ],
    donde: "C: concentración en el tiempo de exposición de la norma; C bajo y C alto: límites del tramo de concentración; I bajo e I alto: límites del índice para ese tramo.",
  },
  anomalia: {
    tarea: "Detección de desviaciones",
    algoritmo: "Anomalía porcentual frente al promedio histórico mensual",
    formulas: [
      {
        latex: formula`A = \frac{x - \bar{x}_m}{\bar{x}_m} \times 100`,
        explica: "Resta al valor del mes su promedio histórico y expresa la diferencia como porcentaje de ese promedio. Un valor de 0 % es un mes normal para la época; +20 %, un mes 20 % más alto; −20 %, uno 20 % más bajo.",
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
        explica: "El PM10 incluye al PM2.5. La división indica qué parte del material particulado es fina: con 40 %, de cada 10 µg de PM10, 4 son de PM2.5. Sumar antes de dividir evita que los días de concentración muy baja pesen de más.",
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
        explica: "Cada variable se convierte en un subíndice de 0 (condición más desfavorable) a 1 (más favorable). Se multiplica por su peso y se suman las siete partes. Los pesos suman 1, por lo que el índice también va de 0 a 1.",
      },
      {
        latex: formula`K = \begin{cases} \text{Muy mala} & ICA7 \le 0{,}25 \\ \text{Mala} & 0{,}26 \le ICA7 \le 0{,}50 \\ \text{Regular} & 0{,}51 \le ICA7 \le 0{,}70 \\ \text{Aceptable} & 0{,}71 \le ICA7 \le 0{,}90 \\ \text{Buena} & ICA7 \ge 0{,}91 \end{cases}`,
        explica: "Asigna la categoría según el rango en que cae el índice, redondeado a dos decimales.",
      },
    ],
    donde:
      "I: subíndice de cada variable, de 0 a 1; w: su peso, 0,16 para el oxígeno disuelto y 0,14 para sólidos suspendidos, DQO, conductividad, relación nitrógeno/fósforo total, pH y coliformes fecales; K: categoría asignada.",
  },
  escalaColor: {
    tarea: "Análisis visual de la serie",
    algoritmo: "Promedio mensual y escala de color lineal",
    formulas: [
      {
        latex: formula`t = \frac{x - x_{min}}{x_{max} - x_{min}}`,
        explica: "Ubica cada mes entre el valor más bajo de la tabla (0, color claro) y el más alto (1, color oscuro). El color solo compara los meses de esta tabla y no indica cumplimiento de una norma.",
      },
    ],
    donde: "x: valor del mes; x mín y x máx: valores más bajo y más alto de la tabla; t: intensidad del color.",
  },
  maximos: {
    tarea: "Detección de eventos",
    algoritmo: "Ordenamiento descendente",
    formulas: [
      {
        latex: formula`x_{(1)} \ge x_{(2)} \ge \dots \ge x_{(8)}`,
        explica: "Ordena los días de mayor a menor lluvia y toma los ocho primeros. El subíndice entre paréntesis es el puesto: x₍₁₎ es el día más lluvioso.",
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
        explica: "Mide la separación habitual entre los registros y su valor central. Usa medianas porque el promedio y la desviación estándar se alteran con los mismos valores extremos que se buscan.",
      },
      {
        latex: formula`z_i = \frac{0{,}6745\,|x_i - \tilde{x}|}{MAD}`,
        explica: "Indica cuántas veces esa separación habitual se aleja cada registro. El factor 0,6745 hace que z sea comparable con la desviación estándar. Con z de 3,5 o más, el registro se marca como atípico.",
      },
    ],
    donde: "x: cada registro; x̃: mediana del periodo; MAD: desviación absoluta mediana.",
  },
  kMedias: {
    tarea: "Agrupamiento",
    algoritmo: "K-medias en una dimensión (k = 3)",
    formulas: [
      {
        latex: formula`\min_{G_1, G_2, G_3} \sum_{j=1}^{3} \sum_{x \in G_j} (x - \mu_j)^2`,
        explica: "Reparte las estaciones en tres grupos de modo que cada una quede lo más cerca posible del promedio de su grupo. Para cada reparto suma las distancias al cuadrado; el elegido es el de menor suma.",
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
        explica: "Da la probabilidad de que el día más lluvioso de un año no pase de x. Es la distribución que siguen los máximos de muchos valores, y por eso se usa en hidrología.",
      },
      {
        latex: formula`\alpha = \frac{\sqrt{6}}{\pi}\,s \qquad u = \bar{x} - 0{,}5772\,\alpha`,
        explica: "Ajusta la distribución a la estación con el promedio y la desviación estándar de sus máximos anuales. Una desviación mayor extiende la cola hacia lluvias más altas.",
      },
      {
        latex: formula`T = \frac{1}{1 - F(x)}`,
        explica: "Convierte la probabilidad en periodo de retorno. Un T de 25 años no significa que ocurra cada 25 años, sino que cada año hay un 4 % de probabilidad de igualarlo o superarlo.",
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
        explica: "Ordena cada parámetro del valor más bajo al más alto y compara los puestos. Si los dos tienen los puestos altos en las mismas fechas, ρ se acerca a +1; si uno los tiene altos cuando el otro los tiene bajos, a −1.",
      },
      {
        latex: formula`n^* = n\,\frac{1 - r_1 r_2}{1 + r_1 r_2}`,
        explica: "Descuenta la repetición de información en series diarias, porque un día se parece al anterior. Sin esta corrección casi cualquier correlación parecería significativa.",
      },
      {
        latex: formula`p = k\,P\left(|Z| \ge |\operatorname{artanh}\rho|\,\sqrt{\tfrac{n^* - 3}{1{,}06}}\right)`,
        explica: "Calcula la probabilidad de obtener esa correlación por azar y la multiplica por el número de parámetros comparados, porque al probar muchos alguno coincidiría por casualidad.",
      },
    ],
    donde: "R y Q: puestos de los dos parámetros; n: pares de datos; r₁ y r₂: correlación de cada serie con su día anterior; n*: datos independientes equivalentes; k: parámetros comparados.",
  },
  enso: {
    tarea: "Comparación de grupos",
    algoritmo: "Anomalías por fase del ONI y prueba de Kruskal-Wallis",
    formulas: [
      {
        latex: formula`a = \frac{x - \bar{x}_m}{\bar{x}_m}`,
        explica: "Mide cuánto se aparta cada mes del promedio de ese mismo mes. Así se comparan meses de distintas épocas del año sin que influya la temporada.",
      },
      {
        latex: formula`H = \frac{1}{c}\left(\frac{12}{N(N+1)} \sum_{f} \frac{R_f^2}{n_f} - 3(N+1)\right)`,
        explica: "Ordena todas las anomalías y suma los puestos de cada fase. H crece cuando una fase reúne las anomalías altas y otra las bajas.",
      },
    ],
    donde: "x: valor del mes; x̄: promedio de ese mes del año; f: fase (El Niño, neutra o La Niña); R: suma de puestos; n: meses de la fase; N: total de meses; c: corrección por valores repetidos.",
  },
  aportesIca7: {
    tarea: "Descomposición de un índice",
    algoritmo: "Pérdida ponderada por variable",
    formulas: [
      {
        latex: formula`1 - ICA7 = \sum_{i=1}^{7} w_i\,(1 - I_i)`,
        explica: "Reparte entre las siete variables la distancia que separa el índice de su valor óptimo. Una variable resta más cuanto mayor es su peso y más bajo su subíndice.",
      },
    ],
    donde: "I: subíndice medio de la variable, de 0 a 1; w: su peso, 0,16 para el oxígeno disuelto y 0,14 para las demás.",
  },
} satisfies Record<string, Tecnica>;
