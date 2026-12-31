import { partes, type Partes } from "@/lib/red-monitoreo-partes";
import type { Admisible, PuntoCarga, Repeticion, TramoCarga } from "@/lib/red-monitoreo-cargas";
import { medidoYPermitido } from "@/lib/red-monitoreo-rios";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, lista, plural, textoSinCalor } from "@/lib/red-monitoreo-formato";
import type { FilaMunicipio, Panorama, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { interpretarZonas, puntosPorVisitar, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";

/**
 * Lo que quiere decir cada cifra según lo elegido: vista, municipio, periodo, corriente o punto. Cada frase sale de los datos de la pantalla;
 * ninguna afirma quién causa la contaminación ni extiende una muestra a todo el año.
 */

const porciento = (parte: number) => `${Math.round(parte * 100)} %`;
const veces = (n: number) => numero(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

type Carga = { kg: number; admite: number | null; objetivo?: number | null; caudal: number; concentracion: number; menorQue: boolean };

/** Por qué la carga de un punto no se puede comparar con un límite. */
const sinObjetivo = (parametro: string) => `los actos administrativos de la CDMB registrados en el SIC no fijan un objetivo de calidad de ${parametro} para esta corriente.`;

export const sinLimite = ({ objetivo, concentracion }: Pick<Carga, "objetivo" | "concentracion">, parametro = "DBO5") =>
  typeof objetivo === "number"
    ? `Resultado del laboratorio: menor que ${numero(concentracion)} mg/L; objetivo de calidad: ${numero(objetivo)} mg/L. El límite del método no permite evaluar el cumplimiento.`
    : `Los actos administrativos de la CDMB registrados en el SIC no fijan un objetivo de calidad de ${parametro} para esta corriente. Por esta razón, no se calcula una carga máxima ni se evalúa el cumplimiento.`;

/** La carga de un punto frente a la que admite su objetivo de calidad. */
export function interpretarCarga(c: Carga, parametro = "DBO5"): Partes {
  const { kg, admite, objetivo, concentracion, menorQue } = c;
  const medida = `Carga de ${parametro}: ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día`;
  if (admite === null)
    return typeof objetivo === "number"
      ? partes(
          `${medida}. El laboratorio reporta menos de ${numero(concentracion)} mg/L y el objetivo de calidad es de ${numero(objetivo)} mg/L.`,
          "Por lo anterior, no es posible evaluar el cumplimiento, porque el método del laboratorio no mide valores tan bajos como el objetivo.",
          "En consecuencia, se requiere un método de laboratorio con un límite de cuantificación menor.",
        )
      : partes(
          `${medida}.`,
          `Por lo anterior, no es posible evaluar el cumplimiento: ${sinObjetivo(parametro)}`,
          "En consecuencia, se recomienda mantener la medición como línea base de comparación.",
        );
  if (kg > admite)
    return partes(
      `${medida}, frente a una máxima de ${kilos(admite)} kg/día. Con el caudal de la muestra, el exceso es de ${kilos(kg - admite)} kg/día, el ${porciento((kg - admite) / kg)} de la carga medida.`,
      `Por lo anterior, el punto no cumple su carga máxima: ${kg / admite >= 1.1 ? `la carga equivale a ${veces(kg / admite)} veces ese valor` : "la diferencia es menor del 10 %"}.`,
      "En consecuencia, se recomienda verificar los vertimientos aguas arriba del punto y repetir la medición con caudal.",
    );
  return partes(
    menorQue ? `${medida}, porque la concentración está por debajo de lo que mide el laboratorio. La máxima es de ${kilos(admite)} kg/día.` : `${medida}, el ${porciento(kg / admite)} de la máxima permitida, que es de ${kilos(admite)} kg/día.`,
    menorQue ? "Por lo anterior, el punto cumple su carga máxima." : kilos(admite - kg) === "0" ? "Por lo anterior, el punto cumple su objetivo de calidad, pero la carga está en el límite de la máxima permitida." : `Por lo anterior, el punto cumple su objetivo de calidad, con un margen de ${kilos(admite - kg)} kg/día para el caudal de la muestra.`,
    "En consecuencia, no se requiere reducir la carga; se recomienda repetir la medición en época seca, cuando el caudal es menor.",
  );
}

/** Un punto o una estación que se toca en el mapa. */
export function interpretarPunto(p: PuntoPanorama, enCarga: boolean, periodo: boolean): Partes {
  if (enCarga && p.carga) {
    const { caudal, concentracion, kg, menorQue, fecha } = p.carga;
    const menor = menorQue ? "menos de " : "";
    const carga = interpretarCarga(p.carga);
    return { ...carga, resultado: `Muestra del ${fechaTexto(fecha)}: caudal de ${numero(caudal)} L/s y DBO5 de ${menor}${numero(concentracion)} mg/L (${numero(caudal)} × ${numero(concentracion)} × 0,0864 = ${menor}${kilos(kg)} kg/día). ${carga.resultado}` };
  }
  if (p.red === "AIRE") {
    const alto = p.medido > 37;
    return partes(
      `Concentración de PM2.5: ${numero(Math.round(p.medido * 10) / 10)} µg/m³ (${periodo ? "valor central, o mediana, del periodo" : `medición del ${fechaTexto(p.fecha)}`}). Índice de calidad del aire (ICA): ${p.valor}, categoría ${p.categoria.nombre.toLowerCase()}.`,
      `Por lo anterior, la concentración es ${alto ? "superior" : "inferior o igual"} al nivel máximo permisible diario de 37 µg/m³.`,
      alto ? "En consecuencia, se recomienda revisar los días medidos en esa estación y atender a la población sensible." : "En consecuencia, no se requiere una medida; se recomienda mantener el seguimiento diario.",
    );
  }
  if (p.valor === "–")
    return partes("Datos insuficientes en el periodo para calcular el ICA7 del punto.", "Por lo anterior, no es posible calificar la calidad del agua en este punto.", "En consecuencia, se recomienda medir en el próximo muestreo todas las variables del índice.");
  const categoria = p.categoria.nombre.toLowerCase();
  return partes(
    `ICA7 del punto: ${p.valor} (valor central de las muestras), en una escala de 0 (muy mala) a 1 (buena). Muestra más reciente: ${fechaTexto(p.fecha)}.`,
    `Por lo anterior, la calidad del agua en este punto es ${categoria}.`,
    categoria.includes("mala") ? "En consecuencia, se recomienda priorizar la visita y revisar las variables que más afectan el índice." : categoria === "regular" ? "En consecuencia, se recomienda revisar las variables que afectan el índice y mantener el seguimiento." : "En consecuencia, se recomienda mantener el muestreo.",
  );
}

/** La lectura de cada vista de Panorama para la jurisdicción o el municipio elegido. Null donde la arma la pantalla o no hay nada que decir. */
export function interpretar(p: Panorama, f: FilaMunicipio): Record<ClaveVista, Partes | null> {
  const total = f.municipio === "";
  const lugar = f.municipio || "la jurisdicción";
  const propios = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (total ? x.municipio : x.municipio === f.municipio));
  return {
    // Las cifras ya están en el panel; lo que significan, en «Situación por tema».
    relieve: null,
    zonas: interpretarZonas(zonasPorVisitar(puntosPorVisitar(p.puntos, p.prioridades)).filter((z) => total || z.puntos.some((x) => x.municipio === f.municipio)), lugar, propios(p.prioridades).length),
    agua: agua(f, lugar, propios(p.prioridades)[0]),
    // Depende del año que se elija para comparar: la arma la pantalla.
    avance: null,
    carga: cargaDe(f, lugar, propios(p.puntos)),
    // Depende de la distancia y del permiso para ver concesiones: también la arma la pantalla.
    caudal: null,
    lluvia: lluvia(p, f, lugar, total),
    incendios: incendios(p, f, lugar, total),
    territorio: territorio(f, lugar),
  };
}

function territorio(f: FilaMunicipio, lugar: string): Partes {
  if (!f.conservacion) return partes(`Sin superficie de páramo ni de áreas protegidas en ${lugar}.`, "Por lo anterior, este lugar no aporta superficie de conservación a la jurisdicción.", "En consecuencia, no se requiere seguimiento en este tema.");
  const doble = f.paramo + f.protegida - f.conservacion;
  return partes(
    `${numero(f.conservacion)} hectáreas de ${lugar} son páramo o área protegida, ${f.conservacion / f.hectareas < 0.005 ? "menos del 1 %" : `el ${porciento(f.conservacion / f.hectareas)}`} del territorio.${doble > 0 ? ` De ellas, ${numero(doble)} son a la vez páramo y área protegida y se contabilizan una sola vez.` : ""}`,
    "Por lo anterior, esa es la superficie cuya protección incide en el agua y en la biodiversidad.",
    "En consecuencia, se recomienda revisar en esa superficie los usos del suelo y los trámites que se radiquen.",
  );
}

function agua(f: FilaMunicipio, lugar: string, peor: Panorama["prioridades"][number] | undefined): Partes {
  const sinDatos = "En consecuencia, se requiere ampliar el periodo consultado o programar el muestreo.";
  if (!f.agua) return partes(`Sin resultados de ICA7 en ${lugar} para el periodo.`, "Por lo anterior, no es posible evaluar la calidad del agua.", sinDatos);
  const indice = `ICA7 de ${lugar}: ${textoIca7(f.agua.mediana)} (valor central), categoría ${f.agua.categoria.nombre.toLowerCase()}.`;
  if (!f.agua.evaluados) return partes(indice, "Por lo anterior, la calidad del agua se describe con el índice, pero no se evalúa su cumplimiento, porque las corrientes muestreadas no tienen objetivo de calidad registrado.", "En consecuencia, se recomienda mantener el muestreo para disponer de una línea base.");
  const { cumplen, evaluados } = f.agua;
  const fallan = evaluados - cumplen;
  /** Hacia abajo, como en el panel: 99,6 % no se muestra como 100 %. */
  const parte = (n: number, de: number) => `${Math.floor((n / de) * 100)} %`;
  const critico = peor && peor.cumplen < peor.evaluados ? peor : undefined;
  const detalle = critico?.peor ? ` Parámetro crítico: ${critico.peor.parametro}, ${medidoYPermitido(numero(critico.peor.valor), critico.peor.unidad, critico.peor.objetivo)}.${critico.peor.cuando ? ` ${critico.peor.cuando}.` : ""}` : "";
  if (!fallan) return partes(`Los ${numero(evaluados)} análisis de laboratorio y de campo de ${lugar} cumplen su objetivo de calidad.`, "Por lo anterior, el agua cumple los objetivos de calidad evaluados, en las fechas de muestreo.", "En consecuencia, no se requiere una medida de reducción; se recomienda mantener el muestreo.");
  return partes(
    `${numero(cumplen)} de ${numero(evaluados)} análisis de laboratorio y de campo cumplen su objetivo de calidad (${parte(cumplen, evaluados)}); ${numero(fallan)} no lo cumplen.${critico ? ` El punto de menor cumplimiento es ${critico.codigo} (${critico.corriente}), con ${numero(critico.cumplen)} de ${numero(critico.evaluados)} análisis (${parte(critico.cumplen, critico.evaluados)}).${detalle}` : ""}`,
    `Por lo anterior, el agua de ${lugar} no cumple todos sus objetivos de calidad${critico ? `, y ${critico.codigo} es el punto más crítico` : ""}.`,
    critico ? `En consecuencia, se recomienda verificar primero ${critico.codigo}${critico.peor ? ` y establecer en campo por qué no cumple en ${critico.peor.parametro.startsWith("pH") ? critico.peor.parametro : `${critico.peor.parametro[0].toLowerCase()}${critico.peor.parametro.slice(1)}`}` : ""}.` : "En consecuencia, se recomienda revisar en la tabla los puntos que no cumplen.",
  );
}

function cargaDe(f: FilaMunicipio, lugar: string, puntos: PuntoPanorama[]): Partes {
  if (!f.carga) return partes(`Sin muestras con caudal y DBO5 en ${lugar} para el periodo.`, "Por lo anterior, no es posible calcular la carga contaminante, que requiere la medición del caudal.", "En consecuencia, se recomienda medir el caudal en cada muestreo.");
  const { mayor, pasan, evaluados } = f.carga;
  const medida = `La mayor carga de DBO5 en ${lugar} es de ${mayor.menorQue ? "menos de " : ""}${kilos(mayor.kg)} kg/día, en ${mayor.codigo} (${mayor.corriente}), muestra del ${fechaTexto(mayor.fecha)}${mayor.admite === null && evaluados ? "; ese punto no tiene objetivo de calidad con el cual comparar" : ""}.`;
  if (!evaluados)
    return partes(medida, "Por lo anterior, esta cifra indica cuánto transporta la corriente, pero no permite evaluar el cumplimiento, porque los actos administrativos de la CDMB registrados en el SIC no fijan un objetivo de calidad de DBO5.", "En consecuencia, se recomienda mantener la medición como línea base de comparación.");
  if (!pasan)
    return partes(
      `De ${plural(evaluados, "punto evaluado", "puntos evaluados")}, ninguno supera su carga máxima de DBO5. ${medida}`,
      "Por lo anterior, el agua cumple el objetivo de calidad en materia orgánica, con el caudal del día de la muestra.",
      "En consecuencia, no se requiere reducir la carga; se recomienda repetir la medición en época seca, cuando el caudal es menor.",
    );
  const peor = puntos.flatMap((x) => (x.carga && x.carga.admite !== null && x.carga.kg > x.carga.admite ? [{ ...x.carga, codigo: x.codigo, sobra: x.carga.kg - x.carga.admite }] : [])).sort((a, b) => b.sobra - a.sobra)[0];
  return partes(
    `De ${plural(evaluados, "punto evaluado", "puntos evaluados")}, ${pasan} ${pasan === 1 ? "supera" : "superan"} su carga máxima de DBO5. El mayor exceso está en ${peor.codigo} (${peor.corriente}): ${kilos(peor.kg)} kg/día frente a una máxima de ${kilos(peor.admite!)}, es decir, ${kilos(peor.sobra)} kg/día de más (${porciento(peor.sobra / peor.kg)} de la carga medida). Muestra del ${fechaTexto(peor.fecha)}.`,
    `Por lo anterior, en ${pasan === 1 ? "ese punto" : "esos puntos"} la corriente transporta más materia orgánica de la que admite su objetivo de calidad.`,
    `En consecuencia, se recomienda verificar primero los vertimientos aguas arriba de ${peor.codigo} y repetir la medición con caudal.`,
  );
}

function lluvia(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): Partes {
  if (!f.lluvia || !p.rangoLluvia)
    return partes(
      p.lluviaPedida ? "La NASA no respondió la consulta de lluvia." : "El periodo no incluye ningún mes completo del satélite.",
      `Por lo anterior, no es posible comparar la lluvia de ${lugar} con lo normal.`,
      p.lluviaPedida ? "En consecuencia, se recomienda repetir la consulta más tarde." : "En consecuencia, se recomienda elegir un periodo con meses completos.",
    );
  const cambio = f.lluvia.mm / f.lluvia.normal - 1;
  const orden = p.municipios.flatMap((x) => (x.lluvia ? [{ m: x.municipio, c: x.lluvia.mm / x.lluvia.normal - 1 }] : [])).sort((a, b) => a.c - b.c);
  const estado = cambio < -0.2 ? "deficit" : cambio > 0.2 ? "exceso" : "normal";
  return partes(
    `La precipitación en ${lugar} fue ${cambio < 0 ? "inferior" : "superior"} en ${porciento(Math.abs(cambio))} a la normal climatológica (promedio 1991-2020).${total && orden.length > 1 ? ` El municipio con la precipitación más baja frente a su normal es ${orden[0].m}; el de la más alta, ${orden.at(-1)!.m}.` : ""}`,
    {
      deficit: "Por lo anterior, hay una condición de déficit, que por lo general reduce el caudal y la capacidad de dilución de los vertimientos.",
      exceso: "Por lo anterior, hay una condición de exceso, que por lo general aumenta el caudal y el arrastre de sedimentos.",
      normal: "Por lo anterior, la condición es normal, porque la diferencia no supera el 20 %.",
    }[estado],
    {
      deficit: "En consecuencia, se recomienda verificar el caudal con los aforos del periodo y revisar las captaciones.",
      exceso: "En consecuencia, se recomienda verificar con los aforos del periodo el caudal y los sólidos suspendidos.",
      normal: "En consecuencia, no se requiere una medida adicional; se recomienda mantener el seguimiento.",
    }[estado],
  );
}

function incendios(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): Partes {
  if (f.incendios === null || !p.rangoIncendios) return partes(textoSinCalor(p.periodo?.desde, p.calor), "Por lo anterior, no hay información satelital de posibles incendios para el periodo.", "En consecuencia, se recomienda elegir un periodo cubierto por el archivo.");
  if (!f.incendios) return partes(`Sin detecciones de puntos de calor en ${lugar} durante el periodo.`, "Por lo anterior, no hay registro satelital de posibles incendios en ese lapso.", "En consecuencia, se recomienda mantener el seguimiento, porque un incendio pequeño o cubierto por nubes puede no ser detectado.");
  const orden = [...p.municipios].sort((a, b) => b.incendios! - a.incendios!);
  const primero = total || orden[0].municipio === f.municipio;
  return partes(
    total
      ? `${plural(f.incendios, "punto de calor", "puntos de calor")} en la jurisdicción. ${orden[0].municipio} es el municipio con más detecciones, con el ${porciento(orden[0].incendios! / f.incendios)}.`
      : `${plural(f.incendios, "punto de calor", "puntos de calor")} en ${f.municipio}, el ${porciento(f.incendios / p.focos.length)} de la jurisdicción${orden[0].municipio === f.municipio ? ", la participación más alta entre los municipios" : ""}.`,
    `Por lo anterior, ${primero ? `en ${total ? orden[0].municipio : f.municipio} se registran más posibles incendios que en el resto` : "el municipio registra posibles incendios"}. Un punto de calor no está confirmado: un mismo evento puede registrar varios puntos.`,
    `En consecuencia, se recomienda verificar en campo las detecciones y reforzar la prevención en ${total ? orden[0].municipio : f.municipio}.`,
  );
}

/** Los puntos con objetivo, de menor a mayor cumplimiento. */
export function interpretarCumplimiento(evaluados: Panorama["prioridades"]): Partes {
  const completos = evaluados.filter((x) => x.cumplen === x.evaluados).length;
  const [primero] = evaluados;
  const fallan = evaluados.length - completos;
  const critico = primero.peor ? ` Parámetro crítico: ${primero.peor.parametro}, ${medidoYPermitido(numero(primero.peor.valor), primero.peor.unidad, primero.peor.objetivo)}.${primero.peor.cuando ? ` ${primero.peor.cuando}.` : ""}` : "";
  return partes(
    fallan
      ? `${completos ? `De ${plural(evaluados.length, "punto evaluado", "puntos evaluados")}, ${completos} ${completos === 1 ? "cumple" : "cumplen"} todos sus objetivos de calidad.` : evaluados.length === 1 ? `El punto evaluado, ${primero.codigo} (${primero.corriente}), no cumple todos sus objetivos de calidad: cumple ${numero(primero.cumplen)} de ${numero(primero.evaluados)} análisis.` : `Ninguno de los ${evaluados.length} puntos evaluados cumple todos sus objetivos de calidad.`}${evaluados.length === 1 ? "" : ` El de menor cumplimiento es ${primero.codigo} (${primero.corriente}), con ${numero(primero.cumplen)} de ${numero(primero.evaluados)} análisis.`}${critico}`
      : evaluados.length === 1 ? `El punto evaluado, ${primero.codigo} (${primero.corriente}), cumple todos sus objetivos de calidad.` : `Los ${evaluados.length} puntos evaluados cumplen todos sus objetivos de calidad.`,
    fallan ? `Por lo anterior, ${evaluados.length === 1 ? "el punto tiene" : !completos ? "todos los puntos evaluados tienen" : fallan === 1 ? "un punto tiene" : `${fallan} puntos tienen`} al menos un análisis por fuera de su objetivo.` : "Por lo anterior, el agua cumple los objetivos de calidad en las fechas de muestreo.",
    fallan ? `En consecuencia, se recomienda visitar primero ${primero.codigo} y verificar los parámetros de la tabla.` : "En consecuencia, se recomienda mantener el muestreo.",
  );
}

/** La última medición de cada punto del lugar. */
export function interpretarUltima(lugar: string, puntos: PuntoPanorama[]): Partes {
  const aire = puntos.filter((p) => p.red === "AIRE").length;
  const agua = puntos.length - aire;
  const fechas = puntos.map((p) => p.fecha).sort();
  const desfavorables = puntos.filter((p) => (p.red === "AIRE" ? Number(p.valor) > 100 : p.categoria.nombre.toLowerCase().includes("mala")));
  return partes(
    `${plural(puntos.length, "punto", "puntos")} con medición en ${lugar}${aire && agua ? `: ${aire} de aire y ${agua} de agua` : aire ? ", de aire" : ", de agua"}, ${fechas[0] === fechas.at(-1) ? `el ${fechaTexto(fechas[0])}` : `entre el ${fechaTexto(fechas[0])} y el ${fechaTexto(fechas.at(-1)!)}`}. ${puntos.length === 1 ? `${desfavorables.length ? "Está" : "No está"} en categoría desfavorable` : desfavorables.length ? `${desfavorables.length} en categoría desfavorable` : "Ninguno está en categoría desfavorable"} (ICA del aire mayor de 100 o calidad del agua mala o muy mala).`,
    desfavorables.length ? `Por lo anterior, ${desfavorables.length === 1 ? "ese punto presenta" : "esos puntos presentan"} una condición desfavorable en su última medición.` : "Por lo anterior, ningún punto presentó una condición desfavorable en su última medición.",
    `En consecuencia, se recomienda ${desfavorables.length ? "priorizar la verificación de esos puntos" : "mantener el seguimiento"}; cada cifra corresponde a su fecha y no a todo el año.`,
  );
}

/** El estado de los 13 municipios, en una lectura. */
export function interpretarEstado(municipios: FilaMunicipio[]): Partes {
  const agua = municipios.flatMap((f) => (f.agua?.evaluados ? [{ m: f.municipio, c: f.agua.cumplen / f.agua.evaluados }] : [])).sort((a, b) => a.c - b.c)[0];
  const carga = municipios.filter((f) => f.carga?.pasan).map((f) => f.municipio);
  const calor = municipios.filter((f) => f.incendios).sort((a, b) => b.incendios! - a.incendios!)[0];
  return partes(
    [
      agua ? `El cumplimiento de objetivos de calidad más bajo es el de ${agua.m} (${Math.floor(agua.c * 100)} %).` : "Ningún municipio tiene análisis con objetivo de calidad en el periodo.",
      carga.length ? `Municipios con puntos por encima de su carga máxima: ${lista(carga)}.` : "Ningún municipio tiene puntos por encima de su carga máxima.",
      calor ? `El municipio con más puntos de calor es ${calor.municipio} (${numero(calor.incendios!)}).` : "",
    ].filter(Boolean).join(" "),
    `Por lo anterior, ${[...new Set([agua?.m, ...carga, calor?.municipio].filter((x): x is string => Boolean(x)))].length ? "esos municipios son los que primero requieren atención en agua o en prevención de incendios" : "no hay municipios que requieran atención prioritaria con estos datos"}.`,
    "En consecuencia, se recomienda abrir la ficha de cada uno y revisar sus análisis antes de programar las visitas.",
  );
}

/** La corriente elegida en Carga contaminante: cuánto transporta, dónde aumenta y qué puntos pasan su máximo. */
export function interpretarCorriente({ nombre, parametro, puntos, mayor, comparables, admisibles, peor, repetido }: { nombre: string; parametro: string; puntos: PuntoCarga[]; mayor: TramoCarga | null; comparables: number; admisibles: Admisible[]; peor: Admisible | null; repetido: Repeticion | null }): Partes {
  const final = puntos.at(-1)!;
  const cumplen = admisibles.filter((x) => x.exceso <= 0).length;
  const recurrente = repetido && repetido.veces / repetido.campanas > 0.5;
  return partes(
    [
      `Carga de ${parametro} en ${final.codigo}, el punto con caudal más aguas abajo de ${nombre}: ${final.menorQue ? "menos de " : ""}${kilos(final.carga)} kg/día, muestra del ${fechaTexto(final.fecha)}.`,
      mayor ? `El mayor incremento está entre ${mayor.de.codigo} y ${mayor.a.codigo}: de ${mayor.de.menorQue ? "menos de " : ""}${kilos(mayor.de.carga)} a ${kilos(mayor.a.carga)} kg/día.` : "",
      peor ? `De ${plural(admisibles.length, "punto evaluado", "puntos evaluados")}, ${cumplen} ${cumplen === 1 ? "cumple" : "cumplen"} su carga máxima. El mayor exceso está en ${peor.codigo}: ${kilos(peor.exceso)} kg/día, el ${porciento(peor.exceso / peor.carga)} de la carga medida, frente a un objetivo de ${numero(peor.objetivo)} mg/L.` : admisibles.length ? "Todos los puntos evaluados cumplen su carga máxima." : "",
    ].filter(Boolean).join(" "),
    mayor
      ? `Por lo anterior, entre ${mayor.de.codigo} y ${mayor.a.codigo} la corriente recibe carga, lo que es compatible con vertimientos o afluentes en ese tramo.${recurrente ? ` Ese tramo fue el de mayor incremento en ${repetido.veces} de ${repetido.campanas} campañas.` : repetido ? " El tramo de mayor incremento varía entre campañas." : ""}`
      : comparables
        ? "Por lo anterior, no se observa un incremento de carga entre los puntos comparables."
        : "Por lo anterior, las muestras son de días distintos: permiten conocer la carga de cada punto, pero no el tramo donde aumenta.",
    mayor
      ? `En consecuencia, se recomienda verificar primero los vertimientos y afluentes entre ${mayor.de.codigo} y ${mayor.a.codigo}.`
      : peor
        ? `En consecuencia, se recomienda verificar los vertimientos aguas arriba de ${peor.codigo}.`
        : comparables
          ? "En consecuencia, se recomienda mantener el muestreo con caudal."
          : "En consecuencia, se recomienda muestrear los puntos de la corriente en la misma campaña.",
  );
}
