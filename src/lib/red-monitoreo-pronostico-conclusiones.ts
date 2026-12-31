import { calcularIca, categoriaIca, type Parametro } from "@/lib/red-monitoreo";
import { pearson } from "@/lib/red-monitoreo-asociacion";
import { enFrase, lapso, nombreCorto, type Tono } from "@/lib/red-monitoreo-comentarios";
import { media, MESES, numero, rangos } from "@/lib/red-monitoreo-estadistica";
import { decimales, fechaTexto, lista, plural, porcentaje } from "@/lib/red-monitoreo-formato";
import { esConfiable, MEJORA_MINIMA, MESES_COMPROBADOS, type Comprobacion } from "@/lib/red-monitoreo-pronostico";
import type { EstacionPronostico } from "@/lib/red-monitoreo-pronostico-datos";

/**
 * Conclusión de un resultado del pronóstico: reglas fijas sobre las cifras de la misma pantalla. Se lee en tres partes:
 * `sintesis` y `apoyo` son el resultado; `significado`, lo que implica, y `seguimiento`, lo que corresponde hacer.
 */
export type Conclusion = { tono: Tono; sintesis: string; apoyo: string; significado: string; seguimiento: string };

const sigue = (significado: string, seguimiento: string) => ({ significado: `Por lo anterior, ${significado}`, seguimiento: `En consecuencia, ${seguimiento}` });

const diaMes = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", timeZone: "UTC" });
const mesAnio = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;
const mesDe = (f: string) => MESES[Number(f.slice(5, 7)) - 1];
const categoria = (p: Parametro, valor: number) => categoriaIca(calcularIca(p.codigo, valor)!).nombre;
/** «PM2.5», «ozono». */
const contaminante = (p: Parametro) => enFrase(p).split(",")[0];
/** «26 a 31 %», o una sola cifra si las dos se ven iguales. */
const tramo = (xs: number[], texto: (n: number) => string) => {
  const [a, b] = [texto(Math.min(...xs)), texto(Math.max(...xs))];
  return a === b ? a : `${a.replace(/ %$/, "")} a ${b}`;
};
export const probabilidad = (r: number) => (r < 0.01 ? "menor del 1 %" : porcentaje(r));
/** Una diferencia menor con lo usual del mes no se señala. */
const SIMILAR = 0.05;

/** Categorías de menor a mayor concentración: «Aceptable», o «entre Buena y Aceptable». */
function categorias(p: Parametro, valores: number[]): string {
  const [a, b] = [categoria(p, Math.min(...valores)), categoria(p, Math.max(...valores))];
  return a === b ? a : `entre ${a} y ${b}`;
}

const diasDe = (estaciones: EstacionPronostico[]) => estaciones.flatMap((e) => e.estimados.map((d) => ({ ...d, estacion: nombreCorto(e.estacion) })));
const mayorDe = (estaciones: EstacionPronostico[]) => diasDe(estaciones).reduce((x, d) => (d.valor > x.valor ? d : x));

/** El resultado principal: si en los días publicados se supera la norma en alguna estación. */
export function conclusionRed(estaciones: EstacionPronostico[], p: Parametro): Conclusion {
  const dias = diasDe(estaciones);
  const fechas = dias.map((d) => d.fecha).sort();
  const limite = p.limite!.valor;
  const sobre = dias.filter((d) => d.valor > limite);
  const cuando = fechas[0] === fechas[fechas.length - 1] ? `El ${diaMes(fechas[0])}` : `Del ${lapso({ desde: fechas[0], hasta: fechas[fechas.length - 1] })}`;
  const ica = `El ICA del aire estimado es ${categorias(p, dias.map((d) => d.valor))}`;
  const altos = desempenoAltos(estaciones);
  // Si el modelo subestima los días altos, el valor real puede ser mayor que el estimado.
  const reserva = altos ? " Como el modelo ha subestimado los días de mayor concentración, el valor real puede ser superior." : "";
  return sobre.length
    ? { tono: "alerta", ...sigue(`se prevén condiciones por encima de la norma diaria de calidad del aire.${reserva}`, "se recomienda activar las medidas de prevención y de aviso, y verificarlas con la medición de cada estación."), sintesis: `${cuando}, la estimación central del ${contaminante(p)} supera el nivel máximo permisible de ${numero(limite)} ${p.unidad} en ${lista([...new Set(sobre.map((d) => d.estacion))])}.`, apoyo: `${ica}.${altos}` }
    : { tono: "bien", ...sigue(`no se prevé un incumplimiento de la norma diaria en esos días.${reserva}`, "no se requiere una medida preventiva; se recomienda verificar con la medición de cada estación."), sintesis: `${cuando}, la estimación central del ${contaminante(p)} está por debajo del nivel máximo permisible de ${numero(limite)} ${p.unidad} en ${estaciones.length === 1 ? nombreCorto(estaciones[0].estacion) : "todas las estaciones"}.`, apoyo: `${ica} en ${estaciones.length === 1 ? nombreCorto(estaciones[0].estacion) : `las ${estaciones.length} estaciones`}.${altos}` };
}

/** Lo que falla el modelo en los días que importan: el 10 % de días comprobados con mayor concentración. */
function desempenoAltos(estaciones: EstacionPronostico[]): string {
  const dias = estaciones.flatMap((e) => e.comprobaciones[0]?.porDia ?? []);
  if (dias.length < 30) return "";
  const altos = [...dias].sort((a, b) => b.medido - a.medido).slice(0, Math.ceil(dias.length / 10));
  const sesgo = desvio(altos);
  return sesgo <= -DESVIO_CLARO ? ` En la comprobación, los días de mayor concentración se estimaron ${porcentaje(sesgo)} por debajo de lo medido.` : "";
}

export type Eslabon = { titulo: string; cifra: string; texto: string };

/** De dónde sale la conclusión, en orden: incendios recientes, su efecto en la concentración y la comparación con la norma. */
export function razones(estaciones: EstacionPronostico[], p: Parametro, hoy: string, recientes: [number, number] | null, delMes: number | null): Eslabon[] {
  const mes = mesDe(hoy);
  const total = recientes ? recientes[0] + recientes[1] : null;
  const veces = total !== null && delMes ? total / delMes : null;
  const diferencias = estaciones.flatMap((e) => (e.habitual && e.estimados[0].fecha === hoy ? [e.estimados[0].valor / e.habitual.mediana - 1] : []));
  const [menor, mayor] = [Math.min(...diferencias), Math.max(...diferencias)];
  const alto = mayorDe(estaciones);
  const limite = p.limite!.valor;
  return [
    ...(total === null
      ? []
      : [
          {
            titulo: "Puntos de calor en la región",
            cifra: `${total.toLocaleString("es-CO")} en cinco días`,
            texto: `Son posibles incendios que detectó el satélite a 300 km o menos de la jurisdicción${veces === null ? "" : `. En ${mes}, la cifra usual en cinco días es de ${numero(Math.round(delMes!))}; ${veces >= 1.2 ? `la cifra actual equivale a ${decimales(veces, 1)} veces ese valor` : veces <= 0.8 ? "la cifra actual es inferior a la usual" : "la cifra actual es similar"}`}.`,
          },
        ]),
    ...(diferencias.length === 0
      ? []
      : [
          {
            titulo: `${contaminante(p).replace(/^o/, "O")} estimado para hoy`,
            cifra: menor > SIMILAR ? `${tramo(diferencias, porcentaje)} más que lo usual` : mayor < -SIMILAR ? `${tramo(diferencias.map(Math.abs), porcentaje)} menos que lo usual` : "Similar a lo usual",
            texto: `Frente a un día de ${mes} en ${diferencias.length === 1 ? "la misma estación" : "cada estación"}.${veces !== null && veces >= 1.2 && menor > SIMILAR ? " La estimación aumenta con el número de puntos de calor en la región." : ""}`,
          },
        ]),
    { titulo: "Valor más alto y norma", cifra: `${numero(alto.valor)} de ${numero(limite)} ${p.unidad}`, texto: `Es el ${porcentaje(alto.valor / limite)} del nivel máximo permisible. Se estima en ${alto.estacion} el ${diaMes(alto.fecha)}.` },
  ];
}

/** Lo que resulta para una estación: si supera la norma, su categoría, el valor de hoy frente a lo usual y si cambia en los días siguientes. */
export function conclusionEstacion(e: EstacionPronostico, p: Parametro, hoy: string): Conclusion {
  const [primero, ultimo] = [e.estimados[0], e.estimados[e.estimados.length - 1]];
  const sobre = e.estimados.filter((d) => d.valor > p.limite!.valor);
  const n = e.estimados.length;
  const cambio = ultimo.valor - primero.valor;
  // Un cambio menor que el error del modelo no se presenta como tendencia.
  const cambia = Math.abs(cambio) > Math.max(...e.comprobaciones.filter(esConfiable).map((c) => c.error));
  const h = primero.fecha === hoy ? e.habitual : null;
  const diferencia = h ? primero.valor / h.mediana - 1 : 0;
  return {
    tono: sobre.length ? "alerta" : "bien",
    sintesis: sobre.length ? `Superaría el nivel máximo permisible el ${lista(sobre.map((d) => diaMes(d.fecha)))}.` : `Categoría estimada: ${categorias(p, e.estimados.map((d) => d.valor))} ${n === 1 ? `el ${diaMes(primero.fecha)}` : `los ${n} días`}, sin superar la norma.`,
    apoyo: [
      !h ? "" : Math.abs(diferencia) < SIMILAR ? `La estimación de hoy es similar a la de un día usual de ${mesDe(hoy)} (${numero(h.mediana)} ${p.unidad}).` : `La estimación de hoy es ${porcentaje(diferencia)} ${diferencia > 0 ? "superior" : "inferior"} a la de un día usual de ${mesDe(hoy)} (${numero(h.mediana)} ${p.unidad}).`,
      cambia ? `La concentración estimada ${cambio > 0 ? "aumenta" : "disminuye"} hacia el ${diaMes(ultimo.fecha)}.` : "",
    ].filter(Boolean).join(" "),
    ...(sobre.length
      ? sigue("en esta estación se prevé una condición por encima de la norma.", "se recomienda vigilar la medición de esos días.")
      : sigue("en esta estación no se prevé un incumplimiento de la norma.", "se recomienda mantener el seguimiento de la medición.")),
  };
}

type Mes = { mes: string; medido: number; estimado: number };
/** Diferencia media de lo estimado frente a lo medido, como proporción. */
const desvio = (xs: { medido: number; estimado: number }[]) => media(xs.map((x) => x.estimado)) / media(xs.map((x) => x.medido)) - 1;
const masLejano = <T extends { medido: number; estimado: number }>(xs: T[]) => xs.reduce((x, d) => (Math.abs(d.medido - d.estimado) > Math.abs(x.medido - x.estimado) ? d : x));
const DESVIO_CLARO = 0.1;

/** Los datos de la estimación, encima de los resultados: rótulo y valor. */
export function datosEstimacion(estaciones: EstacionPronostico[], p: Parametro, ultimaMedicion: string | null): [string, string][] {
  const errores = estaciones.flatMap((e) => e.comprobaciones.filter(esConfiable).map((c) => c.error));
  return [
    ["Resultado", "Estimación estadística"],
    ...(ultimaMedicion ? [["Última medición", fechaTexto(ultimaMedicion)] as [string, string]] : []),
    ...(errores.length ? [["Error medio", `±${tramo(errores, (n) => decimales(n, 1))} ${p.unidad}`] as [string, string]] : []),
  ];
}

/** Cuánto se equivoca el pronóstico, si ese error cambia la conclusión y dónde falla más. */
export function conclusionConfiabilidad(estaciones: EstacionPronostico[], meses: Mes[], p: Parametro): Conclusion | null {
  const publicadas = estaciones.flatMap((e) => e.comprobaciones.flatMap((c, k) => (esConfiable(c) ? [{ k, error: c.error }] : [])));
  if (!publicadas.length) return null;
  const error = (x: number) => tramo(publicadas.filter((c) => c.k === x).map((c) => c.error), (n) => decimales(n, 1));
  const [antes, despues] = [Math.min(...publicadas.map((c) => c.k)), Math.max(...publicadas.map((c) => c.k))];
  const margen = p.limite!.valor - mayorDe(estaciones.filter((e) => e.estimados.length)).valor;
  const mayorError = Math.max(...publicadas.map((c) => c.error));
  const altos = [...meses].sort((a, b) => b.medido - a.medido).slice(0, Math.round(meses.length / 4));
  const peor = meses.length >= 8 && Math.abs(desvio(altos)) >= DESVIO_CLARO ? masLejano(altos) : null;
  return {
    tono: "dato",
    sintesis: `En promedio, lo estimado se aparta de lo medido ${error(antes)} ${p.unidad} ${PLAZO[antes]}${despues > antes ? ` y ${error(despues)} ${PLAZO[despues]}` : ""}.`,
    apoyo: [
      margen > mayorError ? `El valor más alto estimado es inferior en ${decimales(margen, 1)} ${p.unidad} al nivel máximo permisible.` : "",
      peor ? `En los meses de mayor contaminación, la estimación es ${peor.estimado < peor.medido ? "inferior" : "superior"} a lo medido: en ${mesAnio(peor.mes)} estimó ${numero(peor.estimado)} y se midieron ${numero(peor.medido)} ${p.unidad}.` : "",
    ].filter(Boolean).join(" "),
    ...(margen > mayorError
      ? sigue("el error del modelo no cambia la conclusión sobre la norma.", "la estimación permite orientar el seguimiento, sin reemplazar la medición.")
      : margen > 0
        ? sigue("el valor estimado está tan cerca del nivel máximo permisible que, con ese error, podría superarlo.", "se recomienda verificar con la medición de cada día antes de actuar.")
        : sigue("la estimación ya supera el nivel máximo permisible y el error no descarta ese resultado.", "se recomienda verificar con la medición de cada día antes de actuar.")),
  };
}

type Punto = { fecha: string; medido: number; estimado: number };
/** Qué tan bien sigue el modelo la variación de un día a otro. */
export function conclusionDiaria(puntos: Punto[], p: Parametro): Conclusion | null {
  if (puntos.length < 30) return null;
  const rho = pearson(rangos(puntos.map((x) => x.medido)).r, rangos(puntos.map((x) => x.estimado)).r);
  const error = media(puntos.map((x) => Math.abs(x.medido - x.estimado)));
  const altos = [...puntos].sort((a, b) => b.medido - a.medido).slice(0, Math.ceil(puntos.length / 10));
  const [sesgoAltos, peor] = [desvio(altos), masLejano(puntos)];
  const limite = p.limite?.valor;
  const superados = limite === undefined ? [] : puntos.filter((x) => x.medido > limite);
  return {
    tono: "dato",
    ...(rho >= 0.7
      ? sigue("la estimación permite anticipar el sentido de los cambios de un día a otro.", "se recomienda usarla para anticipar y verificar los picos con la medición.")
      : rho >= 0.4
        ? sigue("la estimación anticipa solo una parte de los cambios de un día a otro.", "se recomienda usarla como referencia y decidir con la medición.")
        : sigue("la estimación no anticipa los cambios de un día a otro.", "se recomienda no usarla para decisiones diarias.")),
    sintesis: `${rho >= 0.7 ? "El modelo reproduce la variación diaria" : rho >= 0.4 ? "El modelo reproduce de forma parcial la variación diaria" : "El modelo no reproduce la variación diaria"} (ρ = ${decimales(rho)}).`,
    apoyo: [
      `El error medio es de ±${decimales(error, 1)} ${p.unidad}, ${porcentaje(error / media(puntos.map((x) => x.medido)))} de la concentración media.`,
      Math.abs(sesgoAltos) >= DESVIO_CLARO ? `En los ${altos.length} días de mayor concentración estima ${porcentaje(sesgoAltos)} ${sesgoAltos < 0 ? "menos" : "más"} de lo medido${sesgoAltos < 0 ? ": los picos de corta duración quedan subestimados" : ""}.` : `En los ${altos.length} días de mayor concentración, la diferencia media es de ${porcentaje(sesgoAltos)}.`,
      `La mayor diferencia fue el ${fechaTexto(peor.fecha)}: ${numero(peor.medido)} medido y ${numero(peor.estimado)} estimado.`,
      ...(superados.length ? [`El nivel de ${numero(limite!)} ${p.unidad} se superó ${plural(superados.length, "día", "días")}, y el modelo lo estimó en ${superados.filter((x) => x.estimado > limite!).length}.`] : []),
    ].join(" "),
  };
}

const PLAZO = ["el mismo día", "a un día", "a dos días", "a tres días", "a cuatro días"];
const porQue = (c: Comprobacion) => (c.meses < MESES_COMPROBADOS ? `con ${plural(c.meses, "mes comprobado", "meses comprobados")}` : c.mejora <= 0 ? "sin reducción del error" : `con una reducción de ${decimales(c.mejora * 100, 1)} %`);

/** Cuánto aportan los incendios y qué pronósticos pasan la comprobación. */
export function conclusionError(estaciones: EstacionPronostico[], p: Parametro): Conclusion | null {
  const todas = estaciones.flatMap((e) => e.comprobaciones.flatMap((c, k) => (c ? [{ c, k, estacion: nombreCorto(e.estacion) }] : [])));
  if (!todas.length) return null;
  const pasan = todas.filter((x) => esConfiable(x.c));
  const fuera = todas.filter((x) => !esConfiable(x.c));
  const exigencia = `Se exigen ${MESES_COMPROBADOS} meses comprobados y una reducción de ${porcentaje(MEJORA_MINIMA)} o más`;
  const primeras = todas.filter((x) => x.k === 0).map((x) => x.c);
  const sesgos = primeras.map((c) => c.sesgo);
  const tendencia = sesgos.every((s) => s < 0) ? "por debajo" : sesgos.every((s) => s > 0) ? "por encima" : null;
  const calidad = tendencia ? ` En promedio, el modelo estima ${tramo(sesgos.map(Math.abs), (n) => decimales(n, 1))} ${p.unidad} ${tendencia} de lo medido.` : "";
  if (!pasan.length) return { tono: "dato", ...sigue("los puntos de calor no aportan una mejora suficiente para estimar la concentración.", "se recomienda continuar la comprobación mensual antes de publicar el pronóstico."), sintesis: "Los puntos de calor no reducen lo suficiente el error y el pronóstico no se publica.", apoyo: `${exigencia}. La mayor reducción fue de ${decimales(Math.max(0, ...todas.map((x) => x.c.mejora)) * 100, 1)} %.` };
  const plazos = [...new Set([Math.min(...pasan.map((x) => x.k)), Math.max(...pasan.map((x) => x.k))])];
  return {
    tono: "bien",
    ...sigue("los puntos de calor aportan información útil para estimar la concentración.", "se recomienda mantener su consulta diaria y repetir la comprobación cada mes."),
    sintesis: `Incluir los puntos de calor reduce el error ${lista(plazos.map((k) => `${tramo(pasan.filter((x) => x.k === k).map((x) => x.c.mejora), porcentaje)} ${PLAZO[k]}`))}.`,
    apoyo: `Se publican ${pasan.length} de ${todas.length} pronósticos. ${exigencia}.${fuera.length && fuera.length <= 4 ? ` No se ${fuera.length === 1 ? "publica" : "publican"} ${lista(fuera.map((x) => `${x.estacion} ${PLAZO[x.k]}, ${porQue(x.c)}`))}.` : ""}${calidad}`,
  };
}
