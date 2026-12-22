import { categoriaIca, calcularIca, CATEGORIAS_ICA, type Parametro } from "@/lib/red-monitoreo";
import type { minarEstacion } from "@/lib/red-monitoreo-analisis";
import { ANIOS_HISTORICO, ANIOS_TENDENCIA, DIAS_SEMANA, MESES, type Dia } from "@/lib/red-monitoreo-estadistica";

export type Mineria = Awaited<ReturnType<typeof minarEstacion>>;
export type Lectura = { resultado: string; metodo: string };

const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 });
const porcentaje = (n: number) => `${numero(Math.round(Math.abs(n) * 100))} %`;
const valorP = (p: number) => (p < 0.001 ? "p < 0,001" : `p = ${p.toLocaleString("es-CO", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`);
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
export const fechaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const intervalo = (desde: string, hasta: string) => `${fechaTexto(desde)} a ${fechaTexto(hasta)}`;

const RELEVANTE = 0.05;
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
  const limite = p.limiteAnual === undefined || m.anios.length === 0 ? "" : ` Años sobre el límite anual: ${sobre.length} de ${m.anios.length}.`;
  const metodo = `Prueba de Mann-Kendall con 95 % de confianza y pendiente de Sen. Requiere ${ANIOS_TENDENCIA} ${base}.`;
  if (!t) return { resultado: `La serie tiene ${plural(m.anios.length, "año completo", "años completos")}; no se calcula tendencia.${limite}`, metodo };
  const resultado =
    t.sentido === "estable"
      ? `Sin tendencia estadísticamente significativa entre ${t.desde} y ${t.hasta} (${valorP(t.p)}).`
      : `${t.sentido === "sube" ? "Aumento" : "Disminución"} de ${numero(Math.abs(t.porAnio))} ${p.codigo === "ICA" ? "puntos" : unidad} por año entre ${t.desde} y ${t.hasta} (${valorP(t.p)}).`;
  return { resultado: resultado + limite, metodo };
}

export function lecturaMensual(m: Mineria, p: Parametro, unidad: string): Lectura {
  return {
    resultado: extremos(m.mes!, MESES, unidad),
    metodo: `Cada barra promedia ese mes en todos los años de ${m.meses[0].anio} a ${m.meses[m.meses.length - 1].anio}${p.acumulado ? ", a partir del total mensual" : ""}. ${COBERTURA}`,
  };
}

export function lecturaSemanal(m: Mineria, unidad: string): Lectura {
  return {
    resultado: extremos(m.semana!, DIAS_SEMANA, unidad),
    metodo: `Cada barra promedia todos los lunes, martes y demás días de la semana del ${intervalo(m.desde!, m.hasta!)}.`,
  };
}

export function lecturaLluvia(m: Mineria): Lectura {
  const l = m.lluvia!;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  return {
    resultado:
      Math.abs(cambio) < RELEVANTE
        ? "La diferencia entre días con lluvia y sin lluvia es menor del 5 %."
        : `El promedio de los días con lluvia es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} que el de los días sin lluvia.`,
    metodo: "Comparación de promedios. Un día con lluvia registra 1 mm o más en la misma estación; solo se usan los días con ambas mediciones.",
  };
}

export function lecturaExcedencias(m: Mineria, p: Parametro): Lectura {
  const { anios, racha } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const maximo = anios.reduce((x, a) => (a.dias > x.dias ? a : x), anios[0]);
  return {
    resultado:
      dias === 0 || !racha
        ? `Ningún día superó el límite en ${plural(validos, "día medido", "días medidos")}.`
        : `${plural(dias, "día", "días")} sobre el límite de ${plural(validos, "día medido", "días medidos")}. Año con más días: ${maximo.anio} (${maximo.dias}). Periodo continuo más largo: ${plural(racha.dias, "día", "días")} desde el ${fechaTexto(racha.desde)}.`,
    metodo: `Conteo de días con promedio de 24 horas superior a ${p.limite!.valor} ${p.unidad} (Resolución 2254 de 2017). Solo días con 18 horas válidas o más.`,
  };
}

export function lecturaCalendario(dias: Dia[], parametro: string): Lectura {
  const nombres = dias.map((d) => categoriaIca(calcularIca(parametro, d.valor)!).nombre);
  const partes = CATEGORIAS_ICA.flatMap((c) => {
    const n = nombres.filter((x) => x === c.nombre).length;
    return n ? [`${c.nombre}: ${plural(n, "día", "días")}`] : [];
  });
  return { resultado: `${partes.join(". ")}.`, metodo: "Índice de Calidad del Aire de 24 horas (Resolución 2254 de 2017). Los días en gris no tienen dato válido." };
}

export function lecturaDesviaciones(m: Mineria): Lectura {
  const ds = m.desviaciones;
  const encima = ds.filter((d) => d.cambio > 0).length;
  const mayor = ds.reduce((x, d) => (Math.abs(d.cambio) > Math.abs(x.cambio) ? d : x), ds[0]);
  return {
    resultado: `Meses por encima del promedio histórico: ${encima} de ${ds.length}. Mayor desviación: ${MESES[mayor.mes]} de ${mayor.anio} (${mayor.cambio < 0 ? "−" : "+"}${porcentaje(mayor.cambio)}).`,
    metodo: `Cada mes se compara con el promedio del mismo mes en los años anteriores, con un mínimo de ${ANIOS_HISTORICO} años. ${COBERTURA}`,
  };
}

export function lecturaProporcion(m: Mineria): Lectura {
  const ultimo = m.proporcion[m.proporcion.length - 1];
  const primero = m.proporcion[0];
  return {
    resultado: `En ${ultimo.anio}, el PM2.5 representó el ${numero(Math.round(ultimo.valor))} % del PM10.${primero.anio === ultimo.anio ? "" : ` En ${primero.anio} era el ${numero(Math.round(primero.valor))} %.`}`,
    metodo: "Cociente entre los promedios de PM2.5 y PM10 de los días con ambas mediciones, con un mínimo de 90 días por año. Una proporción alta se asocia con combustión y una baja con polvo.",
  };
}

export function lecturaCategorias(m: Mineria): Lectura {
  const total = m.categorias.reduce((s, a) => s + a.cuentas.reduce((x, n) => x + n, 0), 0);
  const buenas = m.categorias.reduce((s, a) => s + a.cuentas[3] + a.cuentas[4], 0);
  return { resultado: `${plural(buenas, "muestra", "muestras")} de ${total} en categoría Buena u Óptima.`, metodo: "Clasificación de cada muestra según la escala del índice de calidad del agua de la CDMB." };
}

export function lecturaAtipicos(m: Mineria, p: Parametro, unidad: string): Lectura {
  if (p.acumulado) return { resultado: "", metodo: `Días con mayor precipitación registrada, en ${unidad}.` };
  return {
    resultado: m.totalAtipicos === 0 ? "" : `${plural(m.totalAtipicos, "valor atípico", "valores atípicos")} de ${m.dias.toLocaleString("es-CO")} registros.${m.totalAtipicos > m.atipicos.length ? ` Se listan los ${m.atipicos.length} más alejados.` : ""}`,
    metodo: "Distancia a la mediana medida con la desviación absoluta mediana (|z| ≥ 3,5).",
  };
}
