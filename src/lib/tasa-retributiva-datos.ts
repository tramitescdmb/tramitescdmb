import type { TasaRetributivaPunto } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { redondear, type EntradaLiquidacion } from "@/lib/tasa-retributiva";
import type { PuntoConsolidado } from "@/lib/tasa-retributiva-importar";

export const RUTA_TASA = "/tramites-ambientales/tasa-retributiva";

export type PuntoTasa = Omit<TasaRetributivaPunto, "valor" | "valorDbo5" | "valorSst" | "valorInicial"> & {
  valor: number;
  valorDbo5: number | null;
  valorSst: number | null;
  valorInicial: number | null;
};

const plano = (p: TasaRetributivaPunto): PuntoTasa => ({
  ...p,
  valor: Number(p.valor),
  valorDbo5: p.valorDbo5 === null ? null : Number(p.valorDbo5),
  valorSst: p.valorSst === null ? null : Number(p.valorSst),
  valorInicial: p.valorInicial === null ? null : Number(p.valorInicial),
});

export async function aniosTasa(): Promise<{ anio: number; puntos: number; valor: number; cargadoEn: Date | null }[]> {
  const g = await db.tasaRetributivaPunto.groupBy({ by: ["anio"], _count: { _all: true }, _sum: { valor: true }, _max: { cargadoEn: true }, orderBy: { anio: "desc" } });
  return g.map((x) => ({ anio: x.anio, puntos: x._count._all, valor: Number(x._sum.valor ?? 0), cargadoEn: x._max.cargadoEn }));
}

/** Año pedido si tiene datos; si no, el más reciente. */
export function anioElegido(anios: { anio: number }[], pedido: string | undefined): number | null {
  const n = Number(pedido);
  return anios.find((a) => a.anio === n)?.anio ?? anios[0]?.anio ?? null;
}

export async function puntosDelAnio(anio: number): Promise<PuntoTasa[]> {
  return (await db.tasaRetributivaPunto.findMany({ where: { anio }, orderBy: { valor: "desc" } })).map(plano);
}

export async function puntosDelUsuario(anio: number, usuarioClave: string): Promise<PuntoTasa[]> {
  return (await db.tasaRetributivaPunto.findMany({ where: { anio, usuarioClave }, orderBy: { valor: "desc" } })).map(plano);
}

export async function puntoTasa(id: string): Promise<PuntoTasa | null> {
  const p = await db.tasaRetributivaPunto.findUnique({ where: { id } });
  return p ? plano(p) : null;
}

/** Reemplaza el año completo: así una nueva exportación nunca deja puntos repetidos ni de dos cargas distintas. */
export async function guardarAnio(anio: number, puntos: PuntoConsolidado[]): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.tasaRetributivaPunto.deleteMany({ where: { anio } });
    await tx.tasaRetributivaPunto.createMany({ data: puntos.map((p) => ({ anio, ...p })) });
  });
}

const LUGARES: Record<string, string> = { RIO: "Río", PLAYON: "Playón", GIRON: "Girón", SURATA: "Suratá", FRIO: "Frío", MEDELLIN: "Medellín" };
const MENORES = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y"]);
/** «RIO DE ORO» se muestra «Río de Oro». */
export function nombreLugar(v: string | null): string {
  if (!v) return "Sin dato";
  return v
    .trim()
    .split(/\s+/)
    .map((p, i) => {
      const [, antes = "", palabra = p] = /^([(/]*)(.*)$/.exec(p) ?? [];
      const conocida = LUGARES[palabra.toUpperCase().normalize("NFD").replace(/[\u0300-\u0302]/g, "")];
      if (conocida) return antes + conocida;
      return i > 0 && MENORES.has(palabra) ? palabra.toLowerCase() : antes + palabra.charAt(0) + palabra.slice(1).toLowerCase();
    })
    .join(" ");
}

export type Agrupado = { clave: string; etiqueta: string; valor: number; puntos: number; dbo5: number; sst: number };

export function agrupar(puntos: PuntoTasa[], clave: (p: PuntoTasa) => string, etiqueta: (p: PuntoTasa) => string): Agrupado[] {
  const m = new Map<string, Agrupado>();
  for (const p of puntos) {
    const k = clave(p);
    const g = m.get(k) ?? { clave: k, etiqueta: etiqueta(p), valor: 0, puntos: 0, dbo5: 0, sst: 0 };
    g.valor = redondear(g.valor + p.valor);
    g.puntos += 1;
    g.dbo5 += p.cargaDbo5 ?? 0;
    g.sst += p.cargaSst ?? 0;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor);
}

export type UsuarioTasa = Agrupado & { nit: string; municipios: string[]; factorMin: number | null; factorMax: number | null; sinDetalle: number };

export function usuariosTasa(puntos: PuntoTasa[]): UsuarioTasa[] {
  const porClave = Map.groupBy(puntos, (p) => p.usuarioClave);
  return agrupar(puntos, (p) => p.usuarioClave, (p) => p.usuario).map((g) => {
    const propios = porClave.get(g.clave)!;
    const factores = propios.flatMap((p) => (p.factor === null ? [] : [p.factor]));
    return {
      ...g,
      nit: propios[0]!.nit,
      municipios: [...new Set(propios.map((p) => nombreLugar(p.municipio)))],
      factorMin: factores.length ? Math.min(...factores) : null,
      factorMax: factores.length ? Math.max(...factores) : null,
      sinDetalle: propios.filter((p) => p.factor === null).length,
    };
  });
}

export function promedioFactor(puntos: PuntoTasa[]): number | null {
  const f = puntos.flatMap((p) => (p.factor === null ? [] : [p.factor]));
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null;
}

/** Los nombres largos que terminan en su sigla empiezan por ella: «EMPRESA DE SERVICIOS… - SIGLA» se lee «SIGLA, EMPRESA DE SERVICIOS…». */
export function nombreCorto(v: string): string {
  const m = v.length > 34 ? /^(.{20,}?)\s*[-–]\s*([^-–]{3,24})$/.exec(v.trim()) : null;
  return m ? `${m[2]}, ${m[1]}` : v;
}

const sinTildes = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function coincideUsuario(u: { etiqueta: string; nit: string }, q: string): boolean {
  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  const nit = q.replace(/[.\s-]/g, "");
  return palabras.every((w) => sinTildes(u.etiqueta).includes(w)) || (/^\d{4,}$/.test(nit) && u.nit.includes(nit.replace(/^0+/, "")));
}

export const etiquetaPunto = (p: PuntoTasa) => `${p.descripcion || p.establecimiento} (descarga ${p.punto})`;

/** Datos del punto para el liquidador; null si no se tiene su detalle técnico vigente. */
export function entradaDesdePunto(p: PuntoTasa): EntradaLiquidacion | null {
  if (p.factor === null || p.ccm === null || p.cnbi === null) return null;
  return {
    metodo: p.metodo === "FACTOR" ? "FACTOR" : "CARACTERIZACION",
    meses: p.meses,
    dias: p.dias,
    horas: p.horas,
    caudal: p.caudal,
    dbo5: p.dbo5,
    sst: p.sst,
    habitantes: p.habitantes,
    factorHabitante: p.factorHabitante,
    ica: p.ica ?? 0,
    caudalVertido: p.caudalVertido ?? 0,
    caudalRio: p.caudalRio ?? 0,
    dbo5Relacion: p.dbo5Relacion ?? 0,
    dqo: p.dqo ?? 0,
    ccm: p.ccm,
    cnbi: p.cnbi,
    prestador: (p.ve ?? 0) > 0,
    avances: { cci: p.avanceCci, cev: p.avanceCev, cds: p.avanceCds, ccs: p.avanceCcs },
    tarifaDbo5: p.tarifaDbo5,
    tarifaSst: p.tarifaSst,
  };
}
