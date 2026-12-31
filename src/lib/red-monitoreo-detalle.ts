import { parametroDe } from "@/lib/red-monitoreo";
import { avanceTotal, CAMBIO, conSigno, MINIMO, parte, puntosDe, textoCambio, type PuntoAvance } from "@/lib/red-monitoreo-avance";
import { carga, muestrasCarga, PARAMETROS_CARGA } from "@/lib/red-monitoreo-cargas";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { mediana, MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { cuandoMuestra, enMinuscula, fechaTexto, lista, plural } from "@/lib/red-monitoreo-formato";
import { partes, type Partes } from "@/lib/red-monitoreo-partes";
import { gradoIco } from "@/lib/red-monitoreo-ico";
import type { PuntoIncendio } from "@/lib/red-monitoreo-incendios";
import type { FilaMunicipio } from "@/lib/red-monitoreo-panorama";
import { claseAgua, COLUMNA, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { corrienteDe, cumplimiento, medidoYPermitido, objetivoCarga, textoObjetivo, tramoDe } from "@/lib/red-monitoreo-rios";

/**
 * Análisis de un municipio con más desglose que las vistas generales: por parámetro, por muestra, por mes y por vereda.
 * Todo sale de los mismos datos y criterios de las demás pantallas; una lectura solo dice lo que su tabla muestra.
 */
export type Celda = string | { texto: string; nota?: string; /** Color de fondo de la celda. */ fondo?: string; tinta?: string; /** De 0 a 1: el largo de la barra. */ barra?: number; /** Ningún resultado cumple: se marca en rojo. */ alerta?: boolean };
export type Bloque = {
  vista: ClaveVista;
  /** Como sale en la lista. */
  nombre: string;
  icono: string;
  titulo: string;
  fechas?: string;
  algoritmo: string;
  mide: string;
  objetivo: string;
  columnas: string[];
  filas: Celda[][];
  lectura: Partes;
  /** Lo que dice cada color, encima de la tabla. */
  clave?: { nombre: string; fondo?: string }[];
  nota?: string;
};
export type MuestraPunto = { codigo: string; parametro: string; fecha: string; valor: number; menorQue: boolean };

const pct = (x: number) => (x > 0 && x < 0.01 ? "menos del 1 %" : `${Math.round(x * 100)} %`);
const entero = (n: number) => Math.round(n).toLocaleString("es-CO");
/** El nombre de un parámetro dentro de una frase: en minúscula, salvo «pH». */
const enFrase = (nombre: string) => (nombre.startsWith("pH") ? nombre : `${nombre[0].toLowerCase()}${nombre.slice(1)}`);
const nombreDe = (codigo: string) => parametroDe("MDC", codigo)?.nombre ?? codigo;
const unidadDe = (codigo: string) => parametroDe("MDC", codigo)?.unidad ?? "";
const medido = (m: Pick<MuestraPunto, "valor" | "menorQue">) => `${m.menorQue ? "menos de " : ""}${numero(m.valor)}`;
const porPunto = (a: string, b: string) => corrienteDe(a).nombre.localeCompare(corrienteDe(b).nombre, "es") || corrienteDe(a).orden - corrienteDe(b).orden || a.localeCompare(b);
/** Los códigos con el nombre de su corriente: un código solo no dice dónde queda. */
const enSuCorriente = (codigos: string[]) => lista([...Map.groupBy(codigos, (c) => corrienteDe(c).nombre)].map(([corriente, suyos]) => `${corriente} (${suyos.join(", ")})`));
const deTotal = (n: number, total: number, uno: string, varios: string) => (n === total ? (total === 1 ? `el único ${uno}` : `los ${total} ${varios}`) : `${n} de ${total} ${varios}`);
/** Con más puntos que estos, un lugar es toda la jurisdicción: la tabla va de lo más a lo menos crítico y la lectura da la cuenta, no los códigos. */
const MUCHOS = 20;
const NOMBRADOS = 8;
const enPunto = (codigo: string): Celda => ({ texto: codigo, nota: corrienteDe(codigo).nombre });

/** Qué se verifica cuando un parámetro concentra los incumplimientos. Orienta la revisión; no señala un origen. */
export const ACCION: Record<string, string> = {
  COLIFORMESFECALES: "verificar primero los vertimientos domésticos y la actividad pecuaria cercana a las corrientes, y repetir el muestreo",
  DBO5: "verificar los vertimientos de aguas residuales aguas arriba de los puntos que no cumplen, y repetir el muestreo",
  DQO: "verificar los vertimientos domésticos e industriales aguas arriba de los puntos que no cumplen, y repetir el muestreo",
  SOLIDOSSUSPENDIDOS: "revisar la erosión, los movimientos de tierra y los vertimientos aguas arriba de los puntos que no cumplen, y repetir el muestreo",
  OD: "verificar las descargas de materia orgánica aguas arriba de los puntos que no cumplen, porque consumen el oxígeno del agua",
  NITRATOS: "revisar la fertilización de cultivos y las aguas residuales aguas arriba de los puntos que no cumplen",
};

/** Qué parámetros concentran los incumplimientos. */
export function porParametro(muestras: MuestraPunto[], lugar: string, fechas: string): Bloque | null {
  const evaluados = [...Map.groupBy(muestras, (m) => `${m.parametro}|${m.codigo}`)].flatMap(([clave, ms]) => {
    const [parametro, codigo] = clave.split("|");
    const objetivo = tramoDe(codigo)?.objetivos[parametro as keyof NonNullable<ReturnType<typeof tramoDe>>["objetivos"]];
    const r = objetivo && cumplimiento(ms, objetivo);
    if (!objetivo || !r?.total) return [];
    const valor = mediana(ms.map((m) => m.valor));
    const lejos = objetivo.max !== undefined && valor > objetivo.max ? valor / objetivo.max : objetivo.min !== undefined && valor < objetivo.min && valor > 0 ? objetivo.min / valor : 1;
    return [{ parametro, codigo, ...r, valor, lejos, objetivo: textoObjetivo(objetivo), cuando: cuandoMuestra(ms.map((m) => m.fecha)) }];
  });
  if (!evaluados.length) return null;
  const filas = [...Map.groupBy(evaluados, (x) => x.parametro)].map(([parametro, xs]) => ({
    parametro,
    cumplen: xs.reduce((t, x) => t + x.cumplen, 0),
    total: xs.reduce((t, x) => t + x.total, 0),
    puntos: xs.length,
    fallan: xs.filter((x) => x.cumplen < x.total).length,
    peor: xs.filter((x) => x.lejos > 1).sort((a, b) => b.lejos - a.lejos)[0],
  })).sort((a, b) => a.cumplen / a.total - b.cumplen / b.total);
  const fallas = filas.reduce((t, f) => t + f.total - f.cumplen, 0);
  // Con empate no hay un parámetro «con más»: se nombran todos los que tienen la misma cantidad.
  const porFallas = [...Map.groupBy(filas.filter((f) => f.total > f.cumplen), (f) => f.total - f.cumplen)].sort((a, b) => b[0] - a[0]);
  const [primeros, siguientes] = porFallas.map(([n, xs]) => ({ n, nombres: xs.map((f) => nombreDe(f.parametro)), parametros: xs.map((f) => f.parametro) }));
  const analisis = filas.reduce((t, f) => t + f.total, 0);
  return {
    vista: "agua",
    nombre: "Cumplimiento por parámetro",
    icono: "Objetivos de calidad",
    titulo: `Cumplimiento de los objetivos de calidad en ${lugar}, por parámetro`,
    fechas,
    algoritmo: "Resultados que cumplen el objetivo de su tramo, agrupados por parámetro",
    mide: "Resultados que cumplen sobre los evaluados, y el punto cuyo valor central (mediana) está más lejos de su objetivo.",
    objetivo: "Establecer qué parámetros explican los incumplimientos y dónde se presentan.",
    columnas: ["Parámetro", "Cumple", "Puntos con incumplimientos", "Punto más alejado de su objetivo"],
    filas: filas.map((f) => [
      nombreDe(f.parametro),
      { texto: `${Math.floor((f.cumplen / f.total) * 100)} %`, nota: `${f.cumplen} de ${f.total}`, barra: f.cumplen / f.total, fondo: claseAgua(f.cumplen / f.total).fondo, alerta: f.cumplen === 0 },
      `${f.fallan} de ${f.puntos}`,
      f.peor ? { texto: `${f.peor.codigo}, ${corrienteDe(f.peor.codigo).nombre}`, nota: `${medidoYPermitido(numero(f.peor.valor), unidadDe(f.parametro), f.peor.objetivo)}. ${f.peor.cuando}` } : f.fallan ? "Ninguno: la mediana de cada punto cumple; los incumplimientos son de muestras individuales" : "Ninguno",
    ]),
    lectura: fallas
      ? partes(
          `De ${entero(analisis)} análisis evaluados en ${lugar}, ${fallas} no ${fallas === 1 ? "cumple" : "cumplen"} su objetivo de calidad. El mayor número de incumplimientos corresponde a ${lista(primeros.nombres.map(enFrase))}, con ${primeros.nombres.length > 1 ? `${primeros.n} cada uno` : `${primeros.n} (${pct(primeros.n / fallas)})`}${siguientes ? `, seguido de ${lista(siguientes.nombres.map(enFrase))}, con ${siguientes.n}${siguientes.nombres.length > 1 ? " cada uno" : ""}` : ""}.`,
          `Por lo anterior, la principal afectación de la calidad del agua corresponde a ${lista(primeros.nombres.map(enFrase))}${primeros.parametros.includes("COLIFORMESFECALES") ? (primeros.nombres.length > 1 ? "; los coliformes fecales indican contaminación de origen fecal, humano o animal" : ", que indican contaminación de origen fecal, humano o animal") : ""}.`,
          `En consecuencia, se recomienda ${ACCION[primeros.parametros[0]] ?? "verificar en campo los puntos que no cumplen esos parámetros"}.`,
        )
      : partes(
          `Los ${analisis} análisis evaluados en ${lugar} cumplen su objetivo de calidad.`,
          "Por lo anterior, el agua cumple los objetivos de calidad en los parámetros evaluados, en las fechas de muestreo.",
          "En consecuencia, no se requiere una medida de reducción; se recomienda mantener el muestreo.",
        ),
  };
}

const INDICES = [
  { codigo: "ICOMO", tipo: "materia orgánica", columna: "Materia orgánica (ICOMO)" },
  { codigo: "ICOSUS", tipo: "sólidos suspendidos", columna: "Sólidos suspendidos (ICOSUS)" },
  { codigo: "ICOMI", tipo: "sales y minerales disueltos", columna: "Minerales disueltos (ICOMI)" },
];

const COMPATIBLE: Record<string, string> = { ICOMO: "aguas residuales y residuos vegetales o animales", ICOSUS: "erosión y arrastre de material por la lluvia", ICOMI: "el aporte del suelo, los cultivos o la industria" };
export const CONTROL: Record<string, string> = { ICOMO: "dirigir el control a los vertimientos de aguas residuales", ICOSUS: "revisar la erosión y los movimientos de tierra", ICOMI: "establecer en campo si el origen es natural o de una actividad" };

/** Qué clase de contaminación predomina en cada punto, con los índices ICO. */
export function porTipo(muestras: MuestraPunto[], lugar: string, fechas: string): Bloque | null {
  const puntos = [...Map.groupBy(muestras, (m) => m.codigo)].map(([codigo, ms]) => ({
    codigo,
    indices: INDICES.map((i) => {
      const valores = ms.filter((m) => m.parametro === i.codigo).map((m) => m.valor);
      return valores.length ? mediana(valores) : null;
    }),
  })).filter((p) => p.indices.some((x) => x !== null)).sort((a, b) => porPunto(a.codigo, b.codigo));
  if (!puntos.length) return null;
  const alto = (p: { indices: (number | null)[] }) => Math.max(...p.indices.map((x) => x ?? -1));
  if (puntos.length > MUCHOS) puntos.sort((a, b) => alto(b) - alto(a));
  const [mayor, segundo] = INDICES.map((i, k) => ({ ...i, veces: puntos.filter((p) => p.indices[k] !== null && p.indices[k] === Math.max(...p.indices.map((x) => x ?? -1))).length })).sort((a, b) => b.veces - a.veces);
  // Con empate entre dos tipos no se afirma que uno predomine.
  const predomina = !segundo || mayor.veces > segundo.veces;
  const primero = !predomina
    ? puntos.length === 1 ? "En el único punto evaluado, ningún tipo de contaminación tiene un índice superior a los demás." : `Entre ${puntos.length} puntos, ningún tipo de contaminación tiene el índice más alto en más puntos que los demás.`
    : puntos.length === 1 ? `En el único punto evaluado, el índice más alto es el de ${mayor.tipo}.` : `La ${mayor.tipo === "materia orgánica" ? "materia orgánica tiene" : "contaminación por " + mayor.tipo + " tiene"} el índice más alto en ${mayor.veces} de ${puntos.length} puntos.`;
  const altos = puntos.flatMap((p) => p.indices.flatMap((x, k) => (x !== null && x > 0.4 ? [{ codigo: p.codigo, x, tipo: INDICES[k].tipo }] : []))).sort((a, b) => b.x - a.x);
  return {
    vista: "agua",
    nombre: "Tipo de contaminación",
    icono: "Interpretación",
    titulo: `Tipo de contaminación en cada punto de ${lugar}`,
    fechas,
    algoritmo: "Índices de contaminación (ICO) de Ramírez, Restrepo y Viña, 1997",
    mide: "De 0, sin contaminación, a 1, contaminación muy alta. Es el valor central de las muestras del periodo.",
    objetivo: "Diferenciar si el agua se afecta por materia orgánica, por sólidos o por minerales, porque cada una tiene un origen y un control distintos.",
    columnas: ["Punto", ...INDICES.map((i) => i.columna)],
    filas: puntos.map((p) => [enPunto(p.codigo), ...p.indices.map((x): Celda => (x === null ? "Sin dato" : { texto: x.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), nota: gradoIco(x).nombre, fondo: gradoIco(x).fondo, tinta: gradoIco(x).texto }))]),
    lectura: partes(
      `${primero}${altos.length ? ` El valor más alto es de ${altos[0].tipo}, en ${altos[0].codigo} (${corrienteDe(altos[0].codigo).nombre}): contaminación ${gradoIco(altos[0].x).nombre.toLowerCase()}.` : " Ningún índice supera la categoría de contaminación baja."}`,
      altos.length ? (predomina ? `Por lo anterior, en ${lugar} predomina la afectación por ${mayor.tipo}, compatible con ${COMPATIBLE[mayor.codigo]}.` : `Por lo anterior, en ${lugar} no predomina un único tipo de contaminación.`) : `Por lo anterior, los puntos de ${lugar} presentan una contaminación baja según estos índices, en las fechas de muestreo.`,
      altos.length ? (predomina ? `En consecuencia, se recomienda ${CONTROL[mayor.codigo]}, en primer lugar aguas arriba de ${altos[0].codigo}.` : `En consecuencia, se recomienda iniciar el control aguas arriba de ${altos[0].codigo} y revisar en la tabla el índice de cada punto.`) : "En consecuencia, no se requiere una medida específica; se recomienda mantener el muestreo.",
    ),
    nota: "La materia orgánica proviene de aguas residuales y residuos vegetales o animales; los sólidos, de la erosión y las lluvias; los minerales disueltos, del suelo, los cultivos o la industria.",
  };
}

const JUNTO = ["COLIFORMESFECALES", "DBO5", "SOLIDOSSUSPENDIDOS"] as const;

/** Dos últimas campañas de cada punto: qué cambió en el agua cuando cambió el caudal. */
export function caudalYCalidad(muestras: MuestraPunto[], lugar: string): Bloque | null {
  const puntos = [...Map.groupBy(muestras, (m) => m.codigo)].flatMap(([codigo, ms]) => {
    const fechas = [...new Set(ms.filter((m) => m.parametro === "CAUDAL" && m.valor > 0).map((m) => m.fecha))].sort().slice(-2);
    if (fechas.length < 2) return [];
    const en = (parametro: string, fecha: string) => ms.find((m) => m.parametro === parametro && m.fecha === fecha);
    return [{ codigo, fechas, caudal: fechas.map((f) => en("CAUDAL", f)!.valor), otros: JUNTO.map((p) => fechas.map((f) => en(p, f))) }];
  }).sort((a, b) => porPunto(a.codigo, b.codigo));
  if (!puntos.length) return null;
  if (puntos.length > MUCHOS) puntos.sort((a, b) => b.caudal[1] / b.caudal[0] - a.caudal[1] / a.caudal[0]);
  type Resultado = Pick<MuestraPunto, "valor" | "menorQue">;
  const par = ([antes, ahora]: (Resultado | undefined)[]): Celda => {
    if (!ahora) return "Sin dato";
    if (!antes) return { texto: medido(ahora), nota: "Anterior: sin dato" };
    // Dos «menos de» no se comparan: solo se sabe que están por debajo del límite del laboratorio.
    const cambio = antes.menorQue && ahora.menorQue ? "" : ahora.valor > antes.valor ? ". Aumentó" : ahora.valor < antes.valor ? ". Disminuyó" : ". Sin cambio";
    return { texto: medido(ahora), nota: `Anterior: ${medido(antes)}${cambio}` };
  };
  const suben = puntos.filter((p) => p.caudal[1] > p.caudal[0]);
  const bajan = puntos.filter((p) => p.caudal[1] < p.caudal[0]).length;
  const comparables = suben.filter((p) => p.otros[0][0] && p.otros[0][1]);
  const peores = comparables.filter((p) => p.otros[0][1]!.valor > p.otros[0][0]!.valor);
  const cambio = puntos.map((p) => ({ ...p, veces: p.caudal[1] / p.caudal[0] })).sort((a, b) => b.veces - a.veces)[0];
  return {
    vista: "caudal",
    nombre: "Caudal y calidad del agua",
    icono: "Caudal",
    titulo: `Caudal y calidad del agua en las dos últimas muestras de ${lugar}`,
    algoritmo: "Comparación de las dos últimas muestras de cada punto",
    mide: "Caudal en L/s, coliformes fecales en NMP/100 mL, y DBO5 y sólidos suspendidos en mg/L, tomados el mismo día.",
    objetivo: "Identificar si la calidad del agua cambia cuando el caudal aumenta o disminuye.",
    columnas: ["Punto y muestras comparadas", "Caudal, L/s", "Coliformes fecales, NMP/100 mL", "DBO5, mg/L", "Sólidos suspendidos, mg/L"],
    filas: puntos.map((p) => [{ texto: p.codigo, nota: `Última: ${fechaTexto(p.fechas[1])}. Anterior: ${fechaTexto(p.fechas[0])}` }, par(p.caudal.map((valor) => ({ valor, menorQue: false }))), ...p.otros.map(par)]),
    lectura: partes(
      `${suben.length ? `Entre las dos últimas muestras, el caudal aumentó en ${deTotal(suben.length, puntos.length, "punto", "puntos")}${bajan ? ` y disminuyó en ${bajan}` : ""}.${cambio.veces > 1.1 ? ` El mayor aumento fue en ${cambio.codigo} (${corrienteDe(cambio.codigo).nombre}), de ${numero(cambio.caudal[0])} a ${numero(cambio.caudal[1])} L/s.` : ""}` : "Entre las dos últimas muestras, el caudal no aumentó en ningún punto."}${comparables.length ? (peores.length ? ` Con ese aumento, los coliformes fecales se incrementaron en ${deTotal(peores.length, comparables.length, "punto", "puntos")}.` : " Con ese aumento, los coliformes fecales no se incrementaron.") : ""}`,
      !comparables.length
        ? "Por lo anterior, estas muestras no permiten establecer qué ocurre con la calidad del agua cuando el caudal aumenta."
        : !peores.length
          ? "Por lo anterior, en estas muestras el aumento del caudal no estuvo acompañado de más coliformes fecales."
          : comparables.length >= 3 && peores.length * 2 > comparables.length
            ? "Por lo anterior, en la mayoría de los puntos hubo más coliformes fecales con más caudal, lo que es compatible con el arrastre de residuos del suelo por la lluvia."
            : "Por lo anterior, no se observa un comportamiento común entre el caudal y los coliformes fecales.",
      "En consecuencia, se recomienda muestrear en época seca y en época de lluvias antes de concluir una relación, porque dos muestras por punto no la demuestran.",
    ),
    nota: "Cada celda presenta el resultado de la última muestra y, debajo, el de la muestra anterior con el cambio entre las dos. «Menos de» indica un resultado inferior al mínimo que mide el laboratorio.",
  };
}

/** La carga de sólidos, nitrógeno y fósforo en cada punto, en su última muestra con caudal. La de DBO5 se evalúa aparte. */
export function cuatroCargas(muestras: MuestraPunto[], lugar: string): Bloque | null {
  const contaminantes = PARAMETROS_CARGA.filter((p) => p !== "DBO5");
  const de = contaminantes.map((parametro) => new Map(muestrasCarga(muestras, parametro).toSorted((a, b) => a.fecha.localeCompare(b.fecha)).map((m) => {
    const max = objetivoCarga(m.codigo, parametro);
    return [m.codigo, { ...m, kg: carga(m.caudal, m.concentracion), maxima: max === undefined ? null : carga(m.caudal, max), sobre: max === undefined || (m.menorQue && m.concentracion > max) ? null : m.concentracion > max }];
  })));
  const codigos = [...new Set(de.flatMap((x) => [...x.keys()]))].sort(porPunto);
  if (!codigos.length) return null;
  if (codigos.length > MUCHOS) codigos.sort((a, b) => (de[0].get(b)?.kg ?? -1) - (de[0].get(a)?.kg ?? -1));
  // Un «menos de» es un tope del laboratorio, no una medida: la mayor carga sale de las medidas.
  const mayores = contaminantes.flatMap((p, k) => {
    const medidas = [...de[k].values()].filter((x) => !x.menorQue);
    if (!medidas.length) return [];
    const alto = medidas.reduce((a, b) => (b.kg > a.kg ? b : a));
    return [`${nombreDe(p).toLowerCase()}, ${kilos(alto.kg)} kg/día en ${alto.codigo} (${corrienteDe(alto.codigo).nombre})`];
  });
  const conObjetivo = de.flatMap((x, k) => [...x.values()].filter((m) => m.sobre !== null).map((m) => ({ ...m, k })));
  const pasan = conObjetivo.filter((m) => m.sobre);
  return {
    vista: "carga",
    nombre: "Carga de sólidos, nitrógeno y fósforo",
    icono: "Carga contaminante",
    titulo: `Carga de sólidos suspendidos, nitrógeno y fósforo en cada punto de ${lugar}`,
    algoritmo: "Caudal × concentración × 0,0864, en la última muestra de cada punto",
    mide: "Kilogramos por día de sólidos suspendidos, nitrógeno y fósforo. La materia orgánica (DBO5) se evalúa en «Carga de materia orgánica».",
    objetivo: "Cuantificar estos contaminantes en cada corriente y comparar cada carga con su máxima, donde la CDMB la fija.",
    columnas: ["Punto y fecha de la muestra", ...contaminantes.map((p) => `${nombreDe(p)}, kg/día`)],
    filas: codigos.map((codigo) => {
      const suyas = de.map((x) => x.get(codigo));
      return [{ texto: codigo, nota: `${corrienteDe(codigo).nombre}, ${fechaTexto(suyas.reduce((m, x) => (x && x.fecha > m ? x.fecha : m), ""))}` }, ...suyas.map((x): Celda => (x ? {
        texto: `${x.menorQue ? "menos de " : ""}${kilos(x.kg)}`,
        nota: x.maxima === null ? "Sin objetivo de calidad" : x.sobre === null ? "No evaluable por el límite del laboratorio" : `${x.sobre ? "No cumple" : "Cumple"}. Máxima: ${kilos(x.maxima)}`,
        fondo: x.sobre === null ? undefined : x.sobre ? COLUMNA.pasa : COLUMNA.cabe,
      } : "Sin dato"))];
    }),
    lectura: conObjetivo.length
      ? pasan.length
        ? partes(
            `De ${conObjetivo.length} cargas evaluadas, ${pasan.length} ${pasan.length === 1 ? "supera" : "superan"} su carga máxima. ${[...Map.groupBy(pasan, (m) => m.k)].map(([k, ms]) => `${nombreDe(contaminantes[k])}: ${ms.length > NOMBRADOS ? plural(ms.length, "punto", "puntos") : enSuCorriente(ms.map((m) => m.codigo))}.`).join(" ")} ${textoFechas(pasan.map((m) => m.fecha))}.`,
            "Por lo anterior, en esos puntos la corriente transporta más de lo que admite su objetivo de calidad, con el caudal del día de la muestra.",
            "En consecuencia, se recomienda verificar los vertimientos aguas arriba de esos puntos y repetir la medición con caudal.",
          )
        : partes(
            `De ${conObjetivo.length} cargas evaluadas, ninguna supera su carga máxima.`,
            "Por lo anterior, el agua cumple el objetivo de calidad en esos contaminantes, con el caudal del día de la muestra.",
            "En consecuencia, no se requiere reducir la carga; se recomienda repetir la medición en época seca, cuando el caudal es menor.",
          )
      : partes(
          mayores.length ? `La mayor carga medida de cada contaminante es: ${mayores.join("; ")}.` : "Las concentraciones están por debajo de lo que mide el laboratorio en todos los puntos.",
          "Por lo anterior, estas cifras indican cuánto transporta cada corriente, pero no permiten evaluar el cumplimiento, porque estos tramos no tienen una carga máxima con la cual comparar.",
          "En consecuencia, se recomienda mantener la medición como línea base de comparación.",
        ),
    clave: [
      { nombre: "Cumple: la carga medida no supera la máxima", fondo: COLUMNA.cabe },
      { nombre: "No cumple: la carga medida supera la máxima", fondo: COLUMNA.pasa },
      { nombre: "Sin color: no hay una carga máxima con la cual comparar" },
    ],
    nota: "La carga máxima se calcula con el caudal de la muestra y la concentración máxima que la CDMB fija para cada tramo. «Sin objetivo de calidad» indica que los acuerdos y resoluciones de la CDMB no fijan ese contaminante para el tramo; el fósforo total no lo fija ninguno.",
  };
}

/** De cuándo son las muestras que se cuentan. */
const textoFechas = (fechas: string[]) => { const x = fechas.toSorted(); return x[0] === x.at(-1) ? `Muestras del ${fechaTexto(x[0])}` : `Muestras tomadas entre el ${fechaTexto(x[0])} y el ${fechaTexto(x.at(-1)!)}`; };

/** Qué parámetros cambiaron entre las dos fechas. */
export function avancePorParametro(puntos: PuntoAvance[], anios: string[], actual: string, lugar: string): Bloque | null {
  const comparados = anios.flatMap((anio) => { const c = avanceTotal(puntos, anio); return c ? [{ anio, c }] : []; });
  const ultimo = comparados.at(-1);
  if (!ultimo) return null;
  const xs = ultimo.c.parametros;
  // El mismo criterio de la vista: un cambio cuenta desde 10 puntos porcentuales.
  const [suben, bajan] = [xs.filter((x) => puntosDe(x) >= CAMBIO), xs.filter((x) => puntosDe(x) <= -CAMBIO)];
  const pocos = xs.some((x) => Math.min(x.antes[1], x.ahora[1]) < MINIMO);
  return {
    vista: "avance",
    nombre: "Avance por parámetro",
    icono: "Comportamiento mensual",
    titulo: `Cumplimiento por parámetro en ${lugar}, ${ultimo.anio} frente a ${actual}`,
    algoritmo: "Diferencia de cumplimiento con los mismos puntos en las dos fechas",
    mide: "Porcentaje de resultados que cumplen el objetivo de calidad en cada fecha. La diferencia va en puntos porcentuales.",
    objetivo: "Establecer qué parámetro explica la mejora o la desmejora.",
    columnas: ["Parámetro", ultimo.anio, actual, "Diferencia"],
    filas: xs.map((x) => [x.nombre, ...[x.antes, x.ahora].map((c): Celda => ({ texto: `${Math.floor(parte(c))} %`, nota: `${c[0]} de ${c[1]}`, barra: c[0] / c[1], fondo: claseAgua(c[0] / c[1]).fondo, alerta: c[1] > 0 && c[0] === 0 })), puntosDe(x) < 0 ? { texto: conSigno(puntosDe(x)), alerta: true } : conSigno(puntosDe(x))]),
    lectura: partes(
      `Entre ${ultimo.anio} y ${actual}, con los mismos puntos, ${suben.length ? `aumentó el cumplimiento de ${lista(suben.map((x) => `${enMinuscula(x.nombre)} (${textoCambio(x)})`))}` : "ningún parámetro aumentó su cumplimiento"}${bajan.length ? ` y disminuyó el de ${lista(bajan.map((x) => `${enMinuscula(x.nombre)} (${textoCambio(x)})`))}` : suben.length ? " y ningún parámetro lo redujo" : " ni lo redujo"}.`,
      `Por lo anterior, ${bajan.length ? "la calidad del agua desmejoró en los parámetros cuyo cumplimiento disminuyó" : suben.length ? "la calidad del agua mejoró en esos parámetros" : `no se observa un cambio de ${CAMBIO} puntos porcentuales o más`}.${pocos ? ` Algunos parámetros tienen menos de ${MINIMO} resultados en una de las dos fechas, y su diferencia no es concluyente.` : ""}`,
      bajan.length ? "En consecuencia, se recomienda revisar los puntos donde disminuyó el cumplimiento de esos parámetros y verificar la causa en campo." : "En consecuencia, se recomienda mantener el muestreo en la misma época del año para confirmar el comportamiento.",
    ),
  };
}

export type LluviaMensual = { mes: string; mm: number; normal: number };
const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;

/** Doce meses de lluvia y lo que se acumuló por debajo o por encima de lo normal. */
export function lluviaDelAnio(crudos: LluviaMensual[], lugar: string): Bloque | null {
  if (crudos.length < 6) return null;
  // En milímetros enteros, como se ven, para que la suma de la tabla cuadre.
  const meses = crudos.map((m) => ({ ...m, mm: Math.round(m.mm), normal: Math.round(m.normal) }));
  const total = meses.reduce((t, m) => t + m.mm, 0);
  const normal = meses.reduce((t, m) => t + m.normal, 0);
  const secos = meses.filter((m) => m.mm / m.normal < 0.8);
  const orden = meses.toSorted((a, b) => a.mm / a.normal - b.mm / b.normal);
  const tope = Math.max(...meses.flatMap((m) => [m.mm, m.normal]));
  let suma = 0;
  const filas = meses.map((m): Celda[] => {
    suma += m.mm - m.normal;
    const r = m.mm / m.normal;
    return [nombreMes(m.mes), { texto: `${entero(m.mm)} mm`, barra: m.mm / tope, fondo: r < 0.8 ? "#f0b27a" : r > 1.2 ? "#6fb3dc" : "#c9d9b7" }, `${entero(m.normal)} mm`, pct(r), `${suma > 0 ? "+" : suma < 0 ? "−" : ""}${entero(Math.abs(suma))} mm`];
  });
  return {
    vista: "lluvia",
    nombre: "Diferencia acumulada de lluvia",
    icono: "Lluvia",
    titulo: `Lluvia mes a mes en ${lugar} y diferencia acumulada`,
    fechas: `${nombreMes(meses[0].mes)} a ${nombreMes(meses.at(-1)!.mes)}`,
    algoritmo: "Suma acumulada de la diferencia entre la lluvia estimada y la normal de cada mes",
    mide: "Lluvia de cada mes estimada por satélite, frente a la normal 1991-2020 de ese mismo mes.",
    objetivo: "Establecer si la falta o el exceso de lluvia corresponde a un solo mes o es acumulado.",
    columnas: ["Mes", "Lluvia", "Normal del mes", "Parte de lo normal", "Diferencia acumulada"],
    filas,
    lectura: partes(
      `Precipitación acumulada en ${meses.length} meses: ${entero(total)} mm, el ${pct(total / normal)} de la normal (${entero(normal)} mm). ${secos.length ? `${secos.length === 1 ? "Un mes registró" : `${secos.length} meses registraron`} menos del 80 % de lo normal; el de mayor déficit fue ${nombreMes(orden[0].mes)}, con el ${pct(orden[0].mm / orden[0].normal)}.` : "Ningún mes registró menos del 80 % de lo normal."}`,
      total / normal < 0.8
        ? "Por lo anterior, hay un déficit de lluvia acumulado, que puede reducir el caudal de los ríos y quebradas."
        : total / normal > 1.2
          ? "Por lo anterior, hay un exceso de lluvia acumulado, que puede aumentar el caudal y el arrastre de sedimentos."
          : "Por lo anterior, la lluvia acumulada del periodo es normal, porque la diferencia no supera el 20 %.",
      total / normal < 0.8
        ? "En consecuencia, se recomienda medir el caudal, revisar las captaciones y reforzar la prevención de incendios."
        : total / normal > 1.2
          ? "En consecuencia, se recomienda medir el caudal y los sólidos suspendidos, y vigilar las márgenes de las corrientes."
          : "En consecuencia, no se requiere una medida adicional; se recomienda mantener el seguimiento mensual.",
    ),
  };
}

/** Los puntos de calor de todo el archivo, por vereda y por año. */
const SIN_VEREDA = "Fuera de las veredas registradas";
export function incendiosPorVereda(focos: PuntoIncendio[], lugar: string, { desde, hasta }: { desde: string; hasta: string }): Bloque | null {
  if (!focos.length) return null;
  const [primero, ultimo] = [Number(desde.slice(0, 4)), Number(hasta.slice(0, 4))];
  const anios = Array.from({ length: ultimo - primero + 1 }, (_, k) => String(primero + k));
  const dias = new Set(focos.map((f) => f.fecha)).size;
  const veredas = [...Map.groupBy(focos, (f) => f.vereda ?? SIN_VEREDA)].map(([vereda, xs]) => ({ vereda, xs })).sort((a, b) => b.xs.length - a.xs.length || a.vereda.localeCompare(b.vereda, "es"));
  const meses = [...Map.groupBy(focos, (f) => Number(f.fecha.slice(5, 7)))].map(([m, xs]) => ({ m, n: xs.length })).sort((a, b) => b.n - a.n);
  const MAX = 10;
  const conNombre = veredas.filter((v) => v.vereda !== SIN_VEREDA);
  const [mayor, otra] = conNombre;
  const sinVereda = focos.length - conNombre.reduce((t, v) => t + v.xs.length, 0);
  const destacada = mayor && mayor.xs.length > (otra?.xs.length ?? 1) ? mayor : null;
  return {
    vista: "incendios",
    nombre: "Puntos de calor por vereda",
    icono: "Incendios",
    titulo: `Puntos de calor de ${lugar} por vereda y año`,
    fechas: `${fechaTexto(desde)} a ${fechaTexto(hasta)}`,
    algoritmo: "Conteo de detecciones satelitales por vereda",
    mide: "Puntos detectados por el satélite NOAA-20 en todo el archivo disponible; no dependen del periodo elegido.",
    objetivo: "Identificar en qué veredas y en qué época del año se repiten, para dirigir allí la prevención.",
    columnas: ["Vereda", ...anios, "Total"],
    filas: veredas.slice(0, MAX).map(({ vereda, xs }) => [vereda, ...anios.map((a) => String(xs.filter((f) => f.fecha.startsWith(a)).length)), { texto: String(xs.length), barra: xs.length / veredas[0].xs.length, fondo: "#e9825f" }]),
    lectura: partes(
      `Puntos de calor en el archivo: ${focos.length}, ${focos.length === 1 ? "detectado" : "detectados"} en ${plural(dias, "día", "días")}${conNombre.length ? ` y ${plural(conNombre.length, "vereda", "veredas")}` : ""}.${destacada ? ` La vereda con más puntos es ${destacada.vereda}, con ${destacada.xs.length}.` : ""}${meses[0].n > 1 ? ` El mes con más detecciones es ${MESES[meses[0].m - 1]}, con ${meses[0].n}.` : ""}${sinVereda ? ` Por fuera de las veredas registradas, por ejemplo en la zona urbana: ${sinVereda}.` : ""}`,
      `Por lo anterior, ${destacada ? `en la vereda ${destacada.vereda} los posibles incendios se repiten con más frecuencia` : "ninguna vereda concentra los posibles incendios"}. Un punto de calor es un posible incendio, no confirmado${dias < focos.length ? ", y varios del mismo día pueden corresponder a un solo evento" : ""}.`,
      `En consecuencia, se recomienda ${destacada ? `dirigir la prevención a la vereda ${destacada.vereda}` : "mantener la prevención en las veredas de la tabla"}${meses[0].n > 1 ? `, antes de ${MESES[meses[0].m - 1]}` : ""}, y verificar en campo cada detección.`,
    ),
    nota: veredas.length > MAX ? `Se muestran las ${MAX} veredas con más puntos, de ${veredas.length}.` : undefined,
  };
}

/** La superficie de conservación de cada municipio y su parte en la de toda la jurisdicción. */
function territorioTotal(municipios: FilaMunicipio[]): Bloque | null {
  const suma = (k: "paramo" | "protegida" | "conservacion" | "hectareas") => municipios.reduce((t, x) => t + x[k], 0);
  const total = suma("conservacion");
  if (!total) return null;
  const filas = municipios.toSorted((a, b) => b.conservacion - a.conservacion);
  return {
    vista: "territorio",
    nombre: "Conservación del territorio",
    icono: "Panorama",
    titulo: "Páramo y áreas protegidas de la jurisdicción, por municipio",
    algoritmo: "Superposición de capas y participación de cada municipio en el total",
    mide: "Hectáreas de páramo y de áreas protegidas en cada municipio, y su participación en la superficie de conservación de la jurisdicción.",
    objetivo: "Identificar los municipios que concentran la superficie de conservación.",
    columnas: ["Municipio", "Páramo", "Áreas protegidas", "Conservación, sin contar doble", "Participación en la jurisdicción"],
    filas: filas.map((x) => [x.municipio, `${entero(x.paramo)} ha`, `${entero(x.protegida)} ha`, `${entero(x.conservacion)} ha`, { texto: x.conservacion ? pct(x.conservacion / total) : "0 %", barra: x.conservacion / total, fondo: "#8fcfae" }]),
    lectura: partes(
      `La jurisdicción tiene ${entero(total)} hectáreas en conservación, el ${pct(total / suma("hectareas"))} del territorio: ${entero(suma("paramo"))} son páramo y ${entero(suma("protegida"))}, áreas protegidas; la superficie común se cuenta una sola vez.`,
      `Por lo anterior, ${filas[0].municipio} es el municipio con mayor superficie de conservación: reúne el ${pct(filas[0].conservacion / total)} del total.`,
      `En consecuencia, se recomienda priorizar en ${filas[0].municipio} el seguimiento al uso del suelo en páramo y áreas protegidas.`,
    ),
  };
}

/** El aporte del municipio a la conservación de la jurisdicción. */
export function pesoTerritorial(municipios: FilaMunicipio[], municipio: string): Bloque | null {
  const f = municipios.find((x) => x.municipio === municipio);
  if (!f) return municipio ? null : territorioTotal(municipios);
  const capas = [["Páramo", "paramo"], ["Áreas protegidas", "protegida"], ...(f.paramo && f.protegida ? [["Las dos, sin contar doble", "conservacion"] as const] : [])] as const;
  const temas = capas.map(([nombre, k]) => ({ nombre, ha: f[k], parte: f[k] / f.hectareas, puesto: municipios.filter((x) => x[k] > f[k]).length + 1 }));
  const [paramo] = temas;
  return {
    vista: "territorio",
    nombre: "Conservación del territorio",
    icono: "Panorama",
    titulo: `Páramo y áreas protegidas de ${municipio}`,
    algoritmo: "Superposición de capas y comparación entre los 13 municipios",
    mide: "Hectáreas de páramo y de áreas protegidas dentro del municipio, y la parte de su territorio que ocupan.",
    objetivo: "Dimensionar la responsabilidad del municipio en la protección del páramo y de las áreas protegidas.",
    columnas: ["Superficie", "Hectáreas", `Parte del territorio de ${municipio}`, "Lugar entre los 13 municipios"],
    filas: temas.map((t) => [
      t.nombre,
      entero(t.ha),
      { texto: pct(t.parte), barra: t.parte, fondo: "#8fcfae" },
      t.ha ? { texto: `${t.puesto}.º`, nota: t.puesto === 1 ? "el que más hectáreas tiene" : undefined } : "No tiene",
    ]),
    lectura: partes(
      `${municipio} tiene ${entero(f.hectareas)} hectáreas; ${paramo.ha ? `${entero(paramo.ha)} son páramo` : "no tiene páramo"}${f.protegida ? ` y ${entero(f.protegida)} son áreas protegidas` : " y no tiene áreas protegidas"}.${paramo.ha && paramo.puesto === 1 ? " Es la mayor extensión de páramo entre los municipios de la jurisdicción." : ""}`,
      paramo.ha
        ? "Por lo anterior, el municipio tiene zonas que retienen el agua y la liberan gradualmente en época seca."
        : f.protegida
          ? "Por lo anterior, su aporte a la conservación de la jurisdicción está en las áreas protegidas."
          : "Por lo anterior, el municipio no aporta superficie de páramo ni de áreas protegidas.",
      paramo.ha
        ? "En consecuencia, se recomienda controlar el uso del suelo en el páramo, porque de él depende el caudal de las corrientes que nacen allí."
        : f.protegida
          ? "En consecuencia, se recomienda hacer seguimiento al uso del suelo dentro de las áreas protegidas."
          : "En consecuencia, no se requiere seguimiento en este tema.",
    ),
    nota: f.paramo && f.protegida ? "Un mismo terreno puede ser páramo y área protegida a la vez. En la última fila se cuenta una sola vez." : undefined,
  };
}

/** Todo lo que incumple en cada punto, no solo el parámetro más alejado. */
export function motivosPorPunto(muestras: MuestraPunto[], lugar: string, fechas: string): Bloque | null {
  const puntos = [...Map.groupBy(muestras, (m) => m.codigo)].flatMap(([codigo, ms]) => {
    const objetivos = Object.entries(tramoDe(codigo)?.objetivos ?? {});
    const evaluados = objetivos.flatMap(([parametro, objetivo]) => {
      const r = cumplimiento(ms.filter((m) => m.parametro === parametro), objetivo);
      return r.total ? [{ parametro, ...r }] : [];
    });
    if (!evaluados.length) return [];
    const veces = (s: "siempre" | "aveces") => evaluados.filter((x) => (s === "siempre" ? x.cumplen === 0 : x.cumplen > 0 && x.cumplen < x.total)).map((x) => nombreDe(x.parametro));
    return [{ codigo, siempre: veces("siempre"), aveces: veces("aveces"), campanas: new Set(ms.map((m) => m.fecha)).size, ultima: ms.reduce((u, m) => (m.fecha > u ? m.fecha : u), "") }];
  }).sort((a, b) => b.siempre.length - a.siempre.length || b.aveces.length - a.aveces.length || porPunto(a.codigo, b.codigo));
  if (!puntos.length) return null;
  const persistentes = puntos.filter((p) => p.siempre.length && p.campanas > 1);
  const sin = puntos.filter((p) => !p.siempre.length && !p.aveces.length);
  return {
    vista: "zonas",
    nombre: "Parámetros por verificar en cada punto",
    icono: "Zonas por visitar",
    titulo: `Parámetros por verificar en cada punto de ${lugar}`,
    fechas,
    algoritmo: "Persistencia del incumplimiento en las muestras del periodo",
    mide: "Los parámetros que no cumplen su objetivo en ninguna muestra del punto y los que no lo cumplen en algunas.",
    objetivo: "Definir, antes de la visita, los parámetros por verificar en cada punto.",
    columnas: ["Punto", "Muestras", "Incumplen en todas las muestras", "Incumplen en algunas muestras"],
    filas: puntos.map((p) => [enPunto(p.codigo), { texto: String(p.campanas), nota: `${p.campanas === 1 ? "del" : "la última, del"} ${fechaTexto(p.ultima)}` }, p.siempre.length ? lista(p.siempre) : "Ninguno", p.aveces.length ? lista(p.aveces) : "Ninguno"]),
    lectura: partes(
      `${persistentes.length ? `${persistentes.length} de ${plural(puntos.length, "punto", "puntos")} ${persistentes.length === 1 ? "incumple" : "incumplen"} el mismo parámetro en todas sus muestras${persistentes.length > NOMBRADOS ? "; la tabla los presenta en primer lugar" : `: ${enSuCorriente(persistentes.map((p) => p.codigo))}`}.` : "Ningún punto con dos o más muestras incumple un parámetro en todas ellas."}${sin.length ? ` Cumplen todos los objetivos evaluados: ${sin.length > NOMBRADOS ? `${sin.length} de ${puntos.length}` : enSuCorriente(sin.map((p) => p.codigo))}.` : ""}`,
      persistentes.length
        ? "Por lo anterior, en esos puntos el incumplimiento es persistente, lo que es compatible con una causa permanente."
        : sin.length === puntos.length
          ? "Por lo anterior, los puntos evaluados cumplen los objetivos de calidad en las fechas de muestreo."
          : puntos.some((p) => p.campanas > 1)
            ? "Por lo anterior, los incumplimientos se presentan en algunas muestras y no en todas, lo que es compatible con situaciones temporales, como la lluvia o descargas que no son continuas."
            : "Por lo anterior, con una sola muestra por punto no es posible establecer si el incumplimiento es persistente.",
      persistentes.length
        ? "En consecuencia, se recomienda visitar primero esos puntos y verificar los parámetros de la tabla."
        : sin.length === puntos.length
          ? "En consecuencia, no se requiere visita por calidad del agua; se recomienda mantener el muestreo."
          : "En consecuencia, se recomienda repetir el muestreo y verificar en campo los parámetros de la tabla.",
    ),
  };
}

const LLUVIA = "Lluvia frente a lo normal";
type Tema = { nombre: string; /** Cómo se dice en la lectura. Null si tener más o menos no es mejor ni peor. */ corto: string | null; de: (x: FilaMunicipio) => number | null; texto: (n: number) => string; orden: string; mayor: boolean };

/** Para toda la jurisdicción: el municipio con el valor más alto y el del más bajo de cada cifra. */
function extremos(temas: Tema[], municipios: FilaMunicipio[], total: FilaMunicipio): Bloque | null {
  const filas = temas.flatMap((t) => {
    const general = t.de(total);
    const xs = municipios.flatMap((x) => { const n = t.de(x); return n === null ? [] : [{ m: x.municipio, n }]; }).sort((a, b) => b.n - a.n);
    if (general === null || xs.length < 2) return [];
    const con = (v: number) => { const iguales = xs.filter((x) => t.texto(x.n) === t.texto(v)); return { texto: t.texto(v), nota: iguales.length > 3 ? plural(iguales.length, "municipio", "municipios") : lista(iguales.map((x) => x.m)) }; };
    return [{ t, general, n: xs.length, alto: con(xs[0].n), bajo: con(xs.at(-1)!.n) }];
  });
  if (!filas.length) return null;
  const con = filas.filter((x) => x.t.corto);
  const lado = (x: (typeof filas)[number], bueno: boolean) => (x.t.mayor === bueno ? x.alto : x.bajo);
  return {
    vista: "relieve",
    nombre: "Comparación entre municipios",
    icono: "Municipio",
    titulo: "Comparación entre los municipios de la jurisdicción",
    algoritmo: "Valor de la jurisdicción y valores extremos entre los municipios con dato",
    mide: "La misma cifra calculada para el conjunto de los 13 municipios y para cada uno.",
    objetivo: "Identificar los municipios con el valor más alto y el más bajo en cada tema.",
    columnas: ["Tema", "Jurisdicción", "Valor más alto", "Valor más bajo", "Municipios con dato"],
    filas: filas.map((x) => [x.t.nombre, x.t.texto(x.general), x.alto, x.bajo, `${x.n} de ${municipios.length}`]),
    lectura: partes(
      `${con.map((x) => `${x.t.nombre}: el valor más favorable (${lado(x, true).texto}) corresponde a ${lado(x, true).nota}, y el menos favorable (${lado(x, false).texto}), a ${lado(x, false).nota}.`).join(" ")}`,
      `Por lo anterior, frente al resto de la jurisdicción requieren atención: ${lista(con.map((x) => `${lado(x, false).nota} en ${x.t.corto}`))}.`,
      "En consecuencia, se recomienda priorizar en cada tema el municipio con el valor menos favorable.",
    ),
  };
}
/** Cada cifra del municipio junto a la de la jurisdicción y su lugar entre los 13. Sin municipio, los extremos de cada cifra. */
export function frenteAJurisdiccion(municipios: FilaMunicipio[], total: FilaMunicipio, municipio: string): Bloque | null {
  const f = municipios.find((x) => x.municipio === municipio);
  if (!f && municipio) return null;
  const temas: Tema[] = [
    { nombre: "Cumplimiento de los objetivos de calidad", corto: "el cumplimiento de los objetivos de calidad", de: (x) => (x.agua?.evaluados ? x.agua.cumplen / x.agua.evaluados : null), texto: (n) => `${Math.floor(n * 100)} %`, orden: "de mayor a menor cumplimiento", mayor: true },
    { nombre: "ICA7 del agua, valor central", corto: "la calidad del agua (ICA7)", de: (x) => x.agua?.mediana ?? null, texto: (n) => n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), orden: "de mejor a peor calidad", mayor: true },
    { nombre: LLUVIA, corto: null, de: (x) => (x.lluvia ? x.lluvia.mm / x.lluvia.normal : null), texto: pct, orden: "de más a menos lluvia", mayor: true },
    { nombre: "Puntos de calor por 10.000 hectáreas", corto: "los puntos de calor por superficie", de: (x) => (x.incendios === null ? null : (x.incendios / x.hectareas) * 10_000), texto: (n) => numero(Math.round(n * 10) / 10), orden: "de menos a más puntos de calor", mayor: false },
    { nombre: "Parte del territorio en páramo", corto: null, de: (x) => x.paramo / x.hectareas, texto: pct, orden: "de más a menos páramo", mayor: true },
  ];
  if (!f) return extremos(temas, municipios, total);
  const filas = temas.flatMap((t) => {
    const [propio, general] = [t.de(f), t.de(total)];
    const todos = municipios.flatMap((x) => t.de(x) ?? []);
    if (propio === null || general === null || todos.length < 2) return [];
    return [{ ...t, propio, general, puesto: todos.filter((x) => (t.mayor ? x > propio : x < propio)).length + 1, de13: todos.length }];
  });
  if (!filas.length) return null;
  const lluvia = filas.find((x) => x.nombre === LLUVIA);
  const [mejor, peor] = [1, -1].map((s) => filas.filter((x) => s * (x.propio - x.general) * (x.mayor ? 1 : -1) > 0).flatMap((x) => x.corto ?? []));
  return {
    vista: "relieve",
    nombre: "Comparación entre municipios",
    icono: "Municipio",
    titulo: `${municipio} frente a la jurisdicción`,
    algoritmo: "Comparación con el valor de la jurisdicción y orden entre los municipios con dato",
    mide: "La misma cifra calculada para el municipio y para el conjunto de los 13 municipios.",
    objetivo: "Identificar los temas en los que el municipio presenta una condición más o menos favorable que el conjunto.",
    columnas: ["Tema", municipio, "Jurisdicción", "Lugar entre los municipios"],
    filas: filas.map((x) => [x.nombre, x.texto(x.propio), x.texto(x.general), { texto: `${x.puesto}.º de ${x.de13}`, nota: x.orden }]),
    lectura: partes(
      `Frente a la jurisdicción, ${municipio} ${mejor.length ? `presenta una condición más favorable en ${lista(mejor)}${peor.length ? ` y menos favorable en ${lista(peor)}` : " y ninguna menos favorable"}` : peor.length ? `no presenta una condición más favorable; su condición es menos favorable en ${lista(peor)}` : "no presenta una condición más favorable ni menos favorable"}.${lluvia && lluvia.texto(lluvia.propio) !== lluvia.texto(lluvia.general) ? ` La precipitación fue el ${lluvia.texto(lluvia.propio)} de la normal en el municipio y el ${lluvia.texto(lluvia.general)} en la jurisdicción.` : ""}`,
      peor.length ? `Por lo anterior, el municipio requiere atención, frente al conjunto, en ${lista(peor)}.` : "Por lo anterior, el municipio no presenta una condición menos favorable que el conjunto en los temas comparados.",
      peor.length ? "En consecuencia, se recomienda revisar en la ficha los análisis de esos temas y priorizar allí las visitas." : "En consecuencia, se recomienda mantener el seguimiento.",
    ),
  };
}

/** Los análisis de la ficha, en su orden. Todo lugar trae los mismos: el que no tiene datos lo dice. */
const faltan = (resultado: string, seguimiento = "En consecuencia, para evaluarlo se requiere ampliar el periodo consultado o programar la medición."): Partes => partes(resultado, "Por lo anterior, este análisis no permite evaluar este tema en el lugar y las fechas elegidas.", seguimiento);
const LISTA: { nombre: string; vista: ClaveVista; icono: string; sin: (lugar: string) => Partes }[] = [
  { nombre: "Comparación entre municipios", vista: "relieve", icono: "Municipio", sin: (l) => faltan(`Sin cifras comparables de ${l} en el periodo.`) },
  { nombre: "Parámetros por verificar en cada punto", vista: "zonas", icono: "Zonas por visitar", sin: (l) => faltan(`Sin puntos de ${l} con muestras y objetivo de calidad en el periodo.`) },
  { nombre: "Cumplimiento por parámetro", vista: "agua", icono: "Objetivos de calidad", sin: (l) => faltan(`Sin puntos de ${l} con muestras y objetivo de calidad en el periodo.`) },
  { nombre: "Tipo de contaminación", vista: "agua", icono: "Interpretación", sin: (l) => faltan(`Sin muestras de ${l} con las variables que requieren los índices de contaminación en el periodo.`) },
  { nombre: "Avance por parámetro", vista: "avance", icono: "Comportamiento mensual", sin: (l) => faltan(`Sin puntos de ${l} con objetivo de calidad medidos en las dos fechas.`) },
  { nombre: "Carga de sólidos, nitrógeno y fósforo", vista: "carga", icono: "Carga contaminante", sin: (l) => faltan(`Sin muestras de ${l} con caudal y concentración en el periodo.`) },
  { nombre: "Caudal y calidad del agua", vista: "caudal", icono: "Caudal", sin: (l) => faltan(`Sin puntos de ${l} con dos muestras con caudal en el periodo.`) },
  { nombre: "Diferencia acumulada de lluvia", vista: "lluvia", icono: "Lluvia", sin: () => faltan("Sin los seis meses completos de lluvia satelital que requiere el cálculo.") },
  { nombre: "Puntos de calor por vereda", vista: "incendios", icono: "Incendios", sin: (l) => partes(`Sin puntos de calor detectados por satélite en ${l} en todo el archivo.`, "Por lo anterior, no hay registro satelital de posibles incendios en este lugar.", "En consecuencia, se recomienda mantener el seguimiento, porque un incendio pequeño o cubierto por nubes puede no ser detectado.") },
  { nombre: "Conservación del territorio", vista: "territorio", icono: "Panorama", sin: (l) => partes(`Sin superficie de páramo ni de áreas protegidas en ${l}.`, "Por lo anterior, este lugar no aporta superficie de conservación a la jurisdicción.", "En consecuencia, no se requiere seguimiento en este tema.") },
];

export function listaCompleta(bloques: (Bloque | null)[], lugar: string): Bloque[] {
  return LISTA.map((x) => bloques.find((b) => b?.nombre === x.nombre) ?? { vista: x.vista, nombre: x.nombre, icono: x.icono, titulo: `${x.nombre} en ${lugar}`, algoritmo: "", mide: "", objetivo: "", columnas: [], filas: [], lectura: x.sin(lugar) });
}
