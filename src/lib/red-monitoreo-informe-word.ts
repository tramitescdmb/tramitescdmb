import fs from "fs/promises";
import path from "path";
import { AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, LevelFormat, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from "docx";
import { ChartRun } from "docx/charts";
import { calcularIca, categoriaIca, CATEGORIAS_ICA, diasEntre, HORAS_MINIMAS, sumarDias } from "@/lib/red-monitoreo";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-lecturas";
import { MESES } from "@/lib/red-monitoreo-estadistica";
import { cifra, lecturaContaminante, lecturaIca, MINIMO_CAJA, periodoEnFrase, porciento, representa, tituloInforme, type ContaminanteInforme, type Informe } from "@/lib/red-monitoreo-informe";

const VERDE = "026B4D";
const GRIS = "57534E";
/** Ancho útil de una hoja carta con márgenes de 2 cm, en veinteavos de punto. */
const ANCHO = 9972;
const LOGO = "public/negocios-verdes/iconografia/logo_cdmb.png";
const COLORES = ["2A78D6", "FF8623", "038F67", "7B4FC9"];
const MAX_DIAS_TABLA_ICA = 92;
const MAX_FECHAS = 6;
/** Una tabla corta no se parte entre dos páginas. */
const MAX_FILAS_JUNTAS = 12;

type Celda = string | { texto: string; fondo?: string; color?: string; negrita?: boolean };

const hex = (c: string) => c.replace("#", "").toUpperCase();
const parrafo = (texto: string) => new Paragraph({ children: [new TextRun(texto)], spacing: { after: 120 }, alignment: AlignmentType.JUSTIFIED });
const vineta = (texto: string) => new Paragraph({ children: [new TextRun(texto)], numbering: { reference: "vinetas", level: 0 }, spacing: { after: 60 } });
const titulo = (texto: string, nivel: 1 | 2) => new Paragraph({ text: texto, heading: nivel === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, keepNext: true });
const nota = (texto: string) => new Paragraph({ children: [new TextRun({ text: texto, size: 16, color: GRIS })], spacing: { before: 60, after: 200 } });

function tabla(anchos: number[], encabezado: string[], filas: Celda[][], { tamano = 17, izquierda = 1, margen = 70 } = {}): Table {
  const suma = anchos.reduce((s, a) => s + a, 0);
  const columnas = anchos.map((a) => Math.round((a / suma) * ANCHO));
  const linea = { style: BorderStyle.SINGLE, size: 4, color: "D6D3D1" };
  const junta = filas.length <= MAX_FILAS_JUNTAS;
  const celda = (c: Celda, i: number, cabeza: boolean, sigue: boolean) => {
    const { texto, fondo, color, negrita } = typeof c === "string" ? { texto: c, fondo: undefined, color: undefined, negrita: false } : c;
    const relleno = cabeza ? VERDE : fondo;
    return new TableCell({
      width: { size: columnas[i], type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 40, bottom: 40, left: margen, right: margen },
      ...(relleno ? { shading: { type: ShadingType.CLEAR, color: "auto", fill: relleno } } : {}),
      children: [
        new Paragraph({
          keepNext: sigue,
          alignment: i < izquierda ? AlignmentType.LEFT : AlignmentType.CENTER,
          children: [new TextRun({ text: texto, size: tamano, bold: cabeza || negrita, color: cabeza ? "FFFFFF" : color })],
        }),
      ],
    });
  };
  return new Table({
    width: { size: columnas.reduce((s, a) => s + a, 0), type: WidthType.DXA },
    columnWidths: columnas,
    layout: TableLayoutType.FIXED,
    borders: { top: linea, bottom: linea, left: linea, right: linea, insideHorizontal: linea, insideVertical: linea },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: encabezado.map((t, i) => celda(t, i, true, true)) }),
      ...filas.map((f, j) => new TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, i, false, junta && j < filas.length - 1)) })),
    ],
  });
}

function numerador(nombre: string) {
  let n = 0;
  return (texto: string) =>
    new Paragraph({
      keepNext: true,
      spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: `${nombre} ${++n}. `, bold: true, size: 18 }), new TextRun({ text: texto, size: 18 })],
    });
}

function grafica(c: ContaminanteInforme, desde: string, hasta: string, series: ContaminanteInforme["series"]): Paragraph {
  const fechas = Array.from({ length: diasEntre(desde, hasta) }, (_, i) => sumarDias(desde, i));
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [
      new ChartRun({
        type: "line",
        transformation: { width: 660, height: 290 },
        categories: fechas.map((f) => corta(f).slice(0, 5)),
        categoryAxis: { labelRotation: -45 },
        series: [
          ...series.map((s, i) => {
            const porFecha = new Map(s.dias.map((d) => [d.fecha, d.valor]));
            return { name: s.estacion.nombre, values: fechas.map((f) => porFecha.get(f) ?? null), color: COLORES[i], line: { width: 1.75 } };
          }),
          { name: `Nivel máximo permisible, 24 horas (${c.limite} µg/m³)`, values: fechas.map(() => c.limite), color: "D03B3B", line: { width: 1.5, dash: "dash" as const } },
        ],
        valueAxis: { minimum: 0, title: `${c.sigla} (µg/m³)` },
        chartArea: { border: "none" },
        altText: { name: `Concentración diaria de ${c.sigla}`, description: `Concentración promedio de 24 horas de ${c.sigla} por estación, ${intervalo(desde, hasta)}.` },
      }),
    ],
  });
}

function mesesDe(desde: string, hasta: string): string[] {
  const salida: string[] = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (salida[salida.length - 1] !== f.slice(0, 7)) salida.push(f.slice(0, 7));
  return salida;
}

export async function informeWord(informe: Informe): Promise<Buffer> {
  const { rango, total, tipo, periodo, estaciones, contaminantes, clima } = informe;
  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  const nombre = (id: string) => nombres.get(id) ?? id;
  const pieTabla = numerador("Tabla");
  const pieFigura = numerador("Figura");
  const logo = await fs.readFile(path.join(process.cwd(), LOGO)).catch(() => null);
  const mide = (id: string) => contaminantes.filter((c) => c.series.some((s) => s.estacion.id === id)).map((c) => c.sigla).join(" y ");
  const siglas = contaminantes.map((c) => c.sigla).join(" y ");

  const cuerpo: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: tituloInforme(tipo), bold: true, size: 36, color: VERDE })], spacing: { after: 60 } }),
    new Paragraph({ children: [new TextRun({ text: periodo, size: 26 })], spacing: { after: 60 } }),
    new Paragraph({ children: [new TextRun({ text: "Sistema de Vigilancia de Calidad del Aire (SVCA)", color: GRIS })], spacing: { after: 280 } }),

    titulo("1. Objeto", 1),
    parrafo(
      `Presentar las concentraciones de ${siglas} registradas por el Sistema de Vigilancia de Calidad del Aire de la CDMB entre el ${fechaTexto(rango.desde)} y el ${fechaTexto(rango.hasta)}, su comparación con los niveles máximos permisibles de la Resolución 2254 de 2017 y el Índice de Calidad del Aire (ICA).`,
    ),

    titulo("2. Alcance", 1),
    parrafo(`El informe comprende ${total} días y ${estaciones.length === 1 ? "la estación" : `las ${estaciones.length} estaciones`} con datos de ${siglas} en el periodo.`),
    pieTabla("Estaciones de monitoreo"),
    tabla(
      [3.4, 1.6, 1.6, 1.2, 1.2, 1.7],
      ["Estación", "Municipio", "Tipo", "Latitud", "Longitud", "Contaminantes"],
      estaciones.map((e) => [e.nombre, e.municipio ?? "Sin registro", e.tipo ?? "Sin registro", e.latitud === null ? "Sin registro" : coordenada(e.latitud), e.longitud === null ? "Sin registro" : coordenada(e.longitud), mide(e.id)]),
    ),

    titulo("3. Metodología", 1),
    vineta(`Los datos provienen de la base de datos institucional del SVCA. Cada valor es el promedio de 24 horas de una estación.`),
    vineta(`Un día es válido cuando tiene ${HORAS_MINIMAS} horas o más con dato.`),
    vineta(`La representatividad es el porcentaje de días válidos del periodo. El mínimo es 75 %.`),
    vineta(`El porcentaje de excedencias se calcula sobre los días válidos.`),
    vineta(`El ICA se calcula por interpolación lineal con los puntos de corte de la Resolución 2254 de 2017, sobre la concentración redondeada al entero.`),
    vineta(`Los datos atípicos se identifican con el diagrama de cajas y bigotes: valores a más de 1,5 veces el rango intercuartílico por fuera de los cuartiles 1 y 3. Requiere ${MINIMO_CAJA} días válidos.`),

    titulo("4. Resultados", 1),
  ];

  contaminantes.forEach((c, k) => {
    cuerpo.push(titulo(`4.${k + 1}. Material particulado ${c.sigla}`, 2));
    for (const t of lecturaContaminante(c, tipo)) cuerpo.push(vineta(t));
    cuerpo.push(
      pieTabla(`Resumen de ${c.sigla}, promedio de 24 horas (µg/m³)`),
      tabla(
        [2.7, 1.1, 1.5, 0.95, 0.95, 1.35, 1.6, 2],
        ["Estación", "Máxima", "Fecha de la máxima", "Media", "Días válidos", "Días sobre el límite", "Excedencias", "Representatividad"],
        c.resumen.map((r) => [
          nombre(r.estacionId),
          cifra(r.maxima.valor),
          corta(r.maxima.fecha),
          cifra(r.media),
          String(r.dias),
          String(r.excedencias),
          porciento(r.excedencias / r.dias),
          { texto: representa(r.representatividad), negrita: !r.cumple, color: r.cumple ? undefined : "B91C1C" },
        ]),
        { tamano: 16 },
      ),
      nota(`Nivel máximo permisible: ${c.limite} µg/m³ en 24 horas y ${c.limiteAnual} µg/m³ anual (Resolución 2254 de 2017). En rojo, la representatividad menor del 75 %.`),
    );
    for (let i = 0; i < c.series.length; i += COLORES.length) {
      cuerpo.push(pieFigura(`Concentración diaria de ${c.sigla}, ${intervalo(rango.desde, rango.hasta)}`), grafica(c, rango.desde, rango.hasta, c.series.slice(i, i + COLORES.length)));
    }
    if (c.anteriores.length > 0) {
      const anio = (f: string) => (tipo === null && rango.desde.slice(0, 4) !== rango.hasta.slice(0, 4) ? `${f.slice(0, 4)}-${String(Number(f.slice(0, 4)) + 1).slice(2)}` : f.slice(0, 4));
      cuerpo.push(
        pieTabla(`Media de ${c.sigla} en el mismo periodo de años anteriores (µg/m³)`),
        tabla(
          [3.2, ...c.anteriores.map(() => 1), 1],
          ["Estación", ...c.anteriores.map((a) => anio(a.rango.desde)), anio(rango.desde)],
          c.series.map((s, i) => [s.estacion.nombre, ...c.anteriores.map((a) => (a.medias[i] === null ? "ND" : cifra(a.medias[i]!))), c.resumen[i].cumple ? cifra(c.resumen[i].media) : "ND"]),
        ),
        nota("ND: sin datos o con representatividad menor del 75 %."),
      );
    }
  });

  let seccion = contaminantes.length + 1;
  cuerpo.push(titulo(`4.${seccion++}. Índice de Calidad del Aire (ICA, Resolución 2254 de 2017)`, 2));
  for (const c of contaminantes) cuerpo.push(vineta(lecturaIca(c)));
  cuerpo.push(
    pieTabla("Días por categoría del ICA del aire"),
    tabla(
      [2.4, 1.25, ...CATEGORIAS_ICA.map(() => 1.15)],
      ["Estación", "Contaminante", ...CATEGORIAS_ICA.map((k) => `${k.nombre} (${k.rango})`)],
      contaminantes.flatMap((c) => c.ica.map((e) => [nombre(e.estacionId), c.sigla, ...e.cuentas.map((n, i) => (n === 0 ? "0" : { texto: String(n), fondo: hex(CATEGORIAS_ICA[i].fondo), color: hex(CATEGORIAS_ICA[i].texto), negrita: true }))])),
      { tamano: 15, izquierda: 1, margen: 40 },
    ),
  );
  if (total <= MAX_DIAS_TABLA_ICA) {
    for (const c of contaminantes) {
      for (const mes of mesesDe(rango.desde, rango.hasta)) {
        const dias = Array.from({ length: 31 }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
        cuerpo.push(
          pieTabla(`ICA del aire, diario, por ${c.sigla}, ${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`),
          tabla(
            [5.4, ...dias.map(() => 1)],
            ["Estación", ...dias.map((d) => String(Number(d.slice(8))))],
            c.series.map((s) => {
              const porFecha = new Map(s.dias.map((d) => [d.fecha, d.valor]));
              return [
                s.estacion.nombre,
                ...dias.map((d): Celda => {
                  const v = porFecha.get(d);
                  if (v === undefined) return { texto: "", fondo: "E7E5E4" };
                  const ica = calcularIca(c.codigo, v)!;
                  const k = categoriaIca(ica);
                  return { texto: String(ica), fondo: hex(k.fondo), color: hex(k.texto) };
                }),
              ];
            }),
            { tamano: 11, margen: 0 },
          ),
        );
      }
    }
    cuerpo.push(nota("En gris, los días sin dato válido o por fuera del periodo."));
  }

  cuerpo.push(
    titulo(`4.${seccion++}. Datos atípicos`, 2),
    pieTabla("Datos atípicos por contaminante y estación"),
    tabla(
      [2.6, 1.5, 0.8, 1.6, 1, 2.9],
      ["Estación", "Contaminante", "Datos", "Rango típico (µg/m³)", "Atípicos", "Fechas"],
      contaminantes.flatMap((c) =>
        c.atipicos.map(({ estacionId, datos, caja }) => [
          nombre(estacionId),
          c.sigla,
          String(datos),
          caja ? `${cifra(caja.bajo)} a ${cifra(caja.alto)}` : "Datos insuficientes",
          caja ? String(caja.fuera.length) : "ND",
          caja?.fuera.length ? `${caja.fuera.slice(0, MAX_FECHAS).map((d) => `${corta(d.fecha)} (${cifra(d.valor)})`).join("; ")}${caja.fuera.length > MAX_FECHAS ? ` y ${caja.fuera.length - MAX_FECHAS} más` : ""}` : "Ninguna",
        ]),
      ),
    ),
  );

  if (clima.length > 0) {
    const o = (v: string | undefined) => v ?? "Sin datos";
    cuerpo.push(
      titulo(`4.${seccion++}. Meteorología`, 2),
      pieTabla("Temperatura, humedad relativa y precipitación"),
      tabla(
        [2.5, 1.4, 1.1, 1.3, 1.1, 1.2, 2.3, 1.1],
        ["Estación", "Temperatura media (°C)", "Repr.", "Humedad media (%)", "Repr.", "Lluvia total (mm)", "Día de mayor lluvia", "Repr."],
        clima.map((e) => [
          e.estacion.nombre,
          o(e.temperatura ? cifra(e.temperatura.media) : undefined),
          o(e.temperatura ? representa(e.temperatura.representatividad) : undefined),
          o(e.humedad ? cifra(e.humedad.media) : undefined),
          o(e.humedad ? representa(e.humedad.representatividad) : undefined),
          o(e.lluvia ? cifra(e.lluvia.total) : undefined),
          e.lluvia ? (e.lluvia.mayor.valor > 0 ? `${corta(e.lluvia.mayor.fecha)} (${cifra(e.lluvia.mayor.valor)} mm)` : "Sin lluvia") : "Sin datos",
          o(e.lluvia ? representa(e.lluvia.representatividad) : undefined),
        ]),
        { tamano: 16, margen: 50 },
      ),
      nota("Repr.: representatividad, porcentaje de días válidos del periodo. La lluvia total suma solo los días válidos."),
    );
  }

  cuerpo.push(titulo("5. Conclusiones", 1));
  for (const c of contaminantes) {
    const excede = c.resumen.reduce((s, r) => s + r.excedencias, 0);
    const suficientes = c.resumen.filter((r) => r.cumple).length;
    cuerpo.push(
      vineta(
        `${c.sigla}: ${excede === 0 ? `las concentraciones diarias cumplieron el nivel máximo permisible de ${c.limite} µg/m³` : `se registraron ${excede} ${excede === 1 ? "excedencia" : "excedencias"} del nivel máximo permisible de ${c.limite} µg/m³`}. ${suficientes} de ${c.resumen.length} estaciones alcanzaron la representatividad mínima del 75 %.`,
      ),
    );
  }
  cuerpo.push(
    new Paragraph({ children: [], spacing: { before: 200 } }),
    tabla([1, 1, 1], ["Elaboró", "Revisó", "Aprobó"], [["Nombre:", "Nombre:", "Nombre:"], ["Cargo:", "Cargo:", "Cargo:"], ["Fecha:", "Fecha:", "Fecha:"]], { izquierda: 3 }),
  );

  const documento = new Document({
    title: `${tituloInforme(tipo)}, ${periodoEnFrase(periodo)}`,
    creator: "CDMB",
    styles: {
      default: {
        document: { run: { font: "Arial", size: 20 } },
        heading1: { run: { font: "Arial", size: 26, bold: true, color: VERDE }, paragraph: { spacing: { before: 320, after: 120 } } },
        heading2: { run: { font: "Arial", size: 22, bold: true, color: "1C1917" }, paragraph: { spacing: { before: 240, after: 100 } } },
      },
    },
    numbering: { config: [{ reference: "vinetas", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }] },
    sections: [
      {
        properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1500, bottom: 1134, left: 1134, right: 1134, header: 500, footer: 500 } } },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: VERDE, space: 4 } },
                children: [
                  ...(logo ? [new ImageRun({ type: "png", data: logo, transformation: { width: 40, height: 41 }, altText: { name: "CDMB", description: "Logo de la CDMB", title: "CDMB" } })] : []),
                  new TextRun({ text: `   Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga`, size: 16, color: GRIS }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ size: 16, color: GRIS, children: [`${tituloInforme(tipo)}, ${periodoEnFrase(periodo)}. Página `, PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES] })],
              }),
            ],
          }),
        },
        children: cuerpo,
      },
    ],
  });
  return Packer.toBuffer(documento);
}

const corta = (f: string) => f.split("-").reverse().join("/");
const coordenada = (n: number) => n.toLocaleString("es-CO", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
