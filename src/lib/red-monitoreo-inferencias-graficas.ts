import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import { lluviaDeRetorno, type VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { DIAS_SEMANA, media, mediana, MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, fechaTexto, mayuscula, plural, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";
import { claveMes, FASES_ENSO, type FaseEnso } from "@/lib/red-monitoreo-oni";

export type Serie = { nombre: string; color: string };
/** Cada barra tiene una parte o varias apiladas; `serie` es la clave de su color y de su nombre en `series`. */
export type Barra = { etiqueta: string; titulo: string; partes: { serie: string; valor: number }[] };
export type GraficaBarras = { tipo: "barras"; titulo: string; unidad: string; series: Record<string, Serie>; barras: Barra[]; linea?: { nombre: string; valores: number[] } };
export type GraficaPuntos = {
  tipo: "puntos";
  titulo: string;
  unidad: string;
  ejeX: { nombre: string; marcas: number[]; logaritmica?: boolean };
  series: Record<string, Serie>;
  puntos: { x: number; y: number; serie: string; titulo: string }[];
  curva?: { nombre: string; puntos: { x: number; y: number }[] };
};
export type Grafica = GraficaBarras | GraficaPuntos;

/** Marcas del eje en números redondos que cubren de `min` a `max`. */
export function marcasDe(min: number, max: number, enteros = false): number[] {
  const rango = max - min || 1;
  const base = 10 ** Math.floor(Math.log10(rango / 3));
  const redondo = [1, 2, 5, 10].map((k) => k * base).find((p) => rango / p <= 4)!;
  const paso = enteros ? Math.max(1, redondo) : redondo;
  const [primera, ultima] = [Math.floor(min / paso + 1e-9), Math.ceil(max / paso - 1e-9)];
  return Array.from({ length: ultima - primera + 1 }, (_, i) => (primera + i) * paso);
}

const [VERDE, NARANJA, AZUL, GRIS] = ["#038f67", "#ff8623", "#2a78d6", "#a8a29e"];
const FASES: Record<FaseEnso, Serie> = {
  nino: { nombre: FASES_ENSO.nino, color: NARANJA },
  neutro: { nombre: "Ninguno de los dos", color: GRIS },
  nina: { nombre: FASES_ENSO.nina, color: AZUL },
};
const una = (nombre: string): Record<string, Serie> => ({ valor: { nombre, color: VERDE } });
const breve = (mes: number) => MESES[mes].slice(0, 3);
const mesAnio = (x: { anio: number; mes: number }) => `${MESES[x.mes]} de ${x.anio}`;
const cambio = (x: number) => signo(x, porcentaje(x));
const faseDe = (m: Mineria, x: { anio: number; mes: number }): FaseEnso => m.enso.get(claveMes(x.anio, x.mes))?.fase ?? "neutro";

export function anual(m: Mineria, c: Contexto): Grafica | undefined {
  if (m.anios.length < 2) return undefined;
  const dominante = (anio: number): FaseEnso => (["nino", "nina"] as const).find((f) => MESES.filter((_, mes) => faseDe(m, { anio, mes }) === f).length >= 6) ?? "neutro";
  const t = m.tendencia;
  // Con varias estaciones, el promedio de cada año reúne un grupo distinto y la pendiente no pasa por las barras.
  const origen = t && !m.conjunto ? mediana(m.anios.map((a) => a.valor - t.porAnio * a.anio)) : null;
  return {
    tipo: "barras",
    titulo: c.continua ? "Valor de cada año, con El Niño y La Niña" : `Valor de cada año${origen === null ? "" : " y tendencia"}`,
    unidad: c.unidad,
    series: c.continua ? FASES : una("Valor anual"),
    barras: m.anios.map((a) => ({
      etiqueta: String(a.anio),
      titulo: `${a.anio}: ${numero(a.valor)} ${c.unidad}${c.continua ? ` (${FASES[dominante(a.anio)].nombre})` : ""}`,
      partes: [{ serie: c.continua ? dominante(a.anio) : "valor", valor: a.valor }],
    })),
    linea: origen === null ? undefined : { nombre: "Tendencia", valores: m.anios.map((a) => origen + t!.porAnio * a.anio) },
  };
}

export function mensual(m: Mineria, c: Contexto, quemas: boolean): Grafica {
  const xs = m.mes!;
  const promedio = media(xs);
  const alta = (i: number) => (quemas ? i >= 1 && i <= 3 : xs[i] > promedio);
  // En lluvia y caudal, el azul es más agua y el naranja menos.
  const agua = c.p.acumulado || c.p.codigo === "CAUDAL" || c.p.codigo === "NIVEL";
  return {
    tipo: "barras",
    titulo: quemas ? "Promedio de cada mes y temporada de quemas" : `${c.p.acumulado ? "Total" : "Promedio"} mensual frente a la media de los meses`,
    unidad: c.unidad,
    series: { alta: { nombre: quemas ? "Febrero a abril" : "Sobre la media", color: agua ? AZUL : NARANJA }, resto: { nombre: quemas ? "Resto del año" : "Bajo la media", color: agua ? NARANJA : VERDE } },
    barras: xs.map((valor, i) => ({ etiqueta: breve(i), titulo: `${MESES[i]}: ${numero(valor)} ${c.unidad}`, partes: [{ serie: alta(i) ? "alta" : "resto", valor }] })),
  };
}

export function semanal(m: Mineria): Grafica {
  const xs = m.semana!;
  const habiles = media(xs.slice(0, 5));
  return {
    tipo: "barras",
    titulo: "Diferencia de cada día frente a la media de lunes a viernes",
    unidad: "%",
    series: { habil: { nombre: "Lunes a viernes", color: VERDE }, descanso: { nombre: "Sábado y domingo", color: NARANJA } },
    barras: xs.map((x, i) => ({ etiqueta: DIAS_SEMANA[i].slice(0, 3), titulo: `${DIAS_SEMANA[i]}: ${cambio(x / habiles - 1)}`, partes: [{ serie: i < 5 ? "habil" : "descanso", valor: 100 * (x / habiles - 1) }] })),
  };
}

export function lluvia(m: Mineria, c: Contexto): Grafica {
  const k = m.conjunto?.lluvia;
  if (k)
    return {
      tipo: "barras",
      titulo: "Estaciones según lo que ocurre los días con lluvia",
      unidad: "estaciones",
      series: una("Estaciones"),
      barras: ([["La concentración baja", k.baja], ["No cambia", k.igual], ["La concentración sube", k.sube]] as const).map(([etiqueta, valor]) => ({ etiqueta, titulo: `${etiqueta}: ${plural(valor, "estación", "estaciones")}`, partes: [{ serie: "valor", valor }] })),
    };
  const { conLluvia, sinLluvia, diasCon, diasSin } = m.lluvia!;
  return {
    tipo: "barras",
    titulo: "Concentración promedio de cada grupo de días",
    unidad: c.unidad,
    series: { con: { nombre: "Días con 1 mm o más", color: AZUL }, sin: { nombre: "Días con menos de 1 mm", color: NARANJA } },
    barras: ([["Con lluvia", "con", conLluvia, diasCon], ["Sin lluvia", "sin", sinLluvia, diasSin]] as const).map(([etiqueta, serie, valor, dias]) => ({ etiqueta, titulo: `${etiqueta}: ${numero(valor)} ${c.unidad} en ${plural(dias, "día", "días")}`, partes: [{ serie, valor }] })),
  };
}

export function excedencias(m: Mineria): Grafica | undefined {
  const xs = m.excedencias!.porMes;
  const total = xs.reduce((s, x) => s + x, 0);
  if (total === 0) return undefined;
  const trimestres = MESES.map((_, i) => xs[i] + xs[(i + 1) % 12] + xs[(i + 2) % 12]);
  const inicio = trimestres.indexOf(Math.max(...trimestres));
  return {
    tipo: "barras",
    titulo: "Días sobre el límite según el mes, sumados todos los años del periodo",
    unidad: "días",
    series: { alta: { nombre: "Trimestre con más días", color: NARANJA }, resto: { nombre: "Otros meses", color: VERDE } },
    barras: xs.map((valor, i) => ({ etiqueta: breve(i), titulo: `${MESES[i]}: ${plural(valor, "día", "días")}`, partes: [{ serie: (i - inicio + 12) % 12 < 3 ? "alta" : "resto", valor }] })),
  };
}

export function proporcion(m: Mineria): Grafica {
  return {
    tipo: "barras",
    titulo: "Masa de PM10 separada en sus dos fracciones",
    unidad: "µg/m³",
    series: { fina: { nombre: "Fina (PM2.5)", color: VERDE }, gruesa: { nombre: "Gruesa (PM10 − PM2.5)", color: NARANJA } },
    barras: m.proporcion.map((a) => ({
      etiqueta: String(a.anio),
      titulo: `${a.anio}: ${decimales(a.fina, 1)} µg/m³ de fracción fina y ${decimales(a.total - a.fina, 1)} de gruesa`,
      partes: [{ serie: "fina", valor: a.fina }, { serie: "gruesa", valor: Math.max(0, a.total - a.fina) }],
    })),
  };
}

export function desviaciones(m: Mineria): Grafica {
  return {
    tipo: "barras",
    titulo: "Diferencia de cada mes frente a lo habitual, con El Niño y La Niña",
    unidad: "%",
    series: FASES,
    barras: m.desviaciones.map((d) => {
      const e = m.enso.get(claveMes(d.anio, d.mes));
      return {
        etiqueta: `${breve(d.mes)} ${String(d.anio).slice(2)}`,
        titulo: `${mesAnio(d)}: ${cambio(d.cambio)}${e ? `; ONI de ${signo(e.oni, decimales(Math.abs(e.oni), 1))} °C` : ""}`,
        partes: [{ serie: faseDe(m, d), valor: 100 * d.cambio }],
      };
    }),
  };
}

export function categorias(m: Mineria): Grafica {
  return {
    tipo: "barras",
    titulo: "Muestras en categoría Buena o Aceptable",
    unidad: "%",
    series: una("Buena o Aceptable"),
    barras: m.categorias.map((a) => {
      const total = a.cuentas.reduce((s, x) => s + x, 0);
      const buenas = a.cuentas[3] + a.cuentas[4];
      return { etiqueta: String(a.anio), titulo: `${a.anio}: ${buenas} de ${total} muestras`, partes: [{ serie: "valor", valor: (100 * buenas) / total }] };
    }),
  };
}

const CORTAS: Record<VariableIca7, string> = { oxigeno: "Oxígeno", sst: "Sólidos", dqo: "DQO", conductividad: "Conduct.", nitrogenoFosforo: "N/P", ph: "pH", coliformes: "Coliform." };

export function aportes(m: Mineria): Grafica {
  const { variables, muestras } = m.aportes!;
  return {
    tipo: "barras",
    titulo: "Muestras en que cada variable fue la más desfavorable",
    unidad: "%",
    series: una("Variable limitante"),
    barras: [...variables].sort((a, b) => b.limitante - a.limitante).map((v) => ({ etiqueta: CORTAS[v.variable], titulo: `${CORTAS[v.variable]}: ${v.limitante} de ${muestras} muestras`, partes: [{ serie: "valor", valor: (100 * v.limitante) / muestras }] })),
  };
}

export function calendario(meses: { anio: number; mes: number; valor: number }[], c: Contexto): Grafica | undefined {
  if (meses.length < 2) return undefined;
  const valores = meses.map((x) => x.valor);
  const [mayor, menor] = [Math.max(...valores), Math.min(...valores)];
  return {
    tipo: "barras",
    titulo: "Promedio de cada mes del calendario",
    unidad: c.unidad,
    series: { alto: { nombre: "Más alto", color: NARANJA }, bajo: { nombre: "Más bajo", color: AZUL }, otro: { nombre: "Otros meses", color: GRIS } },
    barras: meses.map((x) => ({ etiqueta: `${breve(x.mes)} ${String(x.anio).slice(2)}`, titulo: `${mesAnio(x)}: ${numero(x.valor)} ${c.unidad}`, partes: [{ serie: x.valor === mayor ? "alto" : x.valor === menor ? "bajo" : "otro", valor: x.valor }] })),
  };
}

export function historico(m: Mineria, c: Contexto): Grafica {
  return {
    tipo: "barras",
    titulo: "Todos los meses de la serie, con El Niño y La Niña",
    unidad: c.unidad,
    series: FASES,
    barras: m.meses.flatMap((f) =>
      f.valores.map((valor, mes) => ({
        etiqueta: mes === 0 ? String(f.anio) : "",
        titulo: `${mesAnio({ anio: f.anio, mes })}: ${valor === null ? "sin datos suficientes" : `${numero(valor)} ${c.unidad}`}`,
        partes: valor === null ? [] : [{ serie: faseDe(m, { anio: f.anio, mes }), valor }],
      })),
    ),
  };
}

export function atipicos(m: Mineria): Grafica | undefined {
  if (m.diasAtipicos.total === 0) return undefined;
  return {
    tipo: "barras",
    titulo: "Días con valores atípicos en cada mes del año",
    unidad: "días",
    series: { una: { nombre: m.conjunto ? "En una estación" : "Días", color: VERDE }, varias: { nombre: "En dos estaciones o más", color: NARANJA } },
    barras: m.diasAtipicos.porMes.map((x, i) => ({
      etiqueta: breve(i),
      titulo: `${MESES[i]}: ${plural(x.una + x.varias, "día", "días")}${x.varias ? `, ${x.varias} en dos estaciones o más` : ""}`,
      partes: [{ serie: "una", valor: x.una }, ...(x.varias ? [{ serie: "varias", valor: x.varias }] : [])],
    })),
  };
}

const RETORNOS = [2, 5, 10, 25, 50, 100];

export function maximos(m: Mineria, c: Contexto): Grafica | undefined {
  const r = m.retorno;
  if (!r)
    return m.atipicos.length < 2
      ? undefined
      : {
          tipo: "barras",
          titulo: "Días más lluviosos del periodo",
          unidad: c.unidad,
          series: una("Lluvia del día"),
          barras: m.atipicos.map((d) => ({ etiqueta: `${breve(Number(d.fecha.slice(5, 7)) - 1)} ${d.fecha.slice(0, 4)}`, titulo: `${fechaTexto(d.fecha)}: ${numero(d.valor)} ${c.unidad}`, partes: [{ serie: "valor", valor: d.valor }] })),
        };
  const lluviaDe = (anios: number) => lluviaDeRetorno(r.media, r.desviacion, anios);
  // Posición de Gringorten: el periodo de retorno observado del máximo que ocupa el puesto i.
  const observado = (i: number) => (r.anios + 0.12) / (i + 1 - 0.44);
  return {
    tipo: "puntos",
    titulo: "Lluvia máxima diaria y cada cuántos años se espera",
    unidad: c.unidad,
    ejeX: { nombre: "Una vez cada (años)", marcas: RETORNOS, logaritmica: true },
    series: una("Máximo de cada año"),
    puntos: r.maximos.map((y, i) => ({ x: observado(i), y, serie: "valor", titulo: `${numero(y)} ${c.unidad}, una vez cada ${numero(observado(i))} años` })),
    curva: { nombre: "Ajuste de Gumbel", puntos: Array.from({ length: 40 }, (_, i) => 1.05 * (100 / 1.05) ** (i / 39)).map((x) => ({ x, y: lluviaDe(x) })) },
  };
}

export function comparacion(comparadas: Comparada[], c: Contexto, conFondo: boolean): Grafica {
  const fondo = Math.min(...comparadas.map((e) => e.ultimo.valor));
  // Cuando no todas tienen el mismo último año, cada barra dice cuál es.
  const variosAnios = new Set(comparadas.map((e) => e.ultimo.anio)).size > 1;
  return {
    tipo: "barras",
    titulo: conFondo ? "Fondo común y aporte local de cada estación" : "Estaciones, de mayor a menor valor",
    unidad: c.unidad,
    series: conFondo ? { fondo: { nombre: "Fondo común", color: GRIS }, local: { nombre: "Aporte local", color: NARANJA } } : una("Último año"),
    barras: comparadas.map((e) => {
      const nombre = c.nombre(e.estacionId);
      return {
        etiqueta: comparadas.length <= 8 ? `${nombre}${variosAnios ? ` (${e.ultimo.anio})` : ""}` : "",
        titulo: `${nombre}: ${numero(e.ultimo.valor)} ${c.unidad}${conFondo ? `, ${numero(e.ultimo.valor - fondo)} sobre el fondo` : ""}`,
        partes: conFondo ? [{ serie: "fondo", valor: fondo }, ...(e.ultimo.valor > fondo ? [{ serie: "local", valor: e.ultimo.valor - fondo }] : [])] : [{ serie: "valor", valor: e.ultimo.valor }],
      };
    }),
  };
}

export function asociacion(m: Mineria, nombre: (codigo: string) => string): Grafica | undefined {
  const a = m.asociaciones.find((x) => x.clara);
  if (!a) return undefined;
  const otro = nombre(a.parametro);
  return {
    tipo: "barras",
    titulo: `Diferencia frente al promedio según el nivel de ${otro}`,
    unidad: "%",
    series: una("Diferencia media"),
    barras: a.quintos.map((x, i) => ({ etiqueta: ["20 % más bajo", "Bajo", "Medio", "Alto", "20 % más alto"][i], titulo: `${mayuscula(otro)} en su ${["20 % más bajo", "segundo quinto", "quinto central", "cuarto quinto", "20 % más alto"][i]}: ${cambio(x)}`, partes: [{ serie: "valor", valor: 100 * x }] })),
  };
}

export function enso(m: Mineria): Grafica {
  return {
    tipo: "puntos",
    titulo: "Diferencia de cada mes según la temperatura del Pacífico (índice ONI)",
    unidad: "%",
    ejeX: { nombre: "ONI (°C)", marcas: [-2, -1, 0, 1, 2] },
    series: FASES,
    puntos: m.efectoEnso!.puntos.map((p) => ({ x: p.oni, y: 100 * p.cambio, serie: p.fase, titulo: `${mesAnio({ anio: Math.floor(p.mes / 12), mes: p.mes % 12 })}: ${cambio(p.cambio)}; ONI de ${signo(p.oni, decimales(Math.abs(p.oni), 1))} °C` })),
  };
}
