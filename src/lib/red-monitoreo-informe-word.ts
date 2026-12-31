import { AlignmentType, Paragraph, type Table } from "docx";
import { ChartRun } from "docx/charts";
import { categoriaIca, CATEGORIAS_ICA, diasEntre, HORAS_MINIMAS, sumarDias } from "@/lib/red-monitoreo";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { MESES } from "@/lib/red-monitoreo-estadistica";
import { cifra, lecturaContaminante, lecturaIca, MINIMO_CAJA, periodoEnFrase, porciento, representa, tituloInforme, type ContaminanteInforme, type Informe } from "@/lib/red-monitoreo-informe";
import { corta, documentoWord, firmas, hex, nota, numerador, parrafo, portada, tabla, titulo, vineta, type Celda } from "@/lib/red-monitoreo-word";

const COLORES = ["2A78D6", "FF8623", "038F67", "7B4FC9"];
const MAX_DIAS_TABLA_ICA = 92;
const MAX_FECHAS = 6;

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
          { name: `Nivel máximo permisible, ${c.tiempo} (${c.limite.toLocaleString("es-CO")} µg/m³)`, values: fechas.map(() => c.limite), color: "D03B3B", line: { width: 1.5, dash: "dash" as const } },
        ],
        valueAxis: { minimum: 0, title: `${c.sigla} (µg/m³)` },
        chartArea: { border: "none" },
        altText: { name: `Concentración diaria de ${c.sigla}`, description: `Concentración de ${c.sigla}, ${c.tiempo}, por estación, ${intervalo(desde, hasta)}.` },
      }),
    ],
  });
}

const lista = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

function mesesDe(desde: string, hasta: string): string[] {
  const salida: string[] = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) if (salida[salida.length - 1] !== f.slice(0, 7)) salida.push(f.slice(0, 7));
  return salida;
}

export async function informeWord(informe: Informe): Promise<Buffer> {
  const { rango, total, tipo, periodo, estaciones, contaminantes, icaDiario, clima } = informe;
  const nombres = new Map(estaciones.map((e) => [e.id, e.nombre]));
  const nombre = (id: string) => nombres.get(id) ?? id;
  const pieTabla = numerador("Tabla");
  const pieFigura = numerador("Figura");
  const mide = (id: string) => [...new Set(contaminantes.filter((c) => c.series.some((s) => s.estacion.id === id)).map((c) => c.sigla))].join(", ");
  const siglas = lista([...new Set(contaminantes.map((c) => c.sigla))]);
  const conIca = contaminantes.filter((c) => c.ica.length > 0);
  const cortos = contaminantes.some((c) => c.tiempo !== "24 horas");

  const cuerpo: (Paragraph | Table)[] = [
    ...portada(tituloInforme(tipo), periodo, "Sistema de Vigilancia de Calidad del Aire (SVCA)"),

    titulo("1. Objeto", 1),
    parrafo(
      `Presentar las concentraciones de ${siglas} registradas por el Sistema de Vigilancia de Calidad del Aire de la CDMB entre el ${fechaTexto(rango.desde)} y el ${fechaTexto(rango.hasta)}, su comparación con los niveles máximos permisibles de la Resolución 2254 de 2017 y el Índice de Calidad del Aire (ICA).`,
    ),

    titulo("2. Alcance", 1),
    parrafo(`El informe comprende ${total === 1 ? "1 día" : `${total} días`} y ${estaciones.length === 1 ? "la estación" : `las ${estaciones.length} estaciones`} con datos de ${siglas} en el periodo.`),
    pieTabla("Estaciones de monitoreo"),
    tabla(
      [3.4, 1.6, 1.6, 1.2, 1.2, 1.7],
      ["Estación", "Municipio", "Tipo", "Latitud", "Longitud", "Contaminantes"],
      estaciones.map((e) => [e.nombre, e.municipio ?? "Sin registro", e.tipo ?? "Sin registro", e.latitud === null ? "Sin registro" : coordenada(e.latitud), e.longitud === null ? "Sin registro" : coordenada(e.longitud), mide(e.id)]),
    ),

    titulo("3. Metodología", 1),
    vineta(`Los datos provienen de la base de datos institucional del SVCA. ${cortos ? "Los valores de 24 horas son el promedio del día." : "Cada valor es el promedio de 24 horas de una estación."}`),
    ...(cortos
      ? [
          vineta("Los valores de 8 horas son el mayor promedio móvil de 8 horas de cada día, con 6 horas válidas o más. Los de 1 hora son el mayor valor horario del día."),
          vineta("En los contaminantes de 1 y 8 horas, la media corresponde a los promedios diarios."),
        ]
      : []),
    vineta(`Un día es válido cuando tiene ${HORAS_MINIMAS} horas o más con dato.`),
    vineta(`La representatividad es el porcentaje de días válidos del periodo. El mínimo es 75 %.`),
    vineta(`El porcentaje de excedencias se calcula sobre los días válidos.`),
    vineta(`El ICA se calcula por interpolación lineal con los puntos de corte de la Resolución 2254 de 2017, sobre la concentración redondeada al entero.`),
    vineta(`Los datos atípicos se identifican con el diagrama de cajas y bigotes: valores a más de 1,5 veces el rango intercuartílico por fuera de los cuartiles 1 y 3. Requiere ${MINIMO_CAJA} días válidos.`),

    titulo("4. Resultados", 1),
  ];

  contaminantes.forEach((c, k) => {
    cuerpo.push(titulo(`4.${k + 1}. ${c.nombre}, ${c.tiempo}`, 2));
    for (const t of lecturaContaminante(c, tipo)) cuerpo.push(vineta(t));
    cuerpo.push(
      pieTabla(`Resumen de ${c.sigla}, ${c.tiempo} (µg/m³)`),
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
      nota(`Nivel máximo permisible: ${c.limite.toLocaleString("es-CO")} µg/m³ en ${c.tiempo}${c.limiteAnual === undefined ? "" : ` y ${c.limiteAnual} µg/m³ anual`} (Resolución 2254 de 2017). En rojo, la representatividad menor del 75 %.`),
    );
    for (let i = 0; i < c.series.length; i += COLORES.length) {
      cuerpo.push(pieFigura(`${c.tiempo === "24 horas" ? "Concentración diaria" : `Máximo diario de ${c.tiempo}`} de ${c.sigla}, ${intervalo(rango.desde, rango.hasta)}`), grafica(c, rango.desde, rango.hasta, c.series.slice(i, i + COLORES.length)));
    }
    // La media de un gas es la misma en sus dos tiempos de exposición: se compara una sola vez.
    if (c.anteriores.length > 0 && contaminantes.findIndex((x) => x.sigla === c.sigla) === k) {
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
  for (const c of conIca) cuerpo.push(vineta(lecturaIca(c)));
  cuerpo.push(
    pieTabla("Distribución de días por categoría del ICA del aire"),
    tabla(
      [2.4, 1.25, ...CATEGORIAS_ICA.map(() => 1.15)],
      ["Estación", "Contaminante", ...CATEGORIAS_ICA.map((k) => `${k.nombre} (${k.rango})`)],
      conIca.flatMap((c) => c.ica.map((e) => [nombre(e.estacionId), `${c.sigla}, ${c.tiempo}`, ...e.cuentas.map((n, i) => (n === 0 ? "0" : { texto: String(n), fondo: hex(CATEGORIAS_ICA[i].fondo), color: hex(CATEGORIAS_ICA[i].texto), negrita: true }))])),
      { tamano: 15, izquierda: 1, margen: 40 },
    ),
  );
  if (total <= MAX_DIAS_TABLA_ICA) {
    for (const mes of mesesDe(rango.desde, rango.hasta)) {
      const dias = Array.from({ length: 31 }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
      cuerpo.push(
        pieTabla(`ICA del aire diario por estación, ${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`),
        tabla(
          [5.4, ...dias.map(() => 1)],
          ["Estación", ...dias.map((d) => String(Number(d.slice(8))))],
          icaDiario.map((e) => [
            e.estacion.nombre,
            ...dias.map((d): Celda => {
              const v = e.dias.get(d);
              if (!v) return { texto: "", fondo: "E7E5E4" };
              const k = categoriaIca(v.ica);
              return { texto: String(v.ica), fondo: hex(k.fondo), color: hex(k.texto) };
            }),
          ]),
          { tamano: 11, margen: 0 },
        ),
      );
    }
    cuerpo.push(nota("Cada día presenta el mayor ICA entre los contaminantes medidos en la estación. En gris, los días sin dato válido o por fuera del periodo."));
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
          `${c.sigla}, ${c.tiempo}`,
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
  const nombreDe = new Map(estaciones.map((e) => [e.id, e.nombre]));
  for (const c of contaminantes) {
    const excede = c.resumen.reduce((s, r) => s + r.excedencias, 0);
    const suficientes = c.resumen.filter((r) => r.cumple).length;
    cuerpo.push(
      vineta(
        `${c.sigla}, ${c.tiempo}: ${excede === 0 ? (suficientes === 0 ? `ningún día medido superó el nivel máximo permisible de ${c.limite.toLocaleString("es-CO")} µg/m³, pero ninguna estación tiene los datos que exige una declaración de cumplimiento` : `${lista(c.resumen.filter((r) => r.cumple).map((r) => nombreDe.get(r.estacionId) ?? r.estacionId))} ${suficientes === 1 ? "cumplió" : "cumplieron"} el nivel máximo permisible de ${c.limite.toLocaleString("es-CO")} µg/m³${suficientes < c.resumen.length ? "; en las demás no se superó en los días medidos, sin datos suficientes para declarar el cumplimiento" : ""}`) : `${excede === 1 ? "se registró 1 excedencia" : `se registraron ${excede} excedencias`} del nivel máximo permisible de ${c.limite.toLocaleString("es-CO")} µg/m³`}. ${suficientes} de ${c.resumen.length === 1 ? "1 estación" : `${c.resumen.length} estaciones`} ${suficientes === 1 ? "alcanzó" : "alcanzaron"} la representatividad mínima del 75 %.`,
      ),
    );
  }
  cuerpo.push(...firmas());

  return documentoWord(`${tituloInforme(tipo)}, ${periodoEnFrase(periodo)}`, cuerpo);
}

const coordenada = (n: number) => n.toLocaleString("es-CO", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
