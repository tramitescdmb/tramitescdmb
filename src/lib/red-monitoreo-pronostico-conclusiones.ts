import { calcularIca, categoriaIca, type Parametro } from "@/lib/red-monitoreo";
import { pearson } from "@/lib/red-monitoreo-asociacion";
import { nombreCorto, type Tono } from "@/lib/red-monitoreo-comentarios";
import { media, MESES, numero, rangos } from "@/lib/red-monitoreo-estadistica";
import { decimales, fechaTexto, lista, plural, porcentaje, signo } from "@/lib/red-monitoreo-formato";
import { esConfiable, MEJORA_MINIMA, MESES_COMPROBADOS, type Comprobacion } from "@/lib/red-monitoreo-pronostico";
import type { EstacionPronostico } from "@/lib/red-monitoreo-pronostico-datos";

/** Conclusión de un resultado del pronóstico: reglas fijas sobre las cifras de la misma pantalla. */
export type Conclusion = { tono: Tono; sintesis: string; apoyo: string };
export type ConclusionEstacion = Conclusion & { cifras: { nombre: string; valor: string }[] };

const diaMes = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", timeZone: "UTC" });
const mesAnio = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;
const categoria = (p: Parametro, valor: number) => categoriaIca(calcularIca(p.codigo, valor)!).nombre;
/** «26 a 31 %», o una sola cifra si las dos se ven iguales. */
const tramo = (xs: number[], texto: (n: number) => string) => {
  const [a, b] = [texto(Math.min(...xs)), texto(Math.max(...xs))];
  return a === b ? a : `${a.replace(/ %$/, "")} a ${b}`;
};
const probabilidad = (r: number) => (r < 0.01 ? "menor del 1 %" : porcentaje(r));

/** Categorías de menor a mayor concentración: «Aceptable», o «entre Buena y Aceptable». */
function categorias(p: Parametro, valores: number[]): string {
  const [a, b] = [categoria(p, Math.min(...valores)), categoria(p, Math.max(...valores))];
  return a === b ? a : `entre ${a} y ${b}`;
}

/** Lo que resulta para toda la red. */
export function conclusionRed(estaciones: EstacionPronostico[], p: Parametro): Conclusion {
  const dias = estaciones.flatMap((e) => e.estimados.map((d) => ({ ...d, estacion: nombreCorto(e.estacion) })));
  const mayor = dias.reduce((x, d) => (d.valor > x.valor ? d : x));
  const limite = p.limite?.valor;
  const sobre = limite === undefined ? [] : dias.filter((d) => d.valor > limite);
  const lugar = estaciones.length === 1 ? nombreCorto(estaciones[0].estacion) : `las ${estaciones.length} estaciones`;
  return {
    tono: sobre.length ? "alerta" : "dato",
    sintesis: sobre.length
      ? `Se estima superación del nivel de ${numero(limite!)} ${p.unidad} en ${lista([...new Set(sobre.map((d) => d.estacion))])}.`
      : `Categoría ${categorias(p, dias.map((d) => d.valor))} en ${lugar}${limite === undefined ? "" : `, sin superar el nivel de ${numero(limite)} ${p.unidad}`}.`,
    apoyo: `El valor más alto se estima en ${mayor.estacion} el ${diaMes(mayor.fecha)}: ${numero(mayor.valor)} ${p.unidad}, con intervalo de ${numero(mayor.bajo)} a ${numero(mayor.alto)}.`,
  };
}

/** Lo que resulta para una estación: categoría, cambio en los días publicados, diferencia con lo habitual y peso de los incendios. */
export function conclusionEstacion(e: EstacionPronostico, p: Parametro, hoy: string): ConclusionEstacion {
  const [primero, ultimo] = [e.estimados[0], e.estimados[e.estimados.length - 1]];
  const limite = p.limite?.valor;
  const sobre = limite === undefined ? [] : e.estimados.filter((d) => d.valor > limite);
  const n = e.estimados.length;
  const cambio = ultimo.valor - primero.valor;
  const error = Math.max(...e.comprobaciones.filter(esConfiable).map((c) => c.error));
  const definido = Math.abs(cambio) > error;
  const movimiento = n < 2 ? "" : definido ? `, con ${cambio > 0 ? "ascenso" : "descenso"} de la concentración` : ", sin cambio definido";
  const mes = MESES[Number(hoy.slice(5, 7)) - 1];
  const h = primero.fecha === hoy ? e.habitual : null;
  const diferencia = h ? primero.valor / h.mediana - 1 : 0;
  const riesgo = Math.max(...e.estimados.map((d) => d.riesgo ?? 0));

  return {
    tono: sobre.length ? "alerta" : "dato",
    sintesis: sobre.length
      ? `Superación estimada del nivel de ${numero(limite!)} ${p.unidad} el ${lista(sobre.map((d) => diaMes(d.fecha)))}.`
      : `Categoría ${categorias(p, e.estimados.map((d) => d.valor))} ${n === 1 ? `el ${diaMes(primero.fecha)}` : `en los ${n} días`}${movimiento}.`,
    apoyo: !h
      ? ""
      : Math.abs(diferencia) < 0.05
        ? `La concentración de hoy es similar a la mediana de ${mes} (${numero(h.mediana)} ${p.unidad}).`
        : `La concentración de hoy queda ${porcentaje(diferencia)} por ${diferencia > 0 ? "encima" : "debajo"} de la mediana de ${mes} (${numero(h.mediana)} ${p.unidad}).`,
    cifras: [
      ...(h ? [{ nombre: "Efecto de los incendios", valor: signo(h.incendios, porcentaje(h.incendios)) }] : []),
      ...(n > 1 ? [{ nombre: `Cambio al ${diaMes(ultimo.fecha)}`, valor: `${signo(cambio, decimales(Math.abs(cambio), 1))} ${p.unidad} (error ±${decimales(error, 1)})` }] : []),
      ...(limite === undefined ? [] : [{ nombre: `Probabilidad de superar ${numero(limite)} ${p.unidad}`, valor: probabilidad(riesgo) }]),
    ],
  };
}

type Punto = { fecha: string; medido: number; estimado: number };
/** Diferencia media de lo estimado frente a lo medido, como proporción. */
const desvio = (xs: { medido: number; estimado: number }[]) => media(xs.map((x) => x.estimado)) / media(xs.map((x) => x.medido)) - 1;
const masLejano = <T extends { medido: number; estimado: number }>(xs: T[]) => xs.reduce((x, d) => (Math.abs(d.medido - d.estimado) > Math.abs(x.medido - x.estimado) ? d : x));
const DESVIO_CLARO = 0.1;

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
    sintesis: `${rho >= 0.7 ? "El modelo reproduce la variación diaria" : rho >= 0.4 ? "El modelo reproduce de forma parcial la variación diaria" : "El modelo no reproduce la variación diaria"} (ρ = ${decimales(rho)}).`,
    apoyo: [
      `El error medio es de ±${decimales(error, 1)} ${p.unidad}, ${porcentaje(error / media(puntos.map((x) => x.medido)))} de la concentración media.`,
      Math.abs(sesgoAltos) >= DESVIO_CLARO ? `En los ${altos.length} días de mayor concentración estima ${porcentaje(sesgoAltos)} ${sesgoAltos < 0 ? "menos" : "más"} de lo medido${sesgoAltos < 0 ? ": los picos de corta duración quedan subestimados" : ""}.` : `En los ${altos.length} días de mayor concentración, la diferencia media es de ${porcentaje(sesgoAltos)}.`,
      `La mayor diferencia fue el ${fechaTexto(peor.fecha)}: ${numero(peor.medido)} medido y ${numero(peor.estimado)} estimado.`,
      ...(superados.length ? [`El nivel de ${numero(limite!)} ${p.unidad} se superó ${plural(superados.length, "día", "días")}, y el modelo lo estimó en ${superados.filter((x) => x.estimado > limite!).length}.`] : []),
    ].join(" "),
  };
}

/** Qué tan bien reproduce el modelo el nivel de cada mes. */
export function conclusionMensual(meses: { mes: string; medido: number; estimado: number }[], p: Parametro): Conclusion | null {
  if (meses.length < 8) return null;
  const orden = [...meses].sort((a, b) => b.medido - a.medido);
  const altos = orden.slice(0, Math.round(meses.length / 4));
  const demas = orden.slice(altos.length);
  const [sesgo, peor] = [desvio(altos), masLejano(meses)];
  return {
    tono: "dato",
    sintesis: Math.abs(sesgo) < DESVIO_CLARO ? "El modelo reproduce el nivel de los meses altos y de los bajos." : `El modelo ${sesgo < 0 ? "subestima" : "sobrestima"} los meses de mayor concentración en ${porcentaje(sesgo)}.`,
    apoyo: `Se comparan los ${altos.length} meses más altos de ${meses.length}. En los demás, la diferencia media es de ±${decimales(media(demas.map((x) => Math.abs(x.medido - x.estimado))), 1)} ${p.unidad}. La mayor diferencia fue en ${mesAnio(peor.mes)}: ${numero(peor.medido)} medido y ${numero(peor.estimado)} estimado.`,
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
  if (!pasan.length) return { tono: "dato", sintesis: "Los incendios no reducen lo suficiente el error y el pronóstico no se publica.", apoyo: `${exigencia}. La mayor reducción fue de ${decimales(Math.max(0, ...todas.map((x) => x.c.mejora)) * 100, 1)} %.` };
  const plazos = [...new Set([Math.min(...pasan.map((x) => x.k)), Math.max(...pasan.map((x) => x.k))])];
  return {
    tono: "bien",
    sintesis: `Incluir los incendios reduce el error ${lista(plazos.map((k) => `${tramo(pasan.filter((x) => x.k === k).map((x) => x.c.mejora), porcentaje)} ${PLAZO[k]}`))}.`,
    apoyo: `Se publican ${pasan.length} de ${todas.length} pronósticos. ${exigencia}.${fuera.length && fuera.length <= 4 ? ` No se ${fuera.length === 1 ? "publica" : "publican"} ${lista(fuera.map((x) => `${x.estacion} ${PLAZO[x.k]}, ${porQue(x.c)}`))}.` : ""}${calidad}`,
  };
}
