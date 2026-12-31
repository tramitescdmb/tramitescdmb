import { informe, type LecturaInforme } from "@/lib/red-monitoreo-partes";
import { db } from "@/lib/db";
import { calcularIca, categoriaIca, CATEGORIAS_ICA, diasEntre, FRACCION_MES, HORAS_MINIMAS, notaVigencia, parametroDe, restarAnios, sumarDias, tieneIca, type Rango } from "@/lib/red-monitoreo";
import type { EstacionRed } from "@/lib/red-monitoreo-datos";
import { pedirVerificacion } from "@/lib/red-monitoreo-hallazgos";
import { media, MESES, type Dia } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";

/** `base`: el promedio diario del mismo contaminante, de donde sale la media cuando cada día guarda un máximo de 1 u 8 horas. */
export const CONTAMINANTES: { codigo: string; sigla: string; nombre: string; tiempo: string; base: string }[] = [
  { codigo: "PM10", sigla: "PM10", nombre: "Material particulado PM10", tiempo: "24 horas", base: "PM10" },
  { codigo: "PM25", sigla: "PM2.5", nombre: "Material particulado PM2.5", tiempo: "24 horas", base: "PM25" },
  { codigo: "O38H", sigla: "O₃", nombre: "Ozono (O₃)", tiempo: "8 horas", base: "O3" },
  { codigo: "NO21H", sigla: "NO₂", nombre: "Dióxido de nitrógeno (NO₂)", tiempo: "1 hora", base: "NO2" },
  { codigo: "SO2", sigla: "SO₂", nombre: "Dióxido de azufre (SO₂)", tiempo: "24 horas", base: "SO2" },
  { codigo: "SO21H", sigla: "SO₂", nombre: "Dióxido de azufre (SO₂)", tiempo: "1 hora", base: "SO2" },
  { codigo: "CO8H", sigla: "CO", nombre: "Monóxido de carbono (CO)", tiempo: "8 horas", base: "CO" },
  { codigo: "CO1H", sigla: "CO", nombre: "Monóxido de carbono (CO)", tiempo: "1 hora", base: "CO" },
];
const CODIGOS = [...new Set(CONTAMINANTES.flatMap((c) => [c.codigo, c.base]))];
const CLIMA = ["TEMP", "HUMR", "PRECIP"] as const;

const ANIOS_COMPARADOS = 4;

const finDeMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10);
const inicioDeMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes - 1, 1)).toISOString().slice(0, 10);
export const finDeTrimestre = (fecha: string) => finDeMes(Number(fecha.slice(0, 4)), Math.ceil(Number(fecha.slice(5, 7)) / 3) * 3);
const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1);

export type TipoInforme = "mensual" | "trimestral" | "anual" | null;

/** El tipo sale de las fechas: un mes, un trimestre o un año calendario completos. */
export function tipoInforme({ desde, hasta }: Rango): TipoInforme {
  const [a, m] = [Number(desde.slice(0, 4)), Number(desde.slice(5, 7))];
  if (desde !== inicioDeMes(a, m)) return null;
  if (hasta === finDeMes(a, m)) return "mensual";
  if (m % 3 === 1 && hasta === finDeMes(a, m + 2)) return "trimestral";
  return m === 1 && hasta === finDeMes(a, 12) ? "anual" : null;
}

export function nombrePeriodo(r: Rango): string {
  const tipo = tipoInforme(r);
  const [anio, mes] = [r.desde.slice(0, 4), Number(r.desde.slice(5, 7)) - 1];
  if (tipo === "mensual") return `${mayuscula(MESES[mes])} de ${anio}`;
  if (tipo === "trimestral") return `${mayuscula(MESES[mes])} a ${MESES[mes + 2]} de ${anio}`;
  return tipo === "anual" ? `Año ${anio}` : intervalo(r.desde, r.hasta);
}

/** Los dos últimos meses, trimestres y años completos hasta el último dato. */
export function periodosInforme(ultimo: string): Rango[] {
  const siguiente = sumarDias(ultimo, 1);
  const [anio, mes] = [Number(siguiente.slice(0, 4)), Number(siguiente.slice(5, 7))];
  return [1, 3, 12].flatMap((n) => {
    const abierto = mes - ((mes - 1) % n);
    return [1, 2].map((k) => ({ desde: inicioDeMes(anio, abierto - n * k), hasta: finDeMes(anio, abierto - n * (k - 1) - 1) }));
  });
}

/** El mismo periodo, `n` años antes. El fin de mes se conserva aunque febrero cambie de largo. */
export function mismoPeriodo({ desde, hasta }: Rango, n: number): Rango {
  const [a, m] = [Number(hasta.slice(0, 4)), Number(hasta.slice(5, 7))];
  return { desde: restarAnios(desde, n), hasta: hasta === finDeMes(a, m) ? finDeMes(a - n, m) : restarAnios(hasta, n) };
}

export type Resumen = { estacionId: string; dias: number; representatividad: number; cumple: boolean; media: number; maxima: Dia; excedencias: number };

export function resumirSerie(estacionId: string, dias: Dia[], limite: number, total: number): Resumen {
  return {
    estacionId,
    dias: dias.length,
    representatividad: dias.length / total,
    cumple: dias.length >= total * FRACCION_MES,
    media: media(dias.map((d) => d.valor)),
    maxima: dias.reduce((m, d) => (d.valor > m.valor ? d : m)),
    excedencias: dias.filter((d) => d.valor > limite).length,
  };
}

function cuantil(orden: number[], q: number): number {
  const i = (orden.length - 1) * q;
  const b = Math.floor(i);
  return orden[b] + (i - b) * ((orden[b + 1] ?? orden[b]) - orden[b]);
}

export const MINIMO_CAJA = 10;

/** Diagrama de cajas y bigotes: es atípico lo que queda a más de 1,5 rangos intercuartílicos de la caja. */
export function atipicosCaja(dias: Dia[]): { bajo: number; alto: number; fuera: Dia[] } | null {
  if (dias.length < MINIMO_CAJA) return null;
  const orden = dias.map((d) => d.valor).sort((a, b) => a - b);
  const [q1, q3] = [cuantil(orden, 0.25), cuantil(orden, 0.75)];
  const bajo = Math.max(0, q1 - 1.5 * (q3 - q1));
  const alto = q3 + 1.5 * (q3 - q1);
  return { bajo, alto, fuera: dias.filter((d) => d.valor < bajo || d.valor > alto) };
}

type Fila = { estacionId: string; parametro: string; fecha: string; valor: number };
type FilaPrevia = { estacionId: string; parametro: string; promedio: number; n: number };

/** ICA del aire de cada estación y día: el mayor entre sus contaminantes (artículo 20, parágrafo 1, de la Resolución 2254 de 2017). */
export function icaDiario(contaminantes: { codigo: string; sigla: string; series: { estacion: EstacionRed; dias: Dia[] }[] }[]) {
  const estaciones = new Map<string, { estacion: EstacionRed; dias: Map<string, { ica: number; sigla: string }> }>();
  for (const c of contaminantes.filter((x) => tieneIca(x.codigo))) {
    for (const s of c.series) {
      const e = estaciones.get(s.estacion.id) ?? { estacion: s.estacion, dias: new Map() };
      for (const d of s.dias) {
        const ica = calcularIca(c.codigo, d.valor)!;
        if (ica > (e.dias.get(d.fecha)?.ica ?? -1)) e.dias.set(d.fecha, { ica, sigla: c.sigla });
      }
      estaciones.set(s.estacion.id, e);
    }
  }
  return [...estaciones.values()];
}

export type Informe = Awaited<ReturnType<typeof armarInforme>>;

/** `estaciones`: las de calidad del aire que pueden entrar en el informe. Solo quedan las que midieron algún contaminante de la norma en el periodo. */
export async function armarInforme(estaciones: EstacionRed[], rango: Rango) {
  const total = diasEntre(rango.desde, rango.hasta);
  const previos = total > 366 ? [] : Array.from({ length: ANIOS_COMPARADOS }, (_, i) => mismoPeriodo(rango, i + 1));
  const ids = estaciones.map((e) => e.id);
  const [filas, ...antes] = await Promise.all([
    db.$queryRaw<Fila[]>`
      SELECT "estacionId", "parametro", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
      WHERE "estacionId" = ANY(${ids}::text[]) AND "parametro" = ANY(${[...CODIGOS, ...CLIMA]}::text[])
        AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      ORDER BY "fecha"`,
    ...previos.map(
      (r) => db.$queryRaw<FilaPrevia[]>`
        SELECT "estacionId", "parametro", avg("valor")::float8 AS promedio, count(*)::int AS n FROM "MonitoreoDato"
        WHERE "estacionId" = ANY(${ids}::text[]) AND "parametro" = ANY(${CODIGOS}::text[])
          AND "fecha" BETWEEN ${r.desde}::date AND ${r.hasta}::date AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
        GROUP BY 1, 2`,
    ),
  ]);
  const serie = (id: string, parametro: string) => filas.filter((f) => f.estacionId === id && f.parametro === parametro);
  const incluidas = estaciones.filter((e) => CONTAMINANTES.some((c) => serie(e.id, c.codigo).length > 0));

  const contaminantes = CONTAMINANTES.map(({ codigo, sigla, nombre, tiempo, base }) => {
    const { limite } = parametroDe("AIRE", codigo)!;
    const { limiteAnual, limiteAnual2030 } = parametroDe("AIRE", base)!;
    const series = incluidas.map((e) => ({ estacion: e, dias: serie(e.id, codigo) as Dia[] })).filter((s) => s.dias.length > 0);
    return {
      codigo,
      sigla,
      nombre,
      tiempo,
      limite: limite!.valor,
      limiteAnual,
      limiteAnual2030,
      series,
      resumen: series.map((s) => {
        const r = resumirSerie(s.estacion.id, s.dias, limite!.valor, total);
        const diarios = base === codigo ? [] : serie(s.estacion.id, base);
        return diarios.length ? { ...r, media: media(diarios.map((d) => d.valor)) } : r;
      }),
      ica: (tieneIca(codigo) ? series : []).map((s) => {
        const cuentas = CATEGORIAS_ICA.map(() => 0);
        for (const d of s.dias) cuentas[CATEGORIAS_ICA.indexOf(categoriaIca(calcularIca(codigo, d.valor)!))]++;
        return { estacionId: s.estacion.id, cuentas };
      }),
      atipicos: series.map((s) => ({ estacionId: s.estacion.id, datos: s.dias.length, caja: atipicosCaja(s.dias) })),
      /** Medias del mismo periodo en años anteriores, del más antiguo al más reciente. Solo con representatividad suficiente. */
      anteriores: previos
        .map((r, i) => ({
          rango: r,
          medias: series.map((s) => {
            const f = antes[i].find((x) => x.estacionId === s.estacion.id && x.parametro === base);
            return f && f.n >= diasEntre(r.desde, r.hasta) * FRACCION_MES ? f.promedio : null;
          }),
        }))
        .filter((a) => a.medias.some((m) => m !== null))
        .reverse(),
    };
  }).filter((c) => c.series.length > 0);

  const clima = incluidas
    .map((e) => {
      const [temperatura, humedad, lluvia] = CLIMA.map((p) => serie(e.id, p));
      const de = (xs: Dia[]) => (xs.length ? { media: media(xs.map((d) => d.valor)), representatividad: xs.length / total } : null);
      return {
        estacion: e,
        temperatura: de(temperatura),
        humedad: de(humedad),
        lluvia: lluvia.length ? { total: lluvia.reduce((s, d) => s + d.valor, 0), mayor: lluvia.reduce((m, d) => (d.valor > m.valor ? d : m)), representatividad: lluvia.length / total } : null,
      };
    })
    .filter((c) => c.temperatura || c.humedad || c.lluvia);

  return { rango, total, tipo: tipoInforme(rango), periodo: nombrePeriodo(rango), estaciones: incluidas, contaminantes, icaDiario: icaDiario(contaminantes), clima };
}

export type ContaminanteInforme = Informe["contaminantes"][number];

export const cifra = (n: number) => n.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const porciento = (x: number) => `${(x * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} %`;
/** Se trunca: 74,96 % no puede leerse como 75 % cuando no alcanza el mínimo. */
export const representa = (x: number) => porciento(Math.floor(x * 1000 + 1e-9) / 1000);
/** El periodo dentro de una frase: «noviembre de 2026», «año 2025». */
export const periodoEnFrase = (periodo: string) => periodo[0].toLowerCase() + periodo.slice(1);

const lista = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

export const tituloInforme = (tipo: TipoInforme) => `Informe ${tipo ? `${tipo} ` : ""}de calidad del aire`;

/** Los hechos del periodo para un contaminante, en frases completas. */
export function lecturaContaminante(c: ContaminanteInforme, tipo: TipoInforme): LecturaInforme {
  const nombre = (id: string) => c.series.find((s) => s.estacion.id === id)!.estacion.nombre;
  const medias = c.resumen.map((r) => r.media);
  const mayor = c.resumen.reduce((m, r) => (r.maxima.valor > m.maxima.valor ? r : m));
  const excedidas = c.resumen.filter((r) => r.excedencias > 0);
  const incompletas = c.resumen.filter((r) => !r.cumple);
  const completas = c.resumen.filter((r) => r.cumple);
  const { limiteAnual, limiteAnual2030 } = c;
  const sobreAnual = completas.filter((r) => limiteAnual !== undefined && r.media > limiteAnual);
  const sobre2030 = completas.filter((r) => limiteAnual2030 !== undefined && r.media > limiteAnual2030);
  const anual = tipo === "anual" && limiteAnual !== undefined && sobreAnual.length > 0;
  return informe([
    c.resumen.length === 1
      ? `El promedio del periodo en ${nombre(c.resumen[0].estacionId)} fue de ${cifra(medias[0])} µg/m³.`
      : `El promedio del periodo de cada estación estuvo entre ${cifra(Math.min(...medias))} y ${cifra(Math.max(...medias))} µg/m³.`,
    `La concentración máxima de ${c.tiempo} fue de ${cifra(mayor.maxima.valor)} µg/m³, en ${nombre(mayor.estacionId)}, el ${fechaTexto(mayor.maxima.fecha)}.${pedirVerificacion(mayor.maxima.valor, c.limite, "el límite")}`,
    excedidas.length === 0
      ? `Ninguna estación superó en los días medidos el nivel máximo permisible de ${c.tiempo} (${c.limite.toLocaleString("es-CO")} µg/m³).`
      : `Superaron el nivel máximo permisible de ${c.tiempo} (${c.limite.toLocaleString("es-CO")} µg/m³): ${lista(excedidas.map((r) => `${nombre(r.estacionId)} (${r.excedencias} ${r.excedencias === 1 ? "día" : "días"})`))}.`,
    ...[notaVigencia(c.codigo, c.series.flatMap((s) => s.dias.slice(0, 1).map((d) => d.fecha)).sort()[0])].filter((x) => x !== ""),
    ...(tipo === "anual" && limiteAnual !== undefined && completas.length > 0
      ? [
          sobreAnual.length === 0
            ? `Las estaciones con representatividad suficiente cumplieron el nivel máximo permisible anual (${limiteAnual} µg/m³).`
            : `Superaron el nivel máximo permisible anual (${limiteAnual} µg/m³): ${lista(sobreAnual.map((r) => `${nombre(r.estacionId)} (${cifra(r.media)} µg/m³)`))}.`,
          sobre2030.length === 0
            ? `También cumplen el nivel anual que será obligatorio a partir del 1 de enero de 2030 (${limiteAnual2030} µg/m³).`
            : `Están por encima del nivel anual que será obligatorio a partir del 1 de enero de 2030 (${limiteAnual2030} µg/m³): ${lista(sobre2030.map((r) => `${nombre(r.estacionId)} (${cifra(r.media)} µg/m³)`))}.`,
        ]
      : []),
    ...(incompletas.length > 0 ? [`No alcanzaron la representatividad mínima del 75 %: ${lista(incompletas.map((r) => `${nombre(r.estacionId)} (${representa(r.representatividad)})`))}.`] : []),
  ],
  `Por lo anterior, ${c.sigla} ${excedidas.length ? "no cumplió" : "cumplió"} el nivel máximo permisible de ${c.tiempo} en ${excedidas.length ? "los días señalados" : "los días medidos"}.${anual ? ` Además, no cumplió el nivel anual en ${sobreAnual.length === 1 ? "1 estación" : `${sobreAnual.length} estaciones`}.` : ""}`,
  excedidas.length || anual
    ? "En consecuencia, se recomienda verificar en las estaciones los datos de esos días y revisar si se configuró algún episodio de contaminación."
    : incompletas.length
      ? "En consecuencia, no se requiere una medida por este nivel; se recomienda completar los días sin dato en las estaciones sin representatividad suficiente."
      : "En consecuencia, no se requiere una medida; se recomienda mantener el monitoreo.");
}

export function lecturaIca(c: ContaminanteInforme): string {
  const sumas = CATEGORIAS_ICA.map((_, i) => c.ica.reduce((s, e) => s + e.cuentas[i], 0));
  const dias = sumas.reduce((s, n) => s + n, 0);
  const presentes = CATEGORIAS_ICA.flatMap((k, i) => (sumas[i] > 0 ? [{ nombre: k.nombre, dias: sumas[i] }] : [])).sort((a, b) => b.dias - a.dias);
  return `${c.sigla}, ${c.tiempo}: ${lista(presentes.map((p) => `${p.nombre} (${porciento(p.dias / dias)})`))}, sobre ${dias.toLocaleString("es-CO")} registros diarios.`;
}
