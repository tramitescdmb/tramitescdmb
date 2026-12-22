import { db } from "@/lib/db";
import type { TipoUbicacionArchivo } from "@/generated/prisma/client";
import { SEPARADOR_RUTA } from "@/lib/ubicaciones-archivo";

const LIMITE_FILAS = 5000;

export type LugarFila = { id: string; tipo: TipoUbicacionArchivo; nombre: string; codigo: string | null; parentId: string | null; ruta: string; activa: boolean; bajaEn: Date | null };
export type ExpedienteEnLugar = {
  id: string; numero: string; asunto: string; estado: string; ubicacionId: string | null; ubicacionDetalle: string | null; origenFisico: boolean;
  fechaApertura: Date; fechaCierre: Date | null;
  serie: { codigo: string; nombre: string } | null; subserie: { codigo: string; nombre: string } | null;
  fisicos: { numeroFolios: number }[];
  _count: { documentos: number };
};
export type FisicoEnLugar = { id: string; orden: number; titulo: string; soporte: string; numeroFolios: number; ubicacionId: string | null; expediente: { id: string; numero: string; serie: { codigo: string; nombre: string } | null } };

export type Resumen = { expedientes: number; folios: number; documentosFisicos: number; series: Map<string, string>; desde: Date | null; hasta: Date | null };

export const resumenVacio = (): Resumen => ({ expedientes: 0, folios: 0, documentosFisicos: 0, series: new Map(), desde: null, hasta: null });

export function sumarResumen(a: Resumen, b: Resumen): Resumen {
  const series = new Map(a.series);
  for (const [k, v] of b.series) series.set(k, v);
  const menor = (x: Date | null, y: Date | null) => (x && y ? (x < y ? x : y) : x ?? y);
  const mayor = (x: Date | null, y: Date | null) => (x && y ? (x > y ? x : y) : x ?? y);
  return { expedientes: a.expedientes + b.expedientes, folios: a.folios + b.folios, documentosFisicos: a.documentosFisicos + b.documentosFisicos, series, desde: menor(a.desde, b.desde), hasta: mayor(a.hasta, b.hasta) };
}

export const foliosDe = (e: Pick<ExpedienteEnLugar, "fisicos">) => e.fisicos.reduce((a, f) => a + f.numeroFolios, 0);

export type NodoArmario = {
  lugar: LugarFila;
  hijos: LugarFila[];
  expedientes: ExpedienteEnLugar[];
  fisicos: FisicoEnLugar[];
  /** Lo que hay en este lugar y en todo lo que contiene. */
  total: Resumen;
};

/** Reúne el lugar, todo lo que contiene y los expedientes ubicados, con totales por lugar. Función pura para poder probarla. */
export function armarNodos(lugares: LugarFila[], expedientes: ExpedienteEnLugar[], fisicos: FisicoEnLugar[]): Map<string, NodoArmario> {
  const nodos = new Map<string, NodoArmario>();
  for (const l of lugares) nodos.set(l.id, { lugar: l, hijos: [], expedientes: [], fisicos: [], total: resumenVacio() });
  for (const l of lugares) if (l.parentId) nodos.get(l.parentId)?.hijos.push(l);
  for (const n of nodos.values()) n.hijos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  for (const e of expedientes) {
    const n = e.ubicacionId ? nodos.get(e.ubicacionId) : null;
    if (!n) continue;
    n.expedientes.push(e);
    n.total = sumarResumen(n.total, {
      expedientes: 1, folios: foliosDe(e), documentosFisicos: 0,
      series: new Map(e.serie ? [[e.serie.codigo, e.serie.nombre]] : []),
      desde: e.fechaApertura, hasta: e.fechaCierre ?? e.fechaApertura,
    });
  }
  for (const f of fisicos) {
    const n = f.ubicacionId ? nodos.get(f.ubicacionId) : null;
    if (!n) continue;
    n.fisicos.push(f);
    n.total = sumarResumen(n.total, { expedientes: 0, folios: f.numeroFolios, documentosFisicos: 1, series: new Map(f.expediente.serie ? [[f.expediente.serie.codigo, f.expediente.serie.nombre]] : []), desde: null, hasta: null });
  }
  // De abajo hacia arriba: cada lugar suma lo de sus hijos (los más profundos primero).
  const profundidad = (l: LugarFila) => l.ruta.split(SEPARADOR_RUTA).length;
  for (const l of [...lugares].sort((a, b) => profundidad(b) - profundidad(a))) {
    const padre = l.parentId ? nodos.get(l.parentId) : null;
    if (padre) padre.total = sumarResumen(padre.total, nodos.get(l.id)!.total);
  }
  return nodos;
}

/** Carga un lugar con todo su contenido (descendientes, expedientes y documentos físicos ubicados en ellos). */
export async function cargarArmario(id: string, incluirBajas = false) {
  const raiz = await db.ubicacionArchivo.findUnique({ where: { id } });
  if (!raiz) return null;
  const descendientes = await db.ubicacionArchivo.findMany({
    where: { ruta: { startsWith: `${raiz.ruta}${SEPARADOR_RUTA}` }, ...(incluirBajas ? {} : { bajaEn: null }) },
    orderBy: { ruta: "asc" },
    take: LIMITE_FILAS,
  });
  const lugares: LugarFila[] = [raiz, ...descendientes];
  const ids = lugares.map((l) => l.id);
  const [expedientes, fisicos] = await Promise.all([
    db.expedienteDocumental.findMany({
      where: { ubicacionId: { in: ids } },
      orderBy: { numero: "asc" },
      take: LIMITE_FILAS,
      select: {
        id: true, numero: true, asunto: true, estado: true, ubicacionId: true, ubicacionDetalle: true, origenFisico: true, fechaApertura: true, fechaCierre: true,
        serie: { select: { codigo: true, nombre: true } },
        subserie: { select: { codigo: true, nombre: true } },
        fisicos: { where: { retiradoEn: null }, select: { numeroFolios: true } },
        _count: { select: { documentos: { where: { retiradoEn: null } } } },
      },
    }),
    db.documentoFisico.findMany({
      where: { ubicacionId: { in: ids }, retiradoEn: null },
      orderBy: [{ expedienteDocumentalId: "asc" }, { orden: "asc" }],
      take: LIMITE_FILAS,
      select: { id: true, orden: true, titulo: true, soporte: true, numeroFolios: true, ubicacionId: true, expediente: { select: { id: true, numero: true, serie: { select: { codigo: true, nombre: true } } } } },
    }),
  ]);
  const nodos = armarNodos(lugares, expedientes as ExpedienteEnLugar[], fisicos as FisicoEnLugar[]);
  return { raiz: nodos.get(id)!, nodos };
}

export type CajaDisponible = { id: string; nombre: string; codigo: string | null; ruta: string; expedientes: number; series: { codigo: string; nombre: string }[] };
export type ExpedienteDisponible = { id: string; numero: string; asunto: string; serie: { codigo: string; nombre: string } | null; fisico: boolean };

/** Lo que se puede arrastrar al armario: cajas que están fuera de él y expedientes físicos todavía sin lugar. */
export async function cargarDisponibles(rutaContenedor: string, limite = 60): Promise<{ cajas: CajaDisponible[]; expedientes: ExpedienteDisponible[] }> {
  const dentro = `${rutaContenedor}${SEPARADOR_RUTA}`;
  const [cajas, expedientes] = await Promise.all([
    db.ubicacionArchivo.findMany({
      where: { tipo: "CAJA", activa: true, bajaEn: null, NOT: { ruta: { startsWith: dentro } } },
      orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { ruta: "asc" }],
      take: limite,
      select: { id: true, nombre: true, codigo: true, ruta: true, expedientes: { select: { serie: { select: { codigo: true, nombre: true } } } } },
    }),
    db.expedienteDocumental.findMany({
      where: { ubicacionId: null, bajaFisicaEn: null, origen: "SGDEA", OR: [{ origenFisico: true }, { fisicos: { some: { retiradoEn: null } } }] },
      orderBy: { numero: "asc" },
      take: limite,
      select: { id: true, numero: true, asunto: true, origenFisico: true, serie: { select: { codigo: true, nombre: true } } },
    }),
  ]);
  return {
    cajas: cajas.map((c) => {
      const series = new Map<string, string>();
      for (const e of c.expedientes) if (e.serie) series.set(e.serie.codigo, e.serie.nombre);
      return { id: c.id, nombre: c.nombre, codigo: c.codigo, ruta: c.ruta, expedientes: c.expedientes.length, series: [...series].map(([codigo, nombre]) => ({ codigo, nombre })) };
    }),
    expedientes: expedientes.map((e) => ({ id: e.id, numero: e.numero, asunto: e.asunto.slice(0, 120), serie: e.serie, fisico: e.origenFisico })),
  };
}

export type ZonaEstante = { id: string; titulo: string; codigo: string | null; cajas: { id: string; nombre: string; codigo: string | null; expedientes: number; folios: number; series: { codigo: string; nombre: string }[] }[] };

/** Los estantes de un armario (o el propio estante) con sus cajas, en la forma plana que usa la pantalla de distribuir. */
export function zonasDe(nodo: NodoArmario, nodos: Map<string, NodoArmario>): ZonaEstante[] {
  const caja = (l: LugarFila) => {
    const t = nodos.get(l.id)!.total;
    return { id: l.id, nombre: l.nombre, codigo: l.codigo, expedientes: t.expedientes, folios: t.folios, series: [...t.series].map(([codigo, nombre]) => ({ codigo, nombre })) };
  };
  if (nodo.lugar.tipo === "ESTANTE") return [{ id: nodo.lugar.id, titulo: `Estante ${nodo.lugar.nombre}`, codigo: nodo.lugar.codigo, cajas: nodo.hijos.filter((h) => h.tipo === "CAJA").map(caja) }];
  const zonas: ZonaEstante[] = nodo.hijos.filter((h) => h.tipo === "ESTANTE").map((e) => ({
    id: e.id, titulo: `Estante ${e.nombre}`, codigo: e.codigo, cajas: nodos.get(e.id)!.hijos.filter((h) => h.tipo === "CAJA").map(caja),
  }));
  const sueltas = nodo.hijos.filter((h) => h.tipo === "CAJA").map(caja);
  if (sueltas.length > 0) zonas.push({ id: nodo.lugar.id, titulo: "Cajas sin estante", codigo: null, cajas: sueltas });
  return zonas;
}
