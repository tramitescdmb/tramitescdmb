import { categoriaIca, calcularIca, CATEGORIAS_ICA, limiteVigenteDesde, parametroDe, type Parametro } from "@/lib/red-monitoreo";
import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import { ANIOS_HISTORICO, ANIOS_TENDENCIA, CATEGORIAS_AGUA, GRUPOS_ESTACIONES, leerTendencia, losDias, MESES, mesAltoPorAnio, MINIMO_AGRUPAR, numero, proporcionMismosMeses, type Dia } from "@/lib/red-monitoreo-estadistica";
import { decimales, deNombre, enEstacion, fechaTexto, lista, mayuscula, notaAnioParcial, plural, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";
import { EVENTOS_POR_FASE } from "@/lib/red-monitoreo-asociacion";
import * as indicadores from "@/lib/red-monitoreo-indicadores";
import { TECNICAS, type Tecnica } from "@/lib/red-monitoreo-tecnicas";

/**
 * `grafica` dice cómo se lee la gráfica y qué se ve en ella; `metodo`, cómo se aplicó la técnica; `indicadores`, qué mide
 * cada estadístico y qué significa el valor obtenido; `resultado`, las cifras; `interpretacion`, la conclusión. En pantalla,
 * conclusión y cifras forman el resultado, seguido de lo que significa y de lo que procede.
 */
export type Lectura = Tecnica & { grafica: string; metodo: string; indicadores: indicadores.Indicador[]; resultado: string; interpretacion: string; significado: string; seguimiento: string };

/** Lo que significa un resultado y lo que procede, encadenados. */
const sigue = (significado: string, seguimiento: string) => ({ significado: `Por lo anterior, ${significado}`, seguimiento: `En consecuencia, ${seguimiento}` });

const RELEVANTE = 0.05;
const ALFA = 0.05;
const COBERTURA = "Se usan los meses con datos en al menos el 75 % de los días.";

export function lecturaAnual(m: Mineria, c: Contexto): Lectura {
  const { p, unidad, continua } = c;
  const t = m.tendencia;
  const k = m.conjunto;
  const base = continua ? "años con datos en al menos el 75 % de los días" : "años con muestras";
  const primero = m.anios[0];
  const ultimo = m.anios.at(-1);
  const anual = p.acumulado ? "la lluvia anual" : `${continua ? "el promedio anual" : "la mediana anual"} de ${deNombre(p)}`;
  const estaciones = k && m.anios.length ? m.anios.map((a) => a.n) : [];
  const alto = m.anios.reduce((x, a) => (a.valor > x.valor ? a : x), primero);
  const bajo = m.anios.reduce((x, a) => (a.valor < x.valor ? a : x), primero);
  // Sin tendencia definida, la conclusión ya da el recorrido de los valores: aquí solo se agrega cuando no lo dice.
  const recorrido =
    !t || t.sentido === "estable" || m.anios.length < 2
      ? ""
      : ` El año más alto es ${alto.anio} (${numero(alto.valor)} ${unidad}) y el más bajo, ${bajo.anio} (${numero(bajo.valor)} ${unidad}). Entre ${primero.anio} y ${ultimo!.anio} varió de ${numero(primero.valor)} a ${numero(ultimo!.valor)} ${unidad}${primero.valor > 0 && ultimo!.valor / primero.valor < 10 ? ` (${signo(ultimo!.valor - primero.valor, porcentaje(ultimo!.valor / primero.valor - 1))})` : ""}.`;
  const grafica =
    m.anios.length === 0
      ? "El periodo no tiene años con datos suficientes."
      : `${recorrido}${estaciones.length > 1 && Math.min(...estaciones) < 0.9 * Math.max(...estaciones) ? ` El número de estaciones cambia entre ${Math.min(...estaciones)} y ${Math.max(...estaciones)} por año, y parte de la diferencia entre barras puede deberse a eso.` : ""}`.trim();
  const sobre = p.limiteAnual === undefined ? [] : m.anios.filter((a) => a.valor > p.limiteAnual!);
  const meta =
    p.limiteAnual2030 === undefined || !ultimo || k
      ? ""
      : ultimo.valor > p.limiteAnual2030
        ? ` El valor de ${ultimo.anio} supera en ${numero(ultimo.valor - p.limiteAnual2030)} ${unidad} el límite de ${p.limiteAnual2030} ${unidad}, exigible a partir de 2030.`
        : ` El valor de ${ultimo.anio} cumple además el límite de ${p.limiteAnual2030} ${unidad}, exigible a partir de 2030.`;
  // La norma se verifica en cada estación, no en el promedio de la red.
  const limite = k?.sobreAnual
    ? `En ${k.sobreAnual.anio}, ${k.sobreAnual.sobre} de ${plural(k.sobreAnual.total, "estación", "estaciones")} con datos suficientes ${k.sobreAnual.sobre === 1 ? "superó" : "superaron"} el límite anual.`
    : p.limiteAnual === undefined || !ultimo
      ? ""
      : `${sobre.length === 0 ? (m.anios.length === 1 ? "Ese valor no supera" : `Ninguno de los ${m.anios.length} años supera`) : `${sobre.length} de ${plural(m.anios.length, "año", "años")} ${sobre.length === 1 ? "supera" : "superan"}`} el límite anual de ${p.limiteAnual} ${unidad}.${meta}`;
  const comun = {
    ...(k ? TECNICAS.kendallRegional : TECNICAS.mannKendall),
    grafica,
    metodo: k
      ? `Usa las estaciones con ${ANIOS_TENDENCIA} o más ${base}. Cada una se compara solo consigo misma.`
      : `Se exige 95 % de confianza. Requiere ${ANIOS_TENDENCIA} o más ${base}.`,
    indicadores: indicadores.deTendencia(m, c),
    resultado: [limite, notaAnioParcial(m.anios, continua ? m.hasta : null)].filter(Boolean).join(" "),
  };
  if (!t)
    return {
      ...comun,
      ...(!ultimo
        ? sigue("no es posible establecer el comportamiento entre años.", "se recomienda ampliar el periodo consultado o completar los datos de cada año.")
        : sigue(`con ${plural(m.anios.length, "año", "años")} de datos todavía no es posible establecer una tendencia: se requieren ${ANIOS_TENDENCIA} para distinguirla de la variación normal entre años.`, `se recomienda mantener la medición hasta reunir ${ANIOS_TENDENCIA} años con datos suficientes.`)),
      interpretacion: !ultimo
        ? `Ningún año del periodo tiene datos en al menos el 75 % de los días; por esta razón, no se calcula ${anual}.`
        : m.anios.length === 1
          ? `En ${primero.anio}, único año con datos suficientes, ${anual} fue de ${numero(primero.valor)} ${unidad}.`
          : `${mayuscula(anual)} fue de ${numero(primero.valor)} ${unidad} en ${primero.anio} y de ${numero(ultimo.valor)} ${unidad} en ${ultimo.anio}.`,
    };
  // Solo los años que entraron en la prueba: las barras pueden seguir con estaciones más nuevas, de serie corta.
  const probados = m.anios.filter((a) => a.anio >= t.desde && a.anio <= t.hasta);
  const siguen = k ? m.anios.filter((a) => a.anio > t.hasta) : [];
  const entre = (xs: typeof m.anios) => `${numero(Math.min(...xs.map((a) => a.valor)))} y ${numero(Math.max(...xs.map((a) => a.valor)))} ${unidad}`;
  const nuevas = !siguen.length ? "" : ` ${siguen.length === 1 ? `En ${siguen[0].anio} miden` : `De ${siguen[0].anio} a ${siguen.at(-1)!.anio} miden`} estaciones sin ${ANIOS_TENDENCIA} años de datos, ${siguen.length === 1 ? `con un promedio de ${numero(siguen[0].valor)} ${unidad}` : `con promedios entre ${entre(siguen)}`}: los dos periodos no son comparables.`;
  if (t.sentido === "estable")
    return {
      ...comun,
      ...sigue("no se ha demostrado un cambio sostenido en el periodo.", "se recomienda mantener la medición y repetir el análisis al completar cada año."),
      interpretacion: `Entre ${t.desde} y ${t.hasta}, ${anual} estuvo entre ${entre(probados)}, sin una tendencia demostrada.${nuevas}`,
    };
  const sube = t.sentido === "sube";
  const { texto } = leerTendencia(t, p);
  // Las barras promedian estaciones distintas cada año: pueden ir en sentido contrario a la tendencia.
  const contrario = k && (ultimo!.valor - primero.valor) * t.porAnio < 0 ? " Las barras no muestran ese cambio porque cada año promedian un grupo distinto de estaciones. La tendencia compara cada estación consigo misma." : "";
  return {
    ...comun,
    ...(texto === "Mejora"
      ? sigue("la condición ambiental en este parámetro mejoró, sin que el cálculo identifique la causa.", "se recomienda mantener el monitoreo para confirmar el comportamiento.")
      : texto === "Empeora"
        ? sigue("la condición ambiental en este parámetro se deterioró, sin que el cálculo identifique la causa.", `se recomienda establecer en campo las condiciones que explican ${sube ? "el aumento" : "la disminución"} y priorizar su seguimiento.`)
        : sigue("el parámetro cambió de forma sostenida en el periodo, sin que el cálculo identifique la causa.", "se recomienda revisar en campo las condiciones que puedan explicar el cambio.")),
    interpretacion: `${mayuscula(anual)} ${sube ? "aumentó" : "disminuyó"} de forma sostenida entre ${t.desde} y ${t.hasta}${k ? " en el conjunto de estaciones" : ""}: ${numero(Math.abs(t.porAnio))} ${unidad} por año.${contrario}${nuevas}`,
  };
}

export function lecturaMensual(m: Mineria, { p, unidad }: Contexto): Lectura {
  const xs = m.mes!;
  const de = p.acumulado ? "de lluvia" : `de ${deNombre(p)}`;
  const total = xs.reduce((s, x) => s + x, 0);
  const altos = MESES.filter((_, i) => xs[i] > total / 12);
  const parte = xs.filter((x) => x > total / 12).reduce((s, x) => s + x, 0) / total;
  const claro = m.pMes !== null && m.pMes.p < ALFA;
  const [mayor, menor] = [Math.max(...xs), Math.min(...xs)];
  const alto = `${MESES[xs.indexOf(mayor)]} (${numero(mayor)} ${unidad})`;
  const bajo = `${MESES[xs.indexOf(menor)]} (${numero(menor)} ${unidad})`;
  const anual = mesAltoPorAnio(m.meses, xs.indexOf(mayor));
  const enAnios = `${mayuscula(MESES[xs.indexOf(mayor)])} estuvo entre los tres meses más altos en ${anual.veces} de ${plural(anual.de, "año", "años")}.`;
  return {
    ...TECNICAS.kruskalWallis,
    grafica: "",
    metodo: `La prueba compara los doce meses y requiere tres años de cada uno${p.acumulado ? ". Usa el total mensual" : ""}. ${COBERTURA}`,
    indicadores: indicadores.deMeses(m),
    resultado: p.acumulado ? `Los meses por encima del promedio (${lista(altos)}) concentran el ${porcentaje(parte)} de la lluvia del año.` : `Los meses por encima del promedio del año son ${lista(altos)}.`,
    ...(m.pMes === null
      ? sigue("no es posible confirmar una época del año con valores más altos.", "se recomienda completar tres años de datos de cada mes.")
      : !claro
        ? sigue("no se observa una temporada definida.", "se recomienda mantener el seguimiento durante todo el año.")
        : !anual.repite
          ? sigue("los meses difieren en promedio, pero el comportamiento no está confirmado año por año.", "se recomienda comparar cada dato con el del mismo mes de varios años antes de concluir.")
          : p.acumulado
            ? sigue("existen una época de lluvias y una época seca definidas.", "se recomienda programar los muestreos de agua en ambas épocas.")
            : sigue(`los valores de ${deNombre(p)} dependen de la época del año, con los más altos en ${MESES[xs.indexOf(mayor)]}.`, `se recomienda reforzar el seguimiento en ${MESES[xs.indexOf(mayor)]} y comparar cada dato con el de su mismo mes.`)),
    interpretacion:
      m.pMes === null
        ? `El mes más alto ${de} es ${alto} y el más bajo, ${bajo}. Todavía no se dispone de tres años de cada mes para confirmar que ese comportamiento se repite.`
        : claro
          ? anual.repite
            ? `El ciclo anual ${de} se repite: el mes más alto es ${alto} y el más bajo, ${bajo}. ${enAnios}${p.acumulado ? " Los meses por encima del promedio son la época de lluvias, y los demás, la época seca." : ""}`
            : `Al reunir los años hay diferencias entre los meses ${de}: el más alto es ${alto} y el más bajo, ${bajo}. ${anual.de < 3 ? "No se dispone de tres años completos para establecer si el comportamiento se repite cada año." : `El comportamiento no es igual todos los años. ${enAnios}`}`
          : `No hay una temporada definida ${de}. En promedio el mes más alto es ${alto} y el más bajo, ${bajo}, pero la prueba estadística no encuentra diferencias entre los meses.`,
  };
}

export function lecturaSemanal(m: Mineria, { p, unidad }: Contexto): Lectura {
  const xs = m.semana!;
  const de = p.acumulado ? "de lluvia" : `de ${deNombre(p)}`;
  const claro = m.pSemana !== null && m.pSemana.p < ALFA;
  const [mayor, menor] = [Math.max(...xs), Math.min(...xs)];
  const [iMayor, iMenor] = [xs.indexOf(mayor), xs.indexOf(menor)];
  const relevante = 1 - menor / mayor >= RELEVANTE;
  /** W de Kendall de 0,3 o más: el orden de los días es parecido de una semana a otra. */
  const constante = m.pSemana !== null && m.pSemana.valor / (m.pSemana.n * 6) >= 0.3;
  const finDeSemana = Math.min(xs[5], xs[6]) === menor;
  const [habiles, descanso] = [xs.slice(0, 5).reduce((s, x) => s + x, 0) / 5, (xs[5] + xs[6]) / 2];
  const rango = `entre ${numero(menor)} ${unidad} los ${losDias(iMenor)} y ${numero(mayor)} ${unidad} los ${losDias(iMayor)}`;
  return {
    ...TECNICAS.friedman,
    grafica: "",
    metodo: "La prueba compara los siete días dentro de cada semana completa y requiere diez semanas.",
    indicadores: indicadores.deSemana(m),
    resultado: `El promedio de lunes a viernes es de ${numero(habiles)} ${unidad} y el de sábado y domingo, de ${numero(descanso)} ${unidad}.`,
    ...(m.pSemana === null
      ? sigue("no es posible confirmar un patrón semanal.", "se recomienda completar más semanas de datos.")
      : !claro || !relevante
        ? sigue("no hay una diferencia relevante que dependa del día de la semana.", "no se requiere programar el seguimiento según el día.")
        : finDeSemana
          ? sigue("los valores del fin de semana son menores que los de los demás días.", "se recomienda tener presente el día de la semana al comparar mediciones.")
          : sigue("el día de la medición influye en el valor registrado.", "se recomienda comparar mediciones del mismo día y revisar las actividades de los días con valores más altos.")),
    interpretacion:
      m.pSemana === null
        ? `Los promedios ${de} por día están ${rango}. Faltan semanas completas para confirmar que se repite.`
        : !claro
          ? `No hay un patrón semanal ${de}: los promedios están ${rango}, pero el orden de los días cambia de una semana a otra.`
          : !relevante
            ? `Los promedios ${de} son similares los siete días: están ${rango}, una diferencia menor del 5 %.`
            : `Hay diferencias entre los días de la semana: los promedios ${de} están ${rango}.${constante ? "" : " No todas las semanas siguen ese orden."}${finDeSemana ? " El valor más bajo se presenta en fin de semana. Es compatible con una menor actividad esos días, que la red no mide." : ""}`,
  };
}

export function lecturaLluvia(m: Mineria, c: Contexto): Lectura {
  const l = m.lluvia!;
  const k = m.conjunto?.lluvia;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const leve = Math.abs(cambio) < RELEVANTE;
  // Explicación conocida de un efecto en el sentido esperado; la comparación no la demuestra.
  const esperado = c.p.codigo.startsWith("O3")
    ? "lo que es compatible con la menor radiación solar de los días nublados, que reduce la formación de ozono"
    : "lo que es compatible con el arrastre de partículas y gases por la lluvia (deposición húmeda)";
  const contrario = "como lo esperado es lo contrario, en esos días intervienen otras condiciones";
  const cifras = `${numero(l.conLluvia)} ${c.unidad} con lluvia y ${numero(l.sinLluvia)} ${c.unidad} sin lluvia`;
  return {
    ...TECNICAS.mannWhitney,
    grafica: "",
    metodo: `Un día con lluvia registra 1 mm o más en la misma estación; solo se usan los días con ambas mediciones.${k ? " La prueba se hace en cada estación por separado." : ""}`,
    indicadores: indicadores.deLluvia(m, c),
    ...sigue(
      k
        ? k.baja > k.sube + k.igual
          ? `en la mayoría de las estaciones los días con lluvia coinciden con concentraciones menores, ${esperado}.`
          : k.sube > k.baja + k.igual
            ? `en la mayoría de las estaciones los días con lluvia coinciden con concentraciones mayores; ${contrario}.`
            : k.igual > k.baja + k.sube
              ? "en la mayoría de las estaciones la lluvia no se asocia con un cambio relevante."
              : "no hay un comportamiento común entre las estaciones."
        : l.p >= ALFA || leve
          ? "en esta estación la lluvia no se asocia con un cambio relevante."
          : cambio < 0
            ? `en esta estación los días con lluvia coinciden con concentraciones menores, ${esperado}.`
            : `en esta estación los días con lluvia coinciden con concentraciones mayores; ${contrario}.`,
      "se recomienda comparar periodos con condiciones de lluvia similares antes de atribuir un cambio a otra causa.",
    ),
    resultado: k ? `La concentración es menor con lluvia en ${plural(k.baja, "estación", "estaciones")}, mayor en ${k.sube} y similar en ${k.igual}.` : "",
    interpretacion: k
      ? k.baja > k.sube + k.igual
        ? `En la mayoría de las estaciones la concentración de ${deNombre(c.p)} es menor con lluvia: ${cifras}.`
        : k.sube > k.baja + k.igual
          ? `En la mayoría de las estaciones la concentración de ${deNombre(c.p)} es mayor con lluvia: ${cifras}.`
          : k.igual > k.baja + k.sube
            ? `En la mayoría de las estaciones la concentración de ${deNombre(c.p)} es similar con lluvia y sin lluvia: ${cifras}.`
            : `La diferencia de ${deNombre(c.p)} entre días con lluvia y sin lluvia cambia de una estación a otra: ${cifras} en promedio.`
      : l.p >= ALFA || leve
        ? `En esta estación la concentración de ${deNombre(c.p)} es similar con lluvia y sin lluvia: ${cifras}.`
        : `La concentración de ${deNombre(c.p)} es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} con lluvia: ${cifras}.`,
  };
}

const medidaDiaria = (p: Parametro) => (p.exposicion ? `máximo de ${p.exposicion}` : "promedio de 24 horas");

export function lecturaExcedencias(m: Mineria, c: Contexto): Lectura {
  const { p } = c;
  const { anios, racha } = m.excedencias!;
  const mas = m.conjunto?.masExcedencias;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const limite = `${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`;
  const proporcion = decimales((100 * dias) / validos, 1);
  const seguidos = racha && (racha.dias >= 3 ? "con al menos un episodio de tres días seguidos o más" : racha.dias === 2 ? "en rachas de dos días seguidos como máximo" : "en días aislados");
  // El límite actual no regía en los primeros años de la serie: esos días no fueron un incumplimiento.
  const vigente = limiteVigenteDesde(p.codigo);
  const antes = m.desde !== null && m.desde < vigente;
  return {
    ...TECNICAS.rachas,
    grafica: mas ? "El conteo depende también del número de estaciones que midieron cada año." : "",
    metodo: `Compara el ${medidaDiaria(p)} con el nivel máximo permisible de la Resolución 2254 de 2017${antes ? `, exigible desde el ${fechaTexto(vigente)}. Los días anteriores se comparan con el mismo valor como referencia` : ""}. Solo días con 18 horas válidas o más.`,
    indicadores: indicadores.deExcedencias(m),
    resultado:
      dias === 0 || !racha
        ? ""
        : `El periodo continuo más extenso, de ${plural(racha.dias, "día", "días")}, inició el ${fechaTexto(racha.desde)}.${mas && mas.dias > 0 ? ` La estación con más días sobre el límite es ${c.nombre(mas.estacionId)}, con ${mas.dias} de ${mas.validos.toLocaleString("es-CO")}.` : ""}`,
    ...(dias === 0 || !racha
      ? sigue("el parámetro cumple la norma diaria de calidad del aire en el periodo.", "no se requiere una medida; se recomienda mantener el monitoreo.")
      : antes
        ? sigue("en esos días se superó el valor que hoy es el límite diario.", "se recomienda revisar primero las fechas posteriores a la vigencia del límite.")
        : sigue("el parámetro no cumplió el límite diario en esos días.", "se recomienda verificar los datos de esas fechas y revisar si se configuró algún episodio de contaminación.")),
    interpretacion:
      dias === 0 || !racha
        ? antes
          ? `Ninguno de los ${plural(validos, "día medido", "días medidos")} superó ${limite}, valor que es límite diario desde el ${fechaTexto(vigente)}.`
          : `${mas ? "Las estaciones cumplieron" : "La estación cumplió"} el límite diario de ${limite} en los ${plural(validos, "día medido", "días medidos")}.`
        : antes
          ? `En ${dias.toLocaleString("es-CO")} de ${plural(validos, "día medido", "días medidos")} (${proporcion} %), ${mas ? "al menos una estación" : "la estación"} superó ${limite}, valor que es límite diario desde el ${fechaTexto(vigente)}, ${seguidos}.`
        : `${mas ? "Al menos una estación superó" : "La estación superó"} el límite diario de ${limite} en ${dias.toLocaleString("es-CO")} de ${plural(validos, "día medido", "días medidos")} (${proporcion} %), ${seguidos}.`,
  };
}

export function lecturaCalendario(dias: Dia[], parametro: string): Lectura {
  const nombres = dias.map((d) => categoriaIca(calcularIca(parametro, d.valor)!).nombre);
  const conteo = CATEGORIAS_ICA.map((c) => ({ ...c, n: nombres.filter((x) => x === c.nombre).length })).filter((c) => c.n > 0);
  const frecuente = conteo.reduce((x, c) => (c.n > x.n ? c : x), conteo[0]);
  const daninos = conteo.filter((c) => c.max > 100).reduce((s, c) => s + c.n, 0);
  const mayor = dias.reduce((x, d) => (d.valor > x.valor ? d : x), dias[0]);
  return {
    ...TECNICAS.indiceAire,
    grafica: `En gris, los días sin dato válido. El ICA del aire más alto fue ${calcularIca(parametro, mayor.valor)}, el ${fechaTexto(mayor.fecha)}.`,
    metodo: `Calculado con el ${medidaDiaria(parametroDe("AIRE", parametro)!)} y los puntos de corte de la Resolución 2254 de 2017.`,
    indicadores: indicadores.deCalendario(dias, parametro),
    resultado: `Los días con dato se distribuyen así: ${lista(conteo.map((c) => `${c.n.toLocaleString("es-CO")} en ${c.nombre}`))}.`,
    ...(daninos
      ? sigue("en esos días el aire representó un riesgo para los grupos sensibles.", "se recomienda revisar esas fechas en el calendario y verificar sus datos.")
      : sigue("el aire no representó un riesgo para la salud en los días medidos.", "no se requiere una medida; se recomienda mantener el monitoreo.")),
    interpretacion: `La categoría más frecuente fue ${frecuente.nombre} (${porcentaje(frecuente.n / dias.length)} de los días) y ${
      daninos ? `${daninos === 1 ? "se registró 1 día" : `se registraron ${daninos.toLocaleString("es-CO")} días`} en categoría Dañina a la salud de grupos sensibles o superior.` : "no se registraron días en categoría dañina para la salud."
    }`,
  };
}

export function lecturaDesviaciones(m: Mineria, { p, unidad }: Contexto): Lectura {
  const ds = m.desviaciones;
  const valoresDe = p.acumulado ? "los totales de lluvia" : `los valores de ${deNombre(p)}`;
  const encima = ds.filter((d) => d.cambio > 0).length;
  const mayor = ds.reduce((x, d) => (Math.abs(d.cambio) > Math.abs(x.cambio) ? d : x), ds[0]);
  const ultimo = ds[ds.length - 1];
  const contra = (d: (typeof ds)[number]) => `${signo(d.cambio, porcentaje(d.cambio))}`;
  const tramo = `De ${MESES[ds[0].mes]} de ${ds[0].anio} a ${MESES[ultimo.mes]} de ${ultimo.anio}`;
  const balance = `${encima} de ${ds.length} meses con dato estuvieron por encima de lo usual`;
  return {
    ...TECNICAS.anomalia,
    grafica: `El último mes, ${MESES[ultimo.mes]} de ${ultimo.anio}, fue de ${numero(ultimo.valor)} ${unidad} (${contra(ultimo)}).`,
    metodo: `Compara cada mes con el promedio del mismo mes en los años anteriores, incluidos los previos al periodo, con un mínimo de ${ANIOS_HISTORICO} años.${m.conjunto ? ` En los dos periodos se incluyen las mismas estaciones, las que tienen esos ${ANIOS_HISTORICO} años. Por esta razón, el valor puede diferir del de «Serie mensual», que promedia todas las que midieron.` : ""} ${COBERTURA}`,
    indicadores: indicadores.deDesviaciones(m),
    resultado: `La mayor diferencia se presentó en ${MESES[mayor.mes]} de ${mayor.anio} (${contra(mayor)}).`,
    ...(encima >= ds.length * 0.75
      ? sigue("el periodo presenta valores superiores a los habituales de la época.", "se recomienda verificar las condiciones de los meses con mayor diferencia.")
      : encima <= ds.length * 0.25
        ? sigue("el periodo presenta valores inferiores a los habituales de la época.", "se recomienda verificar las condiciones de los meses con mayor diferencia.")
        : sigue("el periodo no presenta un cambio general frente a lo habitual.", "se recomienda revisar de forma puntual el mes de mayor diferencia.")),
    interpretacion:
      encima >= ds.length * 0.75
        ? `${tramo}, ${valoresDe} estuvieron por encima de lo usual: ${balance}.`
        : encima <= ds.length * 0.25
          ? `${tramo}, ${valoresDe} estuvieron por debajo de lo usual: ${ds.length - encima} de ${ds.length} meses con dato estuvieron por debajo.`
          : `${tramo} no hubo un cambio general en ${valoresDe}: ${balance} y ${ds.length - encima} por debajo.`,
  };
}

/** «septiembre y octubre», o el conteo si son muchos. */
const mesesTexto = (meses: number[]) => (meses.length === 12 ? "los doce" : meses.length > 4 ? `${meses.length} meses` : lista(meses.map((x) => MESES[x])));

export function lecturaProporcion(m: Mineria): Lectura {
  const ultimo = m.proporcion[m.proporcion.length - 1];
  const primero = m.proporcion[0];
  const parte = `En ${ultimo.anio}, el PM2.5 fue el ${numero(Math.round(ultimo.valor))} % del PM10`;
  const iguales = proporcionMismosMeses(m.proporcion);
  const valores = iguales?.anios.map((a) => Math.round(a.valor)) ?? [];
  return {
    ...TECNICAS.razon,
    grafica: "",
    metodo: `Usa los días con ambas mediciones${m.conjunto ? " en la misma estación" : ""}, con un mínimo de 90 por año.`,
    indicadores: indicadores.deProporcion(m.proporcion),
    resultado:
      primero.anio === ultimo.anio
        ? ""
        : iguales
          ? `Con los mismos meses de cada año (${mesesTexto(iguales.meses)}), la proporción estuvo entre ${Math.min(...valores)} y ${Math.max(...valores)} % de ${primero.anio} a ${ultimo.anio}.`
          : `${primero.anio} y ${ultimo.anio} no tienen meses comunes con datos suficientes: sus proporciones no se comparan.`,
    ...(ultimo.valor >= 60
      ? sigue("en el material particulado predominan las partículas finas, que penetran más en el sistema respiratorio.", "se recomienda priorizar el seguimiento de PM2.5.")
      : ultimo.valor <= 40
        ? sigue("en el material particulado predominan las partículas gruesas.", "se recomienda priorizar el seguimiento de PM10.")
        : sigue("no es posible priorizar una fracción sobre la otra.", "se recomienda mantener el seguimiento de PM2.5 y de PM10.")),
    interpretacion: `${parte}: ${
      ultimo.valor >= 60 ? "predomina la fracción fina" : ultimo.valor <= 40 ? "predomina la fracción gruesa" : "la fracción fina y la gruesa tienen un peso similar"
    }, sin identificación concluyente de sus fuentes.`,
  };
}

export function lecturaCategorias(m: Mineria, c: Contexto): Lectura {
  const sumar = (filas: Mineria["categorias"], cuales: number[]) => filas.reduce((s, a) => s + cuales.reduce((x, i) => x + a.cuentas[i], 0), 0);
  const cuentas = CATEGORIAS_AGUA.map((_, i) => sumar(m.categorias, [i]));
  const total = cuentas.reduce((s, n) => s + n, 0);
  const buenas = sumar(m.categorias, [3, 4]);
  const malas = sumar(m.categorias, [0, 1]);
  const ultimo = m.categorias[m.categorias.length - 1];
  const cuantas = (n: number) => (n === 0 ? "ninguna" : n.toLocaleString("es-CO"));
  return {
    ...TECNICAS.categoriasAgua,
    grafica: `En ${ultimo.anio} las muestras se clasificaron así: ${lista(CATEGORIAS_AGUA.flatMap((k, i) => (ultimo.cuentas[i] ? [`${ultimo.cuentas[i]} en ${k.nombre}`] : [])))}.`,
    metodo: "Se calcula solo en las muestras con las siete variables medidas el mismo día.",
    indicadores: indicadores.deCategorias(m, c),
    resultado: "",
    ...(malas
      ? sigue(malas * 2 > total ? "predomina una calidad del agua desfavorable." : "una parte de las muestras presenta una calidad del agua desfavorable.", "se recomienda identificar los puntos en Mala o Muy mala y revisar las variables que reducen su índice.")
      : sigue("las muestras no registran condiciones desfavorables de calidad del agua.", "no se requiere una medida; se recomienda mantener el muestreo.")),
    interpretacion: `La categoría más frecuente es ${CATEGORIAS_AGUA[cuentas.indexOf(Math.max(...cuentas))].nombre}, con ${Math.max(...cuentas).toLocaleString("es-CO")} de ${plural(total, "muestra", "muestras")}${m.conjunto ? " de todos los puntos" : ""}. ${[[buenas, "en Buena o Aceptable"], [malas, "en Mala o Muy mala"]].map(([n, donde]) => (n === 0 ? `ninguna se clasifica ${donde}` : `${cuantas(Number(n))} ${n === 1 ? "se clasifica" : "se clasifican"} ${donde}`)).join(" y ").replace(/^./, (l) => l.toLocaleUpperCase("es"))}.`,
  };
}

export function lecturaHistorico(m: Mineria, { p, unidad }: Contexto): Lectura {
  const celdas = m.meses.flatMap((f) => f.valores.flatMap((valor, mes) => (valor === null ? [] : [{ anio: f.anio, mes, valor }])));
  const alto = celdas.reduce((x, d) => (d.valor > x.valor ? d : x));
  const bajo = celdas.reduce((x, d) => (d.valor < x.valor ? d : x));
  const mes = (d: (typeof celdas)[number]) => `${MESES[d.mes]} de ${d.anio}`;
  // El mes que más veces fue el más alto de su año, entre los años casi completos.
  const picos = m.meses.filter((f) => f.valores.filter((v) => v !== null).length >= 10).map((f) => f.valores.indexOf(Math.max(...f.valores.filter((v): v is number => v !== null))));
  const veces = MESES.map((_, i) => picos.filter((x) => x === i).length);
  const comun = Math.max(...veces);
  return {
    ...TECNICAS.escalaColor,
    grafica: "Una columna oscura indica un mes con valores altos en los distintos años; una fila oscura, un año de valores altos.",
    metodo: `${COBERTURA} La celda vacía no tiene datos suficientes.${m.conjunto ? " El valor es el promedio de las estaciones con dato ese mes." : ""}`,
    indicadores: indicadores.deHistorico(m),
    resultado: `El cálculo reúne ${plural(celdas.length, "mes", "meses")} con datos suficientes entre ${m.meses[0].anio} y ${m.meses[m.meses.length - 1].anio}.`,
    ...(picos.length > 1 && comun > 1
      ? sigue(`el valor más alto del año se presenta con mayor frecuencia en ${MESES[veces.indexOf(comun)]}.`, `se recomienda reforzar el seguimiento en ${MESES[veces.indexOf(comun)]}.`)
      : sigue("esos dos meses delimitan el intervalo en que se ha registrado el parámetro.", "se recomienda revisar las condiciones del mes con el valor más alto.")),
    interpretacion: `El valor más alto de ${deNombre(p)} fue el de ${mes(alto)} (${numero(alto.valor)} ${unidad}) y el más bajo, el de ${mes(bajo)} (${numero(bajo.valor)} ${unidad}).${picos.length > 1 && comun > 1 ? ` ${mayuscula(MESES[veces.indexOf(comun)])} fue el mes más alto del año en ${comun} de ${picos.length} años.` : ""}`,
  };
}

export function lecturaAtipicos(m: Mineria, c: Contexto): Lectura {
  const { p, unidad } = c;
  const primero = m.atipicos[0];
  if (p.acumulado) {
    const anual = m.anios.length ? m.anios.reduce((s, a) => s + a.valor, 0) / m.anios.length : 0;
    return {
      ...(m.retorno ? TECNICAS.gumbel : TECNICAS.maximos),
      grafica: "Al elegir un día se abren los datos de esas fechas.",
      metodo: `Toma el total diario de ${m.conjunto ? "todas las estaciones" : "la estación"}, en ${unidad}.`,
      indicadores: indicadores.deMaximos(m, c),
      resultado: "",
      ...sigue("ese registro corresponde al evento de lluvia más intenso del periodo.", "se recomienda verificar el dato y revisar los efectos de esa fecha."),
      interpretacion: primero ? `El día de mayor lluvia del periodo fue el ${fechaTexto(primero.fecha)}${enEstacion(m, primero.estacionId, c)}, con ${numero(primero.valor)} ${unidad}${anual > 0 ? `, equivalentes al ${porcentaje(primero.valor / anual)} de la lluvia media de un año` : ""}.` : "",
    };
  }
  return {
    ...TECNICAS.puntajeZ,
    grafica: primero ? "Al elegir un registro se abren los datos de esas fechas." : "",
    metodo: `Distancia de cada registro a la mediana${m.conjunto ? " de su propia estación" : ""}${p.red === "AIRE" && p.mejor === "menos" ? " en el mismo mes calendario" : ""}, con umbral de z ≥ 3,5.${p.mejor === "menos" ? " Se calcula con el logaritmo de la concentración, porque los valores altos son más frecuentes que en una distribución simétrica." : ""}`,
    indicadores: indicadores.deAtipicos(m, c),
    resultado: m.totalAtipicos > m.atipicos.length ? `Se listan los ${m.atipicos.length} más alejados.` : "",
    ...(m.totalAtipicos === 0
      ? sigue("los registros se mantienen dentro de lo habitual.", "no se requiere una medida; se recomienda mantener el seguimiento.")
      : sigue(
          `esos registros pueden corresponder a un evento real o a ${c.continua ? "una falla del equipo" : "un error de muestreo o de laboratorio"} y deben verificarse antes de usarlos en una conclusión.${m.totalAtipicos / m.dias > 0.05 ? " Como superan el 5 % de los registros, en este parámetro los valores altos son frecuentes y no indican por sí mismos datos errados." : ""}`,
          "se recomienda revisar cada fecha listada y confirmar si corresponde a un evento real o a un error.",
        )),
    interpretacion:
      m.totalAtipicos === 0
        ? `Ninguno de los ${plural(m.dias, "registro", "registros")} de ${deNombre(p)} se aparta de lo usual.`
        : `${plural(m.totalAtipicos, "registro", "registros")} de ${m.dias.toLocaleString("es-CO")} de ${deNombre(p)} (${decimales((100 * m.totalAtipicos) / m.dias, 1)} %) se ${m.totalAtipicos === 1 ? "aparta" : "apartan"} considerablemente de lo usual.${primero ? ` El más alejado es de ${numero(primero.valor)} ${unidad}, el ${fechaTexto(primero.fecha)}.` : ""}`,
  };
}

export function lecturaComparacion(comparadas: Comparada[], estacionId: string | null, c: Contexto): Lectura {
  const propia = comparadas.find((e) => e.estacionId === estacionId);
  const puesto = comparadas.findIndex((e) => e.estacionId === estacionId) + 1;
  const agrupadas = comparadas.some((e) => e.grupo !== null);
  const grupos = GRUPOS_ESTACIONES.map((nombre, i) => ({ nombre, valores: comparadas.filter((e) => e.grupo === i).map((e) => e.ultimo.valor) }));
  const [alta, baja] = [comparadas[0], comparadas[comparadas.length - 1]];
  const [suben, bajan] = (["sube", "baja"] as const).map((s) => comparadas.filter((e) => e.tendencia?.sentido === s).length);
  const porNivel = grupos.map((g) => `${g.valores.length} de nivel ${g.nombre.toLowerCase()}`).reverse();
  return {
    ...TECNICAS.kMedias,
    ...sigue("esta comparación ordena las estaciones entre sí y no establece si cumplen la norma.", "se recomienda verificar en «Cumplimiento normativo» la estación con el valor menos favorable."),
    grafica: "",
    metodo: `Usa el último año de cada estación en el periodo y omite las que dejaron de medir más de cinco años antes que la más reciente. Si los valores difieren en más de 100 veces, agrupa su logaritmo. Requiere ${MINIMO_AGRUPAR} estaciones.`,
    indicadores: indicadores.deComparacion(comparadas, c),
    resultado: [
      agrupadas ? `Las estaciones se distribuyen en ${lista(porNivel)}.` : "",
      suben + bajan > 0 ? `Se demuestra una tendencia en ${plural(suben + bajan, "estación", "estaciones")}: ${suben} en aumento y ${bajan} en disminución.` : "",
    ].filter(Boolean).join(" "),
    interpretacion: propia
      ? `${c.nombre(propia.estacionId)} ocupa el puesto ${puesto} entre ${comparadas.length} estaciones, con ${numero(propia.ultimo.valor)} ${c.unidad}${propia.grupo !== null ? ` (nivel ${GRUPOS_ESTACIONES[propia.grupo].toLowerCase()})` : ""}.${comparadas.length > 1 ? ` El valor más alto corresponde a ${c.nombre(alta.estacionId)} (${numero(alta.ultimo.valor)}) y el más bajo, a ${c.nombre(baja.estacionId)} (${numero(baja.ultimo.valor)}).` : ""}`
      : `${c.nombre(alta.estacionId)} presenta el valor más alto (${numero(alta.ultimo.valor)} ${c.unidad})${comparadas.length > 1 ? ` y ${c.nombre(baja.estacionId)}, el más bajo (${numero(baja.ultimo.valor)} ${c.unidad})` : ""}.`,
  };
}

export function lecturaAsociaciones(m: Mineria, c: Contexto, nombre: (codigo: string) => string): Lectura {
  const as = m.asociaciones;
  const claras = as.filter((a) => a.clara);
  const [a] = as;
  const [suben, bajan] = [claras.filter((x) => x.rho > 0), claras.filter((x) => x.rho < 0)];
  return {
    ...TECNICAS.spearman,
    grafica: "Naranja: los dos aumentan a la vez. Azul: uno aumenta cuando el otro disminuye. Gris: sin relación comprobada.",
    metodo: `Correlación sobre rangos.${c.continua ? " Las series se desestacionalizan con el promedio de cada mes." : ""}${m.conjunto ? " Se calcula por estación y se combinan los resultados." : ""}`,
    indicadores: indicadores.deAsociaciones(as, c.continua, nombre),
    resultado: `${plural(claras.length, "relación comprobada", "relaciones comprobadas")} de ${as.length}. La correlación más alta es con ${nombre(a.parametro)} (ρ = ${signo(a.rho, decimales(Math.abs(a.rho)))}).`,
    ...(claras.length
      ? sigue("esas variables cambian de forma coordinada; la correlación no demuestra causalidad.", "se recomienda revisar en campo las condiciones comunes antes de atribuir una causa.")
      : sigue("no se identificó una relación con los demás parámetros.", "se recomienda analizar cada parámetro por separado.")),
    interpretacion: claras.length
      ? `${[suben.length ? `${mayuscula(deNombre(c.p))} varía en el mismo sentido que ${lista(suben.map((x) => nombre(x.parametro)))}.` : "", bajan.length ? `${suben.length ? "Varía" : `${mayuscula(deNombre(c.p))} varía`} en sentido contrario a ${lista(bajan.map((x) => nombre(x.parametro)))}.` : ""].filter(Boolean).join(" ")}`
      : `Las variaciones de ${deNombre(c.p)} no coinciden con las de los demás parámetros.`,
  };
}

export function lecturaEnso(m: Mineria): Lectura {
  const { prueba, meses, eventos } = m.efectoEnso!;
  const claro = prueba !== null && prueba.p < ALFA;
  return {
    ...TECNICAS.enso,
    grafica: "",
    metodo: "Clasifica cada mes con el índice ONI de la NOAA. Hay El Niño o La Niña cuando el índice supera +0,5 °C o es inferior a −0,5 °C durante cinco trimestres móviles seguidos. Requiere seis meses de cada fase. Los meses de un mismo episodio son similares entre sí; por esta razón, cada episodio se contabiliza una vez en la prueba.",
    indicadores: indicadores.deEnso(m.efectoEnso!),
    resultado: `${plural(meses, "mes analizado", "meses analizados")}: ${plural(eventos.nino, "episodio", "episodios")} de El Niño y ${eventos.nina} de La Niña.`,
    ...(claro
      ? sigue("la fase del fenómeno se asocia con un cambio en el parámetro.", "se recomienda considerar la fase al comparar años.")
      : sigue("no se ha demostrado un efecto del fenómeno en este parámetro.", "no se requiere ajustar el seguimiento por esta causa.")),
    interpretacion: claro
      ? "El valor de los episodios de El Niño es distinto del de los de La Niña, más de lo que se espera por la variación normal entre episodios."
      : prueba === null
        ? `La serie tiene menos de ${EVENTOS_POR_FASE} episodios de alguna de las dos fases: la diferencia entre ellas no está demostrada.`
        : "Las diferencias entre los episodios de las dos fases no se distinguen de la variación normal.",
  };
}

export function lecturaAportes(m: Mineria): Lectura {
  const { ica7, muestras, variables } = m.aportes!;
  const [a, b] = variables;
  return {
    ...TECNICAS.aportesIca7,
    grafica: "Las siete variables suman el 100 % de la pérdida.",
    metodo: "Subíndices medios de todas las muestras del periodo, frente al valor óptimo del índice (1).",
    indicadores: indicadores.deAportes(m.aportes!),
    resultado: `ICA7 medio de ${decimales(ica7)} en ${plural(muestras, "muestra", "muestras")}. ${mayuscula(indicadores.VARIABLES[a.variable])} y ${indicadores.VARIABLES[b.variable]} suman el ${porcentaje(a.parte + b.parte)} de la pérdida.`,
    ...sigue("las dos variables señaladas son las que más reducen el índice.", "se recomienda dirigir el control a las variables con mayor pérdida."),
    interpretacion: "Las variables con más pérdida son las que determinan la categoría. Una variable con pérdida cercana a cero está en condición favorable y mejorarla no cambia el índice.",
  };
}
