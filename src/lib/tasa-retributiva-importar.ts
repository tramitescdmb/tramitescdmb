import { createHash } from "crypto";
import ExcelJS from "exceljs";
import {
  CATEGORIAS_MUNICIPIO,
  factorRegional,
  redondear,
  valorParametro,
  variableAmbiental,
  variableSocioeconomica,
  type MetodoCarga,
} from "@/lib/tasa-retributiva";

/**
 * Lectura de los informes que exporta el liquidador de tasa retributiva (GD) y consolidación por punto.
 *
 * - LSA_TRV_006 «Liquidaciones generadas»: dos filas por liquidación (DBO5 y SST) con carga, factor y valor.
 * - LSA_TRV_007 «Reporte»: una fila por punto con municipio, corriente y componentes del factor regional.
 * - LSA_LQ_005 «Relación liquidaciones - facturas»: uno por cada lote facturado (tabla HTML con extensión .xls).
 *
 * Los valores facturados se guardan tal como llegan. Si un lote posterior volvió a facturar a un usuario, su
 * valor reemplaza al anterior; el anterior queda como «valor inicial».
 */

export type FilaLiquidacion = {
  liquidacion: string;
  nit: string;
  usuario: string;
  establecimiento: string;
  punto: string;
  descripcion: string;
  metodo: MetodoCarga;
  meses: number;
  dias: number;
  horas: number;
  caudal: number;
  habitantes: number;
  factorHabitante: number;
  dbo5: number;
  sst: number;
  cargaDbo5: number;
  cargaSst: number;
  factor: number;
  tarifaDbo5: number;
  tarifaSst: number;
  valorDbo5: number;
  valorSst: number;
};

export type FilaReporte = {
  establecimiento: string;
  usuario: string;
  tipoUsuario: string;
  municipio: string;
  autodeclaracion: boolean;
  aceptada: boolean;
  ciiu: string;
  caudal: number;
  dbo5: number;
  sst: number;
  cargaDbo5: number;
  cargaSst: number;
  tarifaDbo5: number;
  tarifaSst: number;
  fuente: string;
  puntoMonitoreo: string;
  ica: number;
  cica: number;
  caudalVertido: number;
  caudalRio: number;
  cr: number;
  dbo5Relacion: number;
  dqo: number;
  cb: number;
  va: number;
  ccm: number;
  cnbi: number;
  vs: number;
  avanceCci: number;
  avanceCev: number;
  avanceCds: number;
  avanceCcs: number;
  ve: number;
  factor: number;
  valorDbo5: number;
  valorSst: number;
  valor: number;
};

export type FilaFactura = { nit: string; usuario: string; liquidacion: string; factura: string; valor: number };

export type ArchivoGd =
  | { tipo: "LIQUIDACIONES"; filas: FilaLiquidacion[] }
  | { tipo: "REPORTE"; filas: FilaReporte[] }
  | { tipo: "FACTURAS"; filas: FilaFactura[] };

export class ArchivoGdError extends Error {}

const texto = (v: ExcelJS.CellValue | undefined): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("result" in v) return String(v.result ?? "").trim();
    if ("text" in v) return String(v.text ?? "").trim();
  }
  return String(v).replace(/\s+/g, " ").trim();
};
const num = (v: ExcelJS.CellValue | undefined): number => {
  const n = typeof v === "number" ? v : Number(texto(v).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
/** Sin ceros a la izquierda: los informes escriben «00800123456» y «800123456» para el mismo usuario. */
const limpiarNit = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "");
const limpiarNumero = (v: string) => v.trim().replace(/^0+(?=\d)/, "");
const siNo = (v: ExcelJS.CellValue | undefined) => /^s[ií]/i.test(texto(v));

/** Letras y números en mayúscula; el informe cambia la Ñ y las tildes por «?», así que se comparan sin ellas. */
export function claveNombre(v: string): string {
  return v.toUpperCase().replace(/[^\x20-\x7E]|\?/g, "").replace(/[^A-Z0-9]/g, "");
}

export function claveUsuario(nit: string): string {
  return createHash("sha256").update(`tasa-retributiva:${nit}`).digest("hex").slice(0, 20);
}

function leerLiquidaciones(filas: ExcelJS.CellValue[][], encabezado: number): FilaLiquidacion[] {
  const cab = filas[encabezado]!.map((c) => texto(c).toLowerCase());
  const col = (nombre: string) => {
    const i = cab.indexOf(nombre.toLowerCase());
    if (i < 0) throw new ArchivoGdError(`Al informe de liquidaciones le falta la columna «${nombre}».`);
    return i;
  };
  const c = {
    liquidacion: col("Liquidación"), nit: col("Nit"), usuario: col("Nombre"), establecimiento: col("Establecimiento"), punto: col("Punto descarga"),
    descripcion: col("Descripción"), metodo: col("Tipo formato"), meses: col("Meses"), dias: col("Dias"), horas: col("Horas"), caudal: col("Efluente"),
    habitantes: col("No habitantes"), parametro: col("Parámetro"), concentracion: col("Conce. Efluente"), factorHabitante: col("Factor carga habitante"),
    carga: col("Carga período"), factor: col("Factor regional"), tarifa: col("Tarifa mínima"), valor: col("Valor"),
  };
  const porNumero = new Map<string, { DBO5?: ExcelJS.CellValue[]; SST?: ExcelJS.CellValue[] }>();
  for (const f of filas.slice(encabezado + 1)) {
    const parametro = texto(f[c.parametro]).toUpperCase();
    if (parametro !== "DBO5" && parametro !== "SST") continue;
    const n = limpiarNumero(texto(f[c.liquidacion]));
    const par = porNumero.get(n) ?? {};
    if (par[parametro]) throw new ArchivoGdError(`La liquidación ${n} trae dos veces el parámetro ${parametro}.`);
    par[parametro] = f;
    porNumero.set(n, par);
  }
  return [...porNumero].map(([liquidacion, { DBO5: d, SST: s }]) => {
    if (!d || !s) throw new ArchivoGdError(`A la liquidación ${liquidacion} le falta la fila de ${d ? "SST" : "DBO5"}.`);
    return {
      liquidacion,
      nit: limpiarNit(texto(d[c.nit])),
      usuario: texto(d[c.usuario]),
      establecimiento: texto(d[c.establecimiento]),
      punto: limpiarNumero(texto(d[c.punto])),
      descripcion: texto(d[c.descripcion]),
      metodo: texto(d[c.metodo]).toUpperCase() === "FACTOR" ? "FACTOR" : "CARACTERIZACION",
      meses: num(d[c.meses]),
      dias: num(d[c.dias]),
      horas: num(d[c.horas]),
      caudal: num(d[c.caudal]),
      habitantes: num(d[c.habitantes]),
      factorHabitante: num(d[c.factorHabitante]),
      dbo5: num(d[c.concentracion]),
      sst: num(s[c.concentracion]),
      cargaDbo5: num(d[c.carga]),
      cargaSst: num(s[c.carga]),
      factor: num(d[c.factor]),
      tarifaDbo5: num(d[c.tarifa]),
      tarifaSst: num(s[c.tarifa]),
      valorDbo5: redondear(num(d[c.valor])),
      valorSst: redondear(num(s[c.valor])),
    };
  });
}

/** Posición de cada dato en LSA_TRV_007. Sus títulos ocupan varias filas y se repiten, por eso se fija por columna. */
function leerReporte(filas: ExcelJS.CellValue[][]): FilaReporte[] {
  return filas
    .filter((f) => /^\d+$/.test(texto(f[0])) && texto(f[3]))
    .map((f) => ({
      establecimiento: texto(f[1]),
      usuario: texto(f[3]),
      tipoUsuario: texto(f[4]),
      municipio: texto(f[6]),
      autodeclaracion: siNo(f[8]),
      aceptada: siNo(f[9]),
      ciiu: texto(f[10]),
      caudal: num(f[11]),
      dbo5: num(f[13]),
      sst: num(f[15]),
      cargaDbo5: num(f[20]),
      cargaSst: num(f[21]),
      tarifaDbo5: num(f[22]),
      tarifaSst: num(f[23]),
      fuente: texto(f[26]),
      puntoMonitoreo: texto(f[36]),
      ica: num(f[37]),
      cica: num(f[38]),
      caudalVertido: num(f[39]),
      caudalRio: num(f[40]),
      cr: num(f[41]),
      dbo5Relacion: num(f[42]),
      dqo: num(f[43]),
      cb: num(f[45]),
      va: num(f[46]),
      ccm: num(f[47]),
      cnbi: num(f[48]),
      vs: num(f[49]),
      avanceCci: num(f[50]),
      avanceCev: num(f[52]),
      avanceCds: num(f[54]),
      avanceCcs: num(f[56]),
      ve: num(f[58]),
      factor: num(f[59]),
      valorDbo5: redondear(num(f[60])),
      valorSst: redondear(num(f[61])),
      valor: redondear(num(f[62])),
    }));
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", apos: "'" };
const sinHtml = (v: string) =>
  v
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, e: string) => ENTIDADES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();

/** «1.234.567,89» y «1234567,89». */
export function numeroColombiano(v: string): number {
  const n = Number(v.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function leerFacturasHtml(html: string): FilaFactura[] {
  const filas: FilaFactura[] = [];
  for (const fila of html.split(/<tr[^>]*>/i).slice(1)) {
    const celdas = fila.split(/<td[^>]*>/i).slice(1).map((c) => sinHtml(c.split(/<\/td>/i)[0] ?? ""));
    if (celdas.length !== 9 || !/^\d+$/.test(celdas[0]!) || !/^\d+$/.test(celdas[3]!)) continue;
    filas.push({
      nit: limpiarNit(celdas[0]!),
      usuario: celdas[1]!,
      liquidacion: limpiarNumero(celdas[3]!),
      factura: `${celdas[5]} ${limpiarNumero(celdas[6]!)}`.trim(),
      valor: numeroColombiano(celdas[7]!),
    });
  }
  return filas;
}

/** Reconoce de cuál de los tres informes se trata por su contenido, no por el nombre del archivo. */
export async function leerArchivoGd(nombre: string, datos: Buffer): Promise<ArchivoGd> {
  if (datos.subarray(0, 2).toString("latin1") !== "PK") {
    const filas = leerFacturasHtml(datos.toString("latin1"));
    if (!filas.length) throw new ArchivoGdError(`«${nombre}» no es un informe del liquidador o viene vacío.`);
    return { tipo: "FACTURAS", filas };
  }
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(datos as unknown as Parameters<typeof libro.xlsx.load>[0]);
  } catch {
    throw new ArchivoGdError(`No se pudo abrir «${nombre}». Expórtelo de nuevo desde el liquidador.`);
  }
  const hoja = libro.worksheets[0];
  const filas: ExcelJS.CellValue[][] = [];
  hoja?.eachRow({ includeEmpty: false }, (r) => void filas.push((r.values as ExcelJS.CellValue[]).slice(1)));
  const encabezado = filas.findIndex((f) => f.some((c) => texto(c) === "Tipo formato"));
  if (encabezado >= 0) return { tipo: "LIQUIDACIONES", filas: leerLiquidaciones(filas, encabezado) };
  if (filas.some((f) => f.some((c) => /VALOR NUM[ÉE]RICO CB/i.test(texto(c))))) {
    const reporte = leerReporte(filas);
    if (reporte.length) return { tipo: "REPORTE", filas: reporte };
  }
  throw new ArchivoGdError(`«${nombre}» no corresponde a ninguno de los tres informes esperados.`);
}

export type PuntoConsolidado = {
  liquidacion: string;
  liquidacionFinal: string;
  factura: string;
  nit: string;
  usuarioClave: string;
  usuario: string;
  tipoUsuario: string | null;
  establecimiento: string;
  punto: string;
  descripcion: string | null;
  municipio: string | null;
  ciiu: string | null;
  fuente: string | null;
  puntoMonitoreo: string | null;
  autodeclaracion: boolean | null;
  aceptada: boolean | null;
  metodo: MetodoCarga;
  meses: number;
  dias: number;
  horas: number;
  caudal: number;
  dbo5: number;
  sst: number;
  habitantes: number;
  factorHabitante: number;
  cargaDbo5: number | null;
  cargaSst: number | null;
  ica: number | null;
  caudalVertido: number | null;
  caudalRio: number | null;
  dbo5Relacion: number | null;
  dqo: number | null;
  cica: number | null;
  cr: number | null;
  cb: number | null;
  ccm: number | null;
  cnbi: number | null;
  avanceCci: number;
  avanceCev: number;
  avanceCds: number;
  avanceCcs: number;
  va: number | null;
  vs: number | null;
  ve: number | null;
  factor: number | null;
  tarifaDbo5: number;
  tarifaSst: number;
  valorDbo5: number | null;
  valorSst: number | null;
  valor: number;
  valorInicial: number | null;
};

const cerca = (a: number, b: number) => Math.abs(a - b) < 0.015;

function componentes(r: FilaReporte) {
  const { ica, caudalVertido, caudalRio, dbo5Relacion, dqo, cica, cr, cb, ccm, cnbi, avanceCci, avanceCev, avanceCds, avanceCcs, va, vs, ve, factor } = r;
  return { ica, caudalVertido, caudalRio, dbo5Relacion, dqo, cica, cr, cb, ccm, cnbi, avanceCci, avanceCev, avanceCds, avanceCcs, va, vs, ve, factor };
}

/**
 * Corrección de la categoría del municipio: con la misma carga, una sola categoría produce al centavo el
 * nuevo valor facturado. Si ninguna lo produce, el detalle queda vacío y no se supone.
 */
export function corregirCategoria(p: PuntoConsolidado, valor: number): Partial<PuntoConsolidado> | null {
  if (p.cargaDbo5 === null || p.cargaSst === null || p.cica === null || p.cr === null || p.cb === null || p.cnbi === null || p.ve === null) return null;
  const va = variableAmbiental(p.cica, p.cr, p.cb);
  const opciones = CATEGORIAS_MUNICIPIO.filter((c) => c.coeficiente !== p.ccm).flatMap(({ coeficiente: ccm }) => {
    const vs = variableSocioeconomica(ccm, p.cnbi!);
    const factor = factorRegional(va, vs, p.ve!);
    const valorDbo5 = valorParametro(p.cargaDbo5!, factor, p.tarifaDbo5);
    const valorSst = valorParametro(p.cargaSst!, factor, p.tarifaSst);
    return cerca(valorDbo5 + valorSst, valor) ? [{ ccm, vs, factor, valorDbo5, valorSst }] : [];
  });
  return opciones.length === 1 ? opciones[0]! : null;
}

export type Consolidado = { puntos: PuntoConsolidado[]; usuarios: number; total: number; corregidos: number; sinDetalle: number };

export function consolidar(archivos: ArchivoGd[]): Consolidado {
  const liquidaciones = archivos.filter((a) => a.tipo === "LIQUIDACIONES");
  const reportes = archivos.filter((a) => a.tipo === "REPORTE");
  if (liquidaciones.length !== 1) throw new ArchivoGdError("Incluya un solo informe LSA_TRV_006 (liquidaciones generadas).");
  if (reportes.length !== 1) throw new ArchivoGdError("Incluya un solo informe LSA_TRV_007 (reporte con el factor regional).");
  const base = liquidaciones[0]!.filas;
  const reporte = reportes[0]!.filas;
  const facturas = new Map<string, FilaFactura>();
  for (const a of archivos) if (a.tipo === "FACTURAS") for (const f of a.filas) facturas.set(f.liquidacion, f);
  if (!facturas.size) throw new ArchivoGdError("Falta la relación de liquidaciones y facturas (LSA_LQ_005).");

  // 1. Detalle del informe 006 con los componentes del 007.
  const libres = new Set(reporte);
  const buscar = (l: FilaLiquidacion): FilaReporte | undefined => {
    const valor = redondear(l.valorDbo5 + l.valorSst);
    const iguales = [...libres].filter((r) => cerca(r.valor, valor) && cerca(r.factor, l.factor));
    const mismoUsuario = iguales.filter((r) => claveNombre(r.usuario) === claveNombre(l.usuario));
    const mismoSitio = mismoUsuario.filter((r) => claveNombre(r.establecimiento) === claveNombre(l.establecimiento));
    return mismoSitio[0] ?? mismoUsuario[0] ?? (iguales.length === 1 ? iguales[0] : undefined);
  };
  const puntos: PuntoConsolidado[] = [];
  for (const l of base) {
    const f = facturas.get(l.liquidacion);
    if (!f) throw new ArchivoGdError(`La liquidación ${l.liquidacion} no aparece en ninguna relación de facturas (LSA_LQ_005).`);
    const valor = redondear(l.valorDbo5 + l.valorSst);
    if (!cerca(f.valor, valor)) throw new ArchivoGdError(`El valor de la liquidación ${l.liquidacion} no es el mismo en el informe y en la factura.`);
    const r = buscar(l);
    if (!r) throw new ArchivoGdError(`La liquidación ${l.liquidacion} no aparece en el informe LSA_TRV_007.`);
    libres.delete(r);
    puntos.push({
      liquidacion: l.liquidacion,
      liquidacionFinal: l.liquidacion,
      factura: f.factura,
      nit: f.nit,
      usuarioClave: claveUsuario(f.nit),
      usuario: l.usuario || f.usuario,
      tipoUsuario: r.tipoUsuario || null,
      establecimiento: l.establecimiento,
      punto: l.punto,
      descripcion: l.descripcion || null,
      municipio: r.municipio || null,
      ciiu: r.ciiu || null,
      fuente: r.fuente || null,
      puntoMonitoreo: r.puntoMonitoreo || null,
      autodeclaracion: r.autodeclaracion,
      aceptada: r.aceptada,
      metodo: l.metodo,
      meses: l.meses,
      dias: l.dias,
      horas: l.horas,
      // El 006 muestra el caudal con dos decimales; el 007 trae el que se usó en el cálculo.
      caudal: r.caudal || l.caudal,
      dbo5: l.dbo5,
      sst: l.sst,
      habitantes: l.habitantes,
      factorHabitante: l.factorHabitante,
      cargaDbo5: l.cargaDbo5,
      cargaSst: l.cargaSst,
      ...componentes(r),
      factor: l.factor,
      tarifaDbo5: l.tarifaDbo5,
      tarifaSst: l.tarifaSst,
      valorDbo5: l.valorDbo5,
      valorSst: l.valorSst,
      valor,
      valorInicial: null,
    });
  }

  // 2. Lotes posteriores, en el orden en que se liquidaron: reemplazan todos los puntos del usuario.
  const enBase = new Set(base.map((l) => l.liquidacion));
  const lotes = archivos
    .flatMap((a) => (a.tipo === "FACTURAS" ? [a.filas.filter((f) => !enBase.has(f.liquidacion))] : []))
    .filter((l) => l.length)
    .sort((a, b) => Math.min(...a.map((f) => Number(f.liquidacion))) - Math.min(...b.map((f) => Number(f.liquidacion))));
  for (const lote of lotes) {
    for (const nit of new Set(lote.map((f) => f.nit))) {
      const nuevas = lote.filter((f) => f.nit === nit);
      const propios = puntos.filter((p) => p.nit === nit);
      if (propios.length !== nuevas.length) {
        throw new ArchivoGdError(
          `La liquidación ${nuevas[0]!.liquidacion} vuelve a facturar ${nuevas.length} punto(s) de un usuario que tiene ${propios.length} en el informe LSA_TRV_006. Exporte de nuevo ese informe.`,
        );
      }
      const pendientes = new Set(propios);
      const cambian: FilaFactura[] = [];
      for (const f of nuevas) {
        const igual = [...pendientes].find((p) => cerca(p.valor, f.valor));
        if (!igual) {
          cambian.push(f);
          continue;
        }
        pendientes.delete(igual);
        igual.factura = f.factura;
        igual.liquidacionFinal = f.liquidacion;
      }
      const porValor = [...pendientes].sort((a, b) => b.valor - a.valor);
      cambian
        .sort((a, b) => b.valor - a.valor)
        .forEach((f, i) => {
          const p = porValor[i]!;
          const nuevo = [...libres].find((r) => cerca(r.valor, f.valor) && claveNombre(r.usuario) === claveNombre(p.usuario));
          const inicial = p.valorInicial ?? p.valor;
          if (nuevo) {
            libres.delete(nuevo);
            const { caudal, dbo5, sst, cargaDbo5, cargaSst, valorDbo5, valorSst, autodeclaracion, aceptada } = nuevo;
            Object.assign(p, componentes(nuevo), { caudal, dbo5, sst, cargaDbo5, cargaSst, valorDbo5, valorSst, autodeclaracion, aceptada });
          } else {
            Object.assign(p, corregirCategoria(p, f.valor) ?? { cargaDbo5: null, cargaSst: null, factor: null, valorDbo5: null, valorSst: null });
          }
          Object.assign(p, { factura: f.factura, liquidacionFinal: f.liquidacion, valor: f.valor, valorInicial: inicial });
        });
    }
  }

  return {
    puntos,
    usuarios: new Set(puntos.map((p) => p.nit)).size,
    total: redondear(puntos.reduce((s, p) => s + p.valor, 0)),
    corregidos: puntos.filter((p) => p.valorInicial !== null).length,
    sinDetalle: puntos.filter((p) => p.factor === null).length,
  };
}
