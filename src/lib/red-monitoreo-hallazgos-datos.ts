import { db } from "@/lib/db";
import { HORAS_MINIMAS, PARAMETROS, REDES, type Parametro, type Red } from "@/lib/red-monitoreo";
import { catalogoRed } from "@/lib/red-monitoreo-datos";
import { nombreCorto } from "@/lib/red-monitoreo-formato";
import { agruparFaltas, hallazgosDiarios, hallazgosIca7, ordenar, ultimoMes, type Comparacion, type Hallazgo, type MesEstacion } from "@/lib/red-monitoreo-hallazgos";

/** Parámetros diarios que se revisan: los del aire con límite de la norma y la lluvia. */
const DIARIOS = PARAMETROS.filter((p) => (p.red === "AIRE" && p.limite) || p.codigo === "PRECIPITACION");
/** Los que se comparan en la gráfica con el promedio de los años anteriores. */
const COMPARADOS = ["PM25", "PM10", "PRECIPITACION"];

export type ResumenRed = { red: Red; mes: string; hallazgos: Hallazgo[]; estaciones: number };
export type ComparacionParametro = { p: Parametro; mes: string; filas: Comparacion[] };

/** Hallazgos de cada red en el mes pedido o, sin mes, en el último con datos de esa red. */
export async function hallazgosDelMes(pedido: string | null) {
  const { estaciones, series } = await catalogoRed();
  const parametros = [...DIARIOS, PARAMETROS.find((p) => p.codigo === "ICA7")!];
  const usadas = series.filter((s) => parametros.some((p) => p.codigo === s.parametro && s.estacionId.startsWith(`${p.red}:`)));
  const porDefecto = Object.fromEntries(
    (Object.keys(REDES) as Red[]).map((red) => {
      const hasta = usadas.filter((s) => s.estacionId.startsWith(`${red}:`)).reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
      return [red, hasta && red !== "MDC" ? ultimoMes(hasta) : hasta.slice(0, 7)];
    }),
  ) as Record<Red, string>;
  const mesDe = Object.fromEntries(Object.entries(porDefecto).map(([red, mes]) => [red, pedido ?? mes])) as Record<Red, string>;
  // El mes más reciente que se puede elegir, sin importar cuál se esté viendo.
  const ultimoDisponible = Object.values(porDefecto).reduce((m, x) => (x > m ? x : m), "");

  const [mensuales, agua] = await Promise.all([
    Promise.all(
      DIARIOS.map(async (p) => {
        const mes = mesDe[p.red];
        // Solo las estaciones que midieron cerca del mes: las que dejaron de operar hace años no son un hallazgo.
        const ids = usadas.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith(`${p.red}:`) && s.desde.slice(0, 7) <= mes).map((s) => s.estacionId);
        if (!mes || !ids.length) return { p, mes, porEstacion: [] as MesEstacion[][] };
        const filas = await db.$queryRaw<MesEstacion[]>`
          SELECT "estacionId", to_char("fecha", 'YYYY-MM') AS mes, avg("valor")::float8 AS promedio, max("valor")::float8 AS maximo, count(*)::int AS n,
            count(*) FILTER (WHERE "valor" > ${p.limite?.valor ?? 1e12}::float8)::int AS sobre
          FROM "MonitoreoDato"
          WHERE "parametro" = ${p.codigo} AND "estacionId" = ANY(${ids}::text[]) AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
            AND (extract(month FROM "fecha") = ${Number(mes.slice(5))}::int AND "fecha" < ${`${mes}-01`}::date + interval '1 month' OR "fecha" BETWEEN ${`${mes}-01`}::date - interval '3 months' AND ${`${mes}-01`}::date + interval '1 month - 1 day')
          GROUP BY 1, 2`;
        return { p, mes, porEstacion: [...Map.groupBy(filas, (f) => f.estacionId).values()] };
      }),
    ),
    db.monitoreoDato.findMany({ where: { parametro: "ICA7", estacionId: { startsWith: "MDC:" } }, select: { estacionId: true, fecha: true, valor: true }, orderBy: { fecha: "asc" } }),
  ]);

  const ica = PARAMETROS.find((p) => p.codigo === "ICA7")!;
  const porPunto = Map.groupBy(agua, (m) => m.estacionId);
  const revisados = mensuales.flatMap(({ p, mes, porEstacion }) => porEstacion.map((filas) => ({ p, mes, ...hallazgosDiarios(p, filas, mes) })));
  const todos = [
    ...revisados.flatMap((r) => r.hallazgos),
    ...[...porPunto].flatMap(([id, ms]) => hallazgosIca7(ica, id, ms.map((m) => ({ fecha: m.fecha.toISOString().slice(0, 10), valor: m.valor })), mesDe.MDC)),
  ];
  const activas = {
    AIRE: new Set(mensuales.filter((m) => m.p.red === "AIRE").flatMap((m) => m.porEstacion.flatMap((f) => (f.some((x) => x.mes === m.mes) ? [f[0].estacionId] : [])))),
    MDC: new Set([...porPunto].filter(([, ms]) => ms.some((m) => m.fecha.toISOString().startsWith(mesDe.MDC))).map(([id]) => id)),
    RHC: new Set(mensuales.filter((m) => m.p.red === "RHC").flatMap((m) => m.porEstacion.flatMap((f) => (f.some((x) => x.mes === m.mes) ? [f[0].estacionId] : [])))),
  };
  const resumenes: ResumenRed[] = (Object.keys(REDES) as Red[]).filter((red) => mesDe[red]).map((red) => ({ red, mes: mesDe[red], estaciones: activas[red].size, hallazgos: ordenar(agruparFaltas(todos.filter((h) => h.red === red), (codigo) => nombreCorto(red, codigo))) }));
  const comparaciones: ComparacionParametro[] = COMPARADOS.flatMap((codigo) => {
    const p = DIARIOS.find((x) => x.codigo === codigo)!;
    const filas = revisados.flatMap((r) => (r.p === p && r.comparacion ? [r.comparacion] : [])).sort((a, b) => b.cambio - a.cambio);
    return filas.length ? [{ p, mes: mesDe[p.red], filas }] : [];
  });
  return { estaciones: new Map(estaciones.map((e) => [e.id, e])), resumenes, comparaciones, ultimoDisponible };
}
