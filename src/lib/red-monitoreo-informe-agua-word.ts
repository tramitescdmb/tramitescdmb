import { AlignmentType, Paragraph, type Table } from "docx";
import { ChartRun } from "docx/charts";
import { categoriaAgua, CATEGORIAS_AGUA, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { estadoIcotro, ESTADOS_ICOTRO, gradoIco, GRADOS_ICO, notaFosforo, textoFosforo } from "@/lib/red-monitoreo-ico";
import { PESOS_ICA7 } from "@/lib/red-monitoreo-ica7";
import { nombrePeriodo, periodoEnFrase } from "@/lib/red-monitoreo-informe";
import { cuentasIca7, ICOS, lecturaIca7, lecturaIcos, lecturaObjetivos, tituloInformeAgua, type InformeAgua, type PuntoInforme } from "@/lib/red-monitoreo-informe-agua";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { claseCumplimiento } from "@/lib/red-monitoreo-rios";
import { corta, documentoWord, firmas, hex, nota, numerador, parrafo, portada, tabla, titulo, vineta, type Celda, lectura } from "@/lib/red-monitoreo-word";

const MAX_MUESTRAS_ANEXO = 600;
const SIN_DATO: Celda = { texto: "ND", color: "78716C" };
const CORTOS: Record<string, string> = { OD: "Oxígeno disuelto", DBO5: "DBO5", DQO: "DQO", SOLIDOSSUSPENDIDOS: "Sólidos suspendidos", PH: "pH", NITRATOS: "Nitratos", COLIFORMESFECALES: "Coliformes fecales" };

const VARIABLES_ICA7: [string, string, keyof typeof PESOS_ICA7][] = [
  ["Oxígeno disuelto", "% de saturación", "oxigeno"],
  ["Sólidos suspendidos totales", "mg/L", "sst"],
  ["Demanda química de oxígeno (DQO)", "mg/L", "dqo"],
  ["Conductividad eléctrica", "µS/cm", "conductividad"],
  ["Relación nitrógeno total / fósforo total", "Adimensional", "nitrogenoFosforo"],
  ["pH", "Unidades de pH", "ph"],
  ["Coliformes fecales", "NMP/100 mL", "coliformes"],
];

const FORMULAS_ICO = [
  ["ICOMI", "Conductividad (µS/cm)", "log₁₀ I = -3,26 + 1,34 log₁₀(conductividad)", "Mayor de 270: I = 1"],
  ["ICOMI", "Dureza (mg/L)", "log₁₀ I = -9,09 + 4,40 log₁₀(dureza)", "Menor de 30: I = 0. Mayor de 110: I = 1"],
  ["ICOMI", "Alcalinidad (mg/L)", "I = -0,25 + 0,005 alcalinidad", "Menor de 50: I = 0. Mayor de 250: I = 1"],
  ["ICOMO", "DBO5 (mg/L)", "I = -0,05 + 0,70 log₁₀(DBO5)", "Menor de 2: I = 0. Mayor de 30: I = 1"],
  ["ICOMO", "Coliformes totales (NMP/100 mL)", "I = -1,44 + 0,56 log₁₀(coliformes)", "Menor de 500: I = 0. Mayor de 20.000: I = 1"],
  ["ICOMO", "Oxígeno disuelto (% de saturación)", "I = 1 - 0,01 oxígeno", "Mayor de 100: I = 0"],
  ["ICOSUS", "Sólidos suspendidos (mg/L)", "I = -0,02 + 0,003 sólidos", "Menor de 10: I = 0. Mayor de 340: I = 1"],
];

const pintada = (texto: string, k: { fondo: string; texto: string }): Celda => ({ texto, fondo: hex(k.fondo), color: hex(k.texto), negrita: true });
const celdaIca7 = (v: number | null): Celda => (v === null ? SIN_DATO : pintada(textoIca7(v), CATEGORIAS_AGUA[categoriaAgua(v)]));
const celdaIco = (v: number | null, conGrado = false): Celda => (v === null ? SIN_DATO : pintada(conGrado ? `${textoIca7(v)} ${gradoIco(v).nombre}` : textoIca7(v), gradoIco(v)));
const celdaIcotro = (v: number | null, conValor = false): Celda => (v === null ? SIN_DATO : pintada(conValor ? `${estadoIcotro(v).nombre} (${textoFosforo(v)})` : estadoIcotro(v).nombre, estadoIcotro(v)));

function graficaIca7(puntos: PuntoInforme[]): Paragraph {
  const corrientes = [...Map.groupBy(puntos.filter((p) => p.ica7), (p) => p.corriente.nombre)].reverse();
  const cuentas = corrientes.map(([, xs]) => cuentasIca7(xs));
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [
      new ChartRun({
        type: "bar",
        stacking: "stacked",
        gapWidth: 45,
        transformation: { width: 660, height: Math.min(540, 110 + corrientes.length * 26) },
        categories: corrientes.map(([nombre]) => nombre),
        categoryAxis: { font: { size: corrientes.length > 18 ? 7 : 9 } },
        series: CATEGORIAS_AGUA.map((k, i) => ({ name: `${k.nombre} (${k.rango})`, values: cuentas.map((c) => c[i] || null), color: hex(k.fondo) })),
        valueAxis: { minimum: 0, interval: 1, title: "Puntos de monitoreo" },
        chartArea: { border: "none" },
        altText: { name: "Puntos por categoría del ICA7", description: "Número de puntos de monitoreo en cada categoría del ICA7 promedio, por corriente." },
      }),
    ],
  });
}

export async function informeAguaWord(informe: InformeAgua): Promise<Buffer> {
  const { rango, tipo, periodo, puntos, muestras, evaluables, anteriores } = informe;
  const pieTabla = numerador("Tabla");
  const pieFigura = numerador("Figura");
  const corrientes = new Set(puntos.map((p) => p.corriente.nombre)).size;
  const jornadas = puntos.reduce((s, p) => s + p.fechas.length, 0);
  const conMunicipio = puntos.some((p) => p.municipio);
  const conIca7 = puntos.filter((p) => p.ica7);
  const conIco = puntos.filter((p) => p.fosforo || ICOS.some((i) => p.icos[i.codigo]));
  const evaluados = puntos.filter((p) => p.cumplimiento.some(Boolean));
  const usados = evaluables.map((e, i) => ({ ...e, i })).filter((e) => evaluados.some((p) => p.cumplimiento[e.i]));
  const anio = (r: { desde: string; hasta: string }) => (r.desde.slice(0, 4) === r.hasta.slice(0, 4) ? r.desde.slice(0, 4) : `${r.desde.slice(0, 4)}-${r.hasta.slice(2, 4)}`);

  const cuerpo: (Paragraph | Table)[] = [
    ...portada(tituloInformeAgua(tipo), periodo, "Red de monitoreo de corrientes hídricas"),

    titulo("1. Objeto", 1),
    parrafo(
      `Presentar la calidad del agua de las corrientes hídricas monitoreadas por la CDMB entre el ${fechaTexto(rango.desde)} y el ${fechaTexto(rango.hasta)}, con el índice de calidad del agua de siete variables (ICA7) del IDEAM, los índices de contaminación ICOMI, ICOMO, ICOSUS e ICOTRO y el cumplimiento de los objetivos de calidad.`,
    ),

    titulo("2. Alcance", 1),
    parrafo(`El informe comprende ${jornadas.toLocaleString("es-CO")} ${jornadas === 1 ? "muestreo" : "muestreos"} en ${puntos.length} ${puntos.length === 1 ? "punto" : "puntos"} de ${corrientes} ${corrientes === 1 ? "corriente o grupo" : "corrientes o grupos"} de afluentes. El ICA7 exige siete variables en la misma muestra: se calculó en ${puntos.reduce((s, p) => s + (p.ica7?.muestras ?? 0), 0).toLocaleString("es-CO")} muestras de ${conIca7.length} puntos.`),
    pieTabla("Puntos de monitoreo"),
    tabla(
      conMunicipio ? [2.6, 1.1, 4, 1.6, 1.1] : [2.6, 1.1, 4, 1.1],
      ["Corriente", "Punto", "Nombre", ...(conMunicipio ? ["Municipio"] : []), "Muestreos"],
      puntos.map((p) => [p.corriente.nombre, p.codigo, p.nombre, ...(conMunicipio ? [p.municipio ?? "Sin registro"] : []), String(p.fechas.length)]),
      { izquierda: 3, tamano: 16 },
    ),

    titulo("3. Metodología", 1),
    vineta("Los datos provienen de la base de datos institucional del monitoreo de corrientes. Los índices se calculan para cada muestra y se promedian por punto."),
    vineta("Cada índice se calcula solo en las muestras que tienen todas sus variables. ND: no disponible."),
    vineta("Los valores reportados por debajo del límite de cuantificación se usan con el valor de ese límite."),
    titulo("3.1. Índice de calidad del agua, ICA7", 2),
    parrafo("El ICA7 es la suma ponderada de siete subíndices, según la hoja metodológica del IDEAM «Índice de calidad del agua en corrientes superficiales». Va de 0 a 1."),
    pieTabla("Variables y pesos del ICA7"),
    tabla([4, 2, 1], ["Variable", "Unidad", "Peso"], VARIABLES_ICA7.map(([n, u, k]) => [n, u, textoIca7(PESOS_ICA7[k])])),
    pieTabla("Categorías del ICA7"),
    tabla([1.4, 1.4, 4], ["Rango", "Categoría", "Descripción"], [...CATEGORIAS_AGUA].reverse().map((k) => [k.rango, pintada(k.nombre, k), k.lectura])),
    titulo("3.2. Índices de contaminación, ICO", 2),
    parrafo(
      "Los índices de contaminación corresponden a la metodología colombiana de Ramírez, Restrepo y Viña (1997), «Cuatro índices de contaminación para caracterización de aguas continentales». El ICOMI mide la mineralización, el ICOMO la materia orgánica y el ICOSUS los sólidos suspendidos. El ICOMI y el ICOMO son el promedio de tres subíndices (I). El ICOTRO define el estado trófico con el fósforo total.",
    ),
    pieTabla("Cálculo de los índices de contaminación"),
    tabla([1, 2.6, 3.6, 3], ["Índice", "Variable", "Subíndice (I)", "Límites"], FORMULAS_ICO, { izquierda: 4, tamano: 16 }),
    pieTabla("Grado de contaminación del ICOMI, el ICOMO y el ICOSUS"),
    tabla([1, 1], ["Rango", "Contaminación"], GRADOS_ICO.map((k) => [k.rango, pintada(k.nombre, k)])),
    pieTabla("Estado trófico del ICOTRO"),
    tabla([1, 1], ["Fósforo total (mg/L)", "Estado"], ESTADOS_ICOTRO.map((k) => [k.rango, pintada(k.nombre, k)])),

    titulo("4. Resultados", 1),
    titulo("4.1. Índice de calidad del agua, ICA7", 2),
    ...lectura(lecturaIca7(informe)),
  ];

  if (conIca7.length > 0) {
    cuerpo.push(
      pieFigura("Puntos por categoría del ICA7 promedio en cada corriente"),
      graficaIca7(puntos),
      pieTabla("ICA7 por punto de monitoreo"),
      tabla(
        [2.6, 1.1, 1, 1.4, 1, 1.5, 1],
        ["Corriente", "Punto", "ICA7 promedio", "Categoría", "ICA7 mínimo", "Fecha del mínimo", "Muestras"],
        conIca7.map(({ corriente, codigo, ica7 }) => [corriente.nombre, codigo, celdaIca7(ica7!.media), CATEGORIAS_AGUA[categoriaAgua(ica7!.media)].nombre, celdaIca7(ica7!.minimo.valor), corta(ica7!.minimo.fecha), String(ica7!.muestras)]),
        { izquierda: 2, tamano: 16 },
      ),
    );
    const comparados = conIca7.filter((p) => p.anteriores.some((v) => v !== null));
    if (comparados.length > 0) {
      cuerpo.push(
        pieTabla(`ICA7 promedio en ${tipo === "anual" ? "los años anteriores" : "el mismo periodo de años anteriores"}`),
        tabla(
          [2.6, 1.1, ...anteriores.map(() => 1), 1],
          ["Corriente", "Punto", ...anteriores.map(anio), anio(rango)],
          comparados.map((p) => [p.corriente.nombre, p.codigo, ...p.anteriores.map(celdaIca7), celdaIca7(p.ica7!.media)]),
          { izquierda: 2, tamano: 16 },
        ),
        nota("ND: sin muestras con las siete variables."),
      );
    }
  }

  cuerpo.push(titulo("4.2. Índices de contaminación, ICOMI, ICOMO, ICOSUS e ICOTRO", 2), ...lectura(lecturaIcos(informe)));
  if (conIco.length > 0) {
    cuerpo.push(
      pieTabla("Índices de contaminación promedio por punto de monitoreo"),
      tabla(
        [2.3, 1, 1.35, 1.35, 1.35, 1.9],
        ["Corriente", "Punto", "ICOMI", "ICOMO", "ICOSUS", "ICOTRO (fósforo total, mg/L)"],
        conIco.map((p) => [p.corriente.nombre, p.codigo, ...ICOS.map((i) => celdaIco(p.icos[i.codigo]?.media ?? null, true)), celdaIcotro(p.fosforo?.media ?? null, true)]),
        { izquierda: 2, tamano: 15, margen: 40 },
      ),
      nota("ND: sin muestras con todas las variables del índice."),
    );
  }

  cuerpo.push(titulo("4.3. Cumplimiento de los objetivos de calidad", 2), ...lectura(lecturaObjetivos(informe)));
  if (evaluados.length > 0) {
    cuerpo.push(
      pieTabla("Muestras que cumplen el objetivo de calidad del tramo"),
      tabla(
        [2.3, 1.05, 0.8, ...usados.map(() => 1.2)],
        ["Corriente", "Punto", "Tramo", ...usados.map((e) => CORTOS[e.codigo])],
        evaluados.map((p) => [
          p.corriente.nombre,
          p.codigo,
          p.tramo!.clave,
          ...usados.map((e): Celda => {
            const c = p.cumplimiento[e.i];
            return c ? pintada(`${c.cumplen} de ${c.total}`, claseCumplimiento(c.cumplen, c.total)) : "";
          }),
        ]),
        { izquierda: 2, tamano: 14, margen: 40 },
      ),
      nota(`Verde: cumplen todas las muestras. Amarillo: cumple la mitad o más. Rojo: cumple menos de la mitad. En blanco: el tramo no tiene objetivo para el parámetro o no hay muestras. Normas: ${[...new Set(evaluados.map((p) => p.tramo!.norma))].join(", ")}.`),
    );
  }

  const cuentas = cuentasIca7(puntos);
  cuerpo.push(titulo("5. Conclusiones", 1));
  if (conIca7.length > 0) {
    cuerpo.push(vineta(`ICA7: ${cuentas[3] + cuentas[4]} de ${conIca7.length} puntos están en categoría Buena o Aceptable, ${cuentas[2]} en Regular y ${cuentas[0] + cuentas[1]} en Mala o Muy mala.`));
  }
  for (const { codigo, nombre } of ICOS) {
    const con = puntos.filter((p) => p.icos[codigo]);
    const altos = con.filter((p) => GRADOS_ICO.indexOf(gradoIco(p.icos[codigo]!.media)) >= 3).length;
    if (con.length > 0) cuerpo.push(vineta(`${codigo}: ${altos} de ${con.length} puntos ${altos === 1 ? "tiene" : "tienen"} contaminación Alta o Muy alta por ${nombre}.`));
  }
  const conFosforo = puntos.filter((p) => p.fosforo);
  if (conFosforo.length > 0) cuerpo.push(vineta(`ICOTRO: ${conFosforo.filter((p) => ESTADOS_ICOTRO.indexOf(estadoIcotro(p.fosforo!.media)) >= 2).length} de ${conFosforo.length} puntos están en estado Eutrófico o Hipereutrófico.${notaFosforo(conFosforo.map((p) => p.fosforo!.media))}`));
  if (evaluados.length > 0) cuerpo.push(vineta(`Objetivos de calidad: ${lecturaObjetivos(informe).resultado[0]}`));
  cuerpo.push(...firmas());

  if (muestras.length > 0 && muestras.length <= MAX_MUESTRAS_ANEXO) {
    cuerpo.push(
      titulo("Anexo. Índices de cada muestra", 1),
      pieTabla(`Índices de cada muestra, ${periodoEnFrase(nombrePeriodo(rango))}`),
      tabla(
        [1.2, 1.4, 1, 1, 1, 1, 1.4, 1.6],
        ["Punto", "Fecha", "ICA7", "ICOMI", "ICOMO", "ICOSUS", "Fósforo total (mg/L)", "ICOTRO"],
        muestras.map((m) => [m.codigo, corta(m.fecha), celdaIca7(m.ica7), celdaIco(m.icomi), celdaIco(m.icomo), celdaIco(m.icosus), m.fosforo === null ? SIN_DATO : textoFosforo(m.fosforo), celdaIcotro(m.fosforo)]),
        { tamano: 15, margen: 40 },
      ),
    );
  }

  return documentoWord(`${tituloInformeAgua(tipo)}, ${periodoEnFrase(periodo)}`, cuerpo);
}
