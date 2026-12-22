import { categoriaIca, calcularIca, CATEGORIAS_ICA, parametroDe, tramoIca, type Parametro } from "@/lib/red-monitoreo";
import type { Comparada, minarEstacion } from "@/lib/red-monitoreo-analisis";
import { ANIOS_HISTORICO, ANIOS_TENDENCIA, DIAS_SEMANA, GRUPOS_ESTACIONES, leerTendencia, MESES, MINIMO_AGRUPAR, numero, type Dia } from "@/lib/red-monitoreo-estadistica";
import { TECNICAS, type Tecnica } from "@/lib/red-monitoreo-tecnicas";

export type Mineria = Awaited<ReturnType<typeof minarEstacion>>;
/** `metodo` dice cómo se aplicó la técnica; `ejemplo`, la fórmula con un dato real; `resultado`, las cifras; `interpretacion`, qué significan. */
export type Lectura = Tecnica & { metodo: string; ejemplo?: { texto: string; formula: string }; resultado: string; interpretacion: string };

const porcentaje = (n: number) => `${numero(Math.round(Math.abs(n) * 100))} %`;
const valorP = (p: number) => (p < 0.001 ? "p < 0,001" : `p = ${p.toLocaleString("es-CO", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`);
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
export const fechaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const intervalo = (desde: string, hasta: string) => `${fechaTexto(desde)} a ${fechaTexto(hasta)}`;

const RELEVANTE = 0.05;
const ALFA = 0.05;
const COBERTURA = "Se usan los meses con datos en al menos el 75 % de los días.";

function extremos(xs: number[], nombres: string[], unidad: string): string {
  const mayor = Math.max(...xs);
  const menor = Math.min(...xs);
  if (mayor <= 0 || 1 - menor / mayor < RELEVANTE) return "Las diferencias son menores del 5 %.";
  const diferencia = menor > 0 && mayor / menor < 10 ? ` La diferencia es del ${porcentaje(mayor / menor - 1)}.` : "";
  return `Valor más alto: ${nombres[xs.indexOf(mayor)]} (${numero(mayor)} ${unidad}). Valor más bajo: ${nombres[xs.indexOf(menor)]} (${numero(menor)} ${unidad}).${diferencia}`;
}

export function lecturaAnual(m: Mineria, p: Parametro, unidad: string, continua: boolean): Lectura {
  const t = m.tendencia;
  const base = continua ? "años con datos en al menos el 75 % de los días" : "años con muestras";
  const sobre = p.limiteAnual === undefined ? [] : m.anios.filter((a) => a.valor > p.limiteAnual!);
  const ultimo = m.anios.at(-1);
  const meta =
    p.limiteAnual2030 === undefined || !ultimo
      ? ""
      : ` Frente al nivel exigible desde 2030 (${p.limiteAnual2030} ${unidad}), ${ultimo.anio} ${ultimo.valor > p.limiteAnual2030 ? `lo supera en ${numero(ultimo.valor - p.limiteAnual2030)} ${unidad}` : "lo cumple"}.`;
  const limite = p.limiteAnual === undefined || !ultimo ? "" : ` Años sobre el límite anual: ${sobre.length} de ${m.anios.length}.${meta}`;
  const comun = {
    ...TECNICAS.mannKendall,
    metodo: `La primera indica si existe una tendencia, con 95 % de confianza; la segunda mide cuánto cambia el valor cada año. Requiere ${ANIOS_TENDENCIA} ${base}.`,
  };
  if (!t)
    return {
      ...comun,
      resultado: `El periodo tiene ${plural(m.anios.length, "año completo", "años completos")}; no se calcula tendencia.${limite}`,
      interpretacion: "Con esta cantidad de años no es posible distinguir una tendencia de la variación normal entre un año y otro. Un periodo más amplio puede permitirlo.",
    };
  if (t.sentido === "estable")
    return {
      ...comun,
      resultado: `Sin tendencia estadísticamente significativa entre ${t.desde} y ${t.hasta} (${valorP(t.p)}).${limite}`,
      interpretacion: "Los cambios entre años corresponden a la variación propia de la serie. No hay evidencia de un aumento ni de una disminución sostenidos.",
    };
  const sube = t.sentido === "sube";
  const { texto } = leerTendencia(t, p);
  return {
    ...comun,
    resultado: `${sube ? "Aumento" : "Disminución"} de ${numero(Math.abs(t.porAnio))} ${unidad} por año entre ${t.desde} y ${t.hasta} (${valorP(t.p)}).${limite}`,
    interpretacion: `El ${sube ? "aumento" : "descenso"} es sostenido y difícilmente se explica por azar.${
      texto === "Mejora" ? " Para este parámetro representa una mejora de la condición ambiental." : texto === "Empeora" ? " Para este parámetro representa un deterioro de la condición ambiental." : ""
    } La prueba no identifica la causa del cambio.`,
  };
}

export function lecturaMensual(m: Mineria, p: Parametro, unidad: string): Lectura {
  const xs = m.mes!;
  const claro = m.pMes !== null && m.pMes < ALFA;
  return {
    ...TECNICAS.kruskalWallis,
    metodo: `Cada barra promedia ese mes en los años de ${m.meses[0].anio} a ${m.meses[m.meses.length - 1].anio}${p.acumulado ? ", a partir del total mensual" : ""}. La prueba compara los doce meses y requiere tres años de cada uno. ${COBERTURA}`,
    resultado: `${extremos(xs, MESES, unidad)}${m.pMes === null ? "" : ` Prueba: ${valorP(m.pMes)}.`}`,
    interpretacion:
      m.pMes === null
        ? "El perfil es descriptivo: faltan años para comprobar si el comportamiento se repite."
        : claro
          ? `El valor depende de la época del año. El patrón se repite entre años, con los niveles más altos en ${MESES[xs.indexOf(Math.max(...xs))]} y los más bajos en ${MESES[xs.indexOf(Math.min(...xs))]}.`
          : "Las diferencias entre meses no se repiten de forma consistente de un año a otro, por lo que no se puede afirmar que exista una temporada definida.",
  };
}

export function lecturaSemanal(m: Mineria, unidad: string): Lectura {
  const xs = m.semana!;
  const claro = m.pSemana !== null && m.pSemana < ALFA;
  const relevante = 1 - Math.min(...xs) / Math.max(...xs) >= RELEVANTE;
  const finDeSemana = Math.min(xs[5], xs[6]) === Math.min(...xs);
  return {
    ...TECNICAS.friedman,
    metodo: `Cada barra promedia todos los lunes, martes y demás días entre el ${fechaTexto(m.desde!)} y el ${fechaTexto(m.hasta!)}. La prueba compara los siete días dentro de cada semana completa y requiere diez semanas.`,
    resultado: `${extremos(xs, DIAS_SEMANA, unidad)}${m.pSemana === null ? "" : ` Prueba: ${valorP(m.pSemana)}.`}`,
    interpretacion:
      m.pSemana === null
        ? "El perfil es descriptivo: faltan semanas completas para comprobar si el comportamiento se repite."
        : !claro
          ? "Las diferencias entre los días no son consistentes; no se identifica un ciclo semanal."
          : !relevante
            ? "El ciclo semanal existe, pero la diferencia entre los días es pequeña y tiene poco efecto práctico."
            : `Hay un ciclo semanal definido.${finDeSemana ? " El valor más bajo se presenta en fin de semana, lo que es compatible con una influencia de la actividad laboral y del tránsito." : ""}`,
  };
}

export function lecturaLluvia(m: Mineria): Lectura {
  const l = m.lluvia!;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const leve = Math.abs(cambio) < RELEVANTE;
  return {
    ...TECNICAS.mannWhitney,
    metodo: "Compara los días con lluvia y sin lluvia. Un día con lluvia registra 1 mm o más en la misma estación; solo se usan los días con ambas mediciones.",
    resultado: `${
      leve
        ? "La diferencia entre días con lluvia y sin lluvia es menor del 5 %"
        : `El promedio de los días con lluvia es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} que el de los días sin lluvia`
    } (${valorP(l.p)}).`,
    interpretacion:
      l.p >= ALFA || leve
        ? "La lluvia no muestra un efecto apreciable sobre la concentración en esta estación."
        : cambio < 0
          ? "La concentración es menor cuando llueve, lo que es compatible con el lavado de las partículas por la lluvia."
          : "La concentración es mayor cuando llueve. No es el efecto esperado de la lluvia, por lo que conviene revisar otras condiciones de esos días.",
  };
}

const medidaDiaria = (p: Parametro) => (p.exposicion ? `máximo de ${p.exposicion}` : "promedio de 24 horas");

export function lecturaExcedencias(m: Mineria, p: Parametro): Lectura {
  const { anios, racha } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const maximo = anios.reduce((x, a) => (a.dias > x.dias ? a : x), anios[0]);
  return {
    ...TECNICAS.rachas,
    metodo: `Cuenta los días con ${medidaDiaria(p)} superior a ${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad} (Resolución 2254 de 2017) y busca la secuencia más larga de días seguidos. Solo días con 18 horas válidas o más.`,
    resultado:
      dias === 0 || !racha
        ? `Ningún día superó el límite en ${plural(validos, "día medido", "días medidos")}.`
        : `${plural(dias, "día", "días")} sobre el límite de ${plural(validos, "día medido", "días medidos")}. Año con más días: ${maximo.anio} (${maximo.dias}). Secuencia más larga: ${plural(racha.dias, "día", "días")} desde el ${fechaTexto(racha.desde)}.`,
    interpretacion:
      dias === 0 || !racha
        ? "La estación cumplió el límite diario en todos los días medidos del periodo."
        : `El límite se superó en el ${(100 * dias / validos).toLocaleString("es-CO", { maximumFractionDigits: 1 })} % de los días medidos. ${
            racha.dias >= 3 ? "Hubo días seguidos sobre el límite, lo que corresponde a un episodio y no a un hecho aislado." : "Las excedencias fueron aisladas, sin episodios de tres o más días seguidos."
          }`,
  };
}

function ejemploIca(d: Dia, parametro: string): Lectura["ejemplo"] {
  const t = tramoIca(parametro, d.valor);
  const ica = calcularIca(parametro, d.valor);
  if (!t || ica === null) return undefined;
  return {
    texto: `${fechaTexto(d.fecha)}, con ${numero(d.valor)} µg/m³ (${t.c} al redondear): categoría ${categoriaIca(ica).nombre}.`,
    formula: `ICA_{aire} = \\frac{${t.ia} - ${t.ib}}{${t.ca} - ${t.cb}}\\,(${t.c} - ${t.cb}) + ${t.ib} \\approx ${ica}`,
  };
}

export function lecturaCalendario(dias: Dia[], parametro: string): Lectura {
  const nombres = dias.map((d) => categoriaIca(calcularIca(parametro, d.valor)!).nombre);
  const conteo = CATEGORIAS_ICA.map((c) => ({ ...c, n: nombres.filter((x) => x === c.nombre).length })).filter((c) => c.n > 0);
  const frecuente = conteo.reduce((x, c) => (c.n > x.n ? c : x), conteo[0]);
  const daninos = conteo.filter((c) => c.max > 100).reduce((s, c) => s + c.n, 0);
  return {
    ...TECNICAS.indiceAire,
    metodo: `Ubica el ${medidaDiaria(parametroDe("AIRE", parametro)!)} en su tramo de concentración, calcula el índice y le asigna la categoría de ese tramo, según la Resolución 2254 de 2017. Los días en gris no tienen dato válido.`,
    ejemplo: ejemploIca(dias[dias.length - 1], parametro),
    resultado: `${conteo.map((c) => `${c.nombre}: ${plural(c.n, "día", "días")}`).join(". ")}.`,
    interpretacion: `La condición más frecuente fue ${frecuente.nombre} (${porcentaje(frecuente.n / dias.length)} de los días). ${
      daninos ? `En ${plural(daninos, "día", "días")} el aire pudo afectar la salud, al menos de los grupos sensibles.` : "Ningún día alcanzó una categoría dañina para la salud."
    }`,
  };
}

export function lecturaDesviaciones(m: Mineria): Lectura {
  const ds = m.desviaciones;
  const encima = ds.filter((d) => d.cambio > 0).length;
  const mayor = ds.reduce((x, d) => (Math.abs(d.cambio) > Math.abs(x.cambio) ? d : x), ds[0]);
  return {
    ...TECNICAS.anomalia,
    metodo: `Compara cada mes con el promedio del mismo mes en los años anteriores, incluidos los previos al periodo, con un mínimo de ${ANIOS_HISTORICO} años. ${COBERTURA}`,
    resultado: `Meses por encima del promedio histórico: ${encima} de ${ds.length}. Mayor desviación: ${MESES[mayor.mes]} de ${mayor.anio} (${mayor.cambio < 0 ? "−" : "+"}${porcentaje(mayor.cambio)}).`,
    interpretacion:
      encima >= ds.length * 0.75
        ? "La mayoría de los meses estuvo por encima de lo habitual para su época."
        : encima <= ds.length * 0.25
          ? "La mayoría de los meses estuvo por debajo de lo habitual para su época."
          : "Los meses se reparten por encima y por debajo de lo habitual, sin un cambio general de nivel.",
  };
}

export function lecturaProporcion(m: Mineria): Lectura {
  const ultimo = m.proporcion[m.proporcion.length - 1];
  const primero = m.proporcion[0];
  return {
    ...TECNICAS.razon,
    metodo: "Divide los promedios de PM2.5 y PM10 de los días con ambas mediciones, con un mínimo de 90 días por año.",
    resultado: `En ${ultimo.anio}, el PM2.5 representó el ${numero(Math.round(ultimo.valor))} % del PM10.${primero.anio === ultimo.anio ? "" : ` En ${primero.anio} era el ${numero(Math.round(primero.valor))} %.`}`,
    interpretacion: `${
      ultimo.valor >= 60 ? "Predomina la fracción fina, asociada con procesos de combustión." : ultimo.valor <= 40 ? "Predomina la fracción gruesa, asociada con polvo y resuspensión." : "Las fracciones fina y gruesa tienen un peso similar."
    } La proporción orienta sobre el tipo de fuente, pero no la identifica.`,
  };
}

export function lecturaCategorias(m: Mineria): Lectura {
  const total = m.categorias.reduce((s, a) => s + a.cuentas.reduce((x, n) => x + n, 0), 0);
  const buenas = m.categorias.reduce((s, a) => s + a.cuentas[3] + a.cuentas[4], 0);
  const malas = m.categorias.reduce((s, a) => s + a.cuentas[0] + a.cuentas[1], 0);
  return {
    ...TECNICAS.categoriasAgua,
    metodo: "Calcula el ICA7 de cada muestra con siete variables medidas el mismo día y le asigna la categoría de la escala del IDEAM. Sin las siete variables no se calcula.",
    resultado: `${plural(buenas, "muestra", "muestras")} de ${total.toLocaleString("es-CO")} con ICA7 en categoría Buena o Aceptable y ${malas.toLocaleString("es-CO")} en Mala o Muy mala.`,
    interpretacion:
      buenas >= total / 2
        ? "El punto presenta con mayor frecuencia una condición favorable."
        : malas >= total / 2
          ? "El punto presenta con mayor frecuencia una condición desfavorable."
          : "El punto se mantiene con mayor frecuencia en condiciones intermedias o variables.",
  };
}

export function lecturaAtipicos(m: Mineria, p: Parametro, unidad: string): Lectura {
  if (p.acumulado)
    return {
      ...TECNICAS.maximos,
      metodo: `Lista los días con mayor precipitación registrada, en ${unidad}.`,
      resultado: m.atipicos.length ? `Máximo del periodo: ${numero(m.atipicos[0].valor)} ${unidad} el ${fechaTexto(m.atipicos[0].fecha)}.` : "",
      interpretacion: m.atipicos.length ? "Son los eventos de lluvia más intensos del periodo en un solo día." : "",
    };
  return {
    ...TECNICAS.puntajeZ,
    metodo: "Mide qué tan lejos está cada registro de la mediana. Se marca como atípico cuando z es 3,5 o más.",
    resultado:
      m.totalAtipicos === 0
        ? "No se detectaron valores atípicos."
        : `${plural(m.totalAtipicos, "valor atípico", "valores atípicos")} de ${m.dias.toLocaleString("es-CO")} registros.${m.totalAtipicos > m.atipicos.length ? ` Se listan los ${m.atipicos.length} más alejados.` : ""}`,
    interpretacion:
      m.totalAtipicos === 0
        ? "Los registros se mantienen dentro del comportamiento habitual del periodo."
        : "Un valor atípico puede ser un evento real o una falla de medición. Conviene verificarlo antes de usarlo en un informe.",
  };
}

export function lecturaComparacion(comparadas: Comparada[], estacionId: string): Lectura {
  const propia = comparadas.find((e) => e.estacionId === estacionId);
  const agrupadas = comparadas.some((e) => e.grupo !== null);
  const cuantas = GRUPOS_ESTACIONES.map((g, i) => `${g}: ${comparadas.filter((e) => e.grupo === i).length}`).reverse();
  return {
    ...TECNICAS.kMedias,
    metodo: `Reúne las estaciones en tres niveles según el valor de su último año del periodo. Prueba todas las divisiones posibles y toma la de menor variación dentro de los grupos. Si los valores difieren en más de 100 veces, agrupa su logaritmo. Requiere ${MINIMO_AGRUPAR} estaciones.`,
    resultado: agrupadas ? `Estaciones por nivel. ${cuantas.join(". ")}.` : `Hay ${plural(comparadas.length, "estación", "estaciones")} para comparar; no se forman grupos.`,
    interpretacion:
      agrupadas && propia?.grupo != null
        ? `La estación consultada pertenece al nivel ${GRUPOS_ESTACIONES[propia.grupo].toLowerCase()}. El nivel es relativo a las demás estaciones y no indica cumplimiento de la norma.`
        : agrupadas
          ? "El nivel es relativo a las demás estaciones y no indica cumplimiento de la norma."
          : "Las estaciones se muestran ordenadas de mayor a menor valor.",
  };
}
