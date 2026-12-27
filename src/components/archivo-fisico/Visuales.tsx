import Link from "next/link";
import type { ReactNode } from "react";
import { Box, FileCheck2, Folder, Plus, Warehouse } from "lucide-react";
import { colorSerie, StickerTrd } from "@/components/sgdea/CajaArchivo";
import type { LugarFila, NodoArmario, Resumen } from "@/lib/archivo-fisico-datos";
import { ETIQUETA_UBICACION, tiposPermitidos } from "@/lib/ubicaciones-archivo";
import { Field } from "@/components/Field";

export const BASE = "/correspondencia/archivo-fisico";
export const API = "/api/sgdea/archivo-fisico";
const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export const enlaceLugar = (id: string) => `${BASE}/lugar/${id}`;

function Stickers({ series, max = 3 }: { series: Map<string, string>; max?: number }) {
  const lista = [...series.entries()];
  return (
    <>
      {lista.slice(0, max).map(([codigo, nombre]) => (<StickerTrd key={codigo} codigo={codigo} titulo={nombre} />))}
      {lista.length > max && <span className="rounded-sm bg-stone-200 px-1 text-[10px] font-bold leading-4 text-stone-600">+{lista.length - max}</span>}
    </>
  );
}

/** Caja vista de frente, como en el estante: tapa, agarradera, rótulo con su número y los stickers de la TRD de lo que guarda. */
export function CajaLomo({ lugar, resumen }: { lugar: Pick<LugarFila, "id" | "nombre" | "codigo" | "tipo">; resumen: Resumen }) {
  const vacia = resumen.expedientes + resumen.documentosFisicos === 0;
  return (
    <Link href={enlaceLugar(lugar.id)} aria-label={`${ETIQUETA_UBICACION[lugar.tipo]} ${lugar.nombre}: ${resumen.expedientes} expediente(s)`} className="group relative block w-[7.25rem] shrink-0">
      <div className={`rounded-md border shadow-md transition-transform group-hover:-translate-y-1 group-focus-visible:-translate-y-1 ${vacia ? "border-dashed border-amber-400 bg-amber-100" : "border-amber-500 bg-amber-200"}`}>
        <div className={`h-2.5 rounded-t-[5px] border-b ${vacia ? "border-amber-300 bg-amber-200" : "border-amber-400 bg-amber-300"}`} />
        <div className="px-2 pb-2 pt-1.5">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-amber-500/60" aria-hidden />
          <div className="mt-1.5 rounded border border-stone-300 bg-white px-1.5 py-1 text-center">
            <p className="text-[9px] font-semibold uppercase tracking-wide text-stone-500">{ETIQUETA_UBICACION[lugar.tipo]}</p>
            <p className="text-xl font-bold leading-none text-stone-900">{lugar.nombre}</p>
          </div>
          <div className="mt-1.5 flex min-h-[18px] flex-wrap justify-center gap-0.5"><Stickers series={resumen.series} /></div>
          <p className="mt-1 text-center text-[10px] font-medium text-stone-700">{vacia ? "Vacía" : `${resumen.expedientes} exp. · ${resumen.folios} fol.`}</p>
        </div>
      </div>
    </Link>
  );
}

/** Botón de «agregar otra caja» al final de un estante. */
export function HuecoNuevo({ parentId, tipo, volver, etiqueta }: { parentId: string; tipo: string; volver: string; etiqueta: string }) {
  return (
    <form action={API} method="post" className="shrink-0">
      <input type="hidden" name="accion" value="lote" />
      <input type="hidden" name="parentId" value={parentId} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="cantidad" value="1" />
      <input type="hidden" name="volver" value={volver} />
      <button className="flex h-[7.5rem] w-[7.25rem] flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-amber-400 text-xs font-medium text-amber-900 hover:bg-amber-100">
        <Plus className="h-5 w-5" aria-hidden /> {etiqueta}
      </button>
    </form>
  );
}

/** Un estante: el tablero de madera con sus cajas encima. */
export function EstanteVisual({ nodo, nodos, puedeGestionar, volver }: { nodo: NodoArmario; nodos: Map<string, NodoArmario>; puedeGestionar: boolean; volver: string }) {
  const cajas = nodo.hijos;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2">
        <Link href={enlaceLugar(nodo.lugar.id)} className="text-xs font-semibold uppercase tracking-wide text-amber-950 hover:underline">
          {ETIQUETA_UBICACION[nodo.lugar.tipo]} {nodo.lugar.nombre}
          {nodo.lugar.codigo && <span className="ml-1.5 font-mono font-normal normal-case text-amber-900/70">{nodo.lugar.codigo}</span>}
        </Link>
        <span className="text-[11px] text-amber-900/80">{cajas.length} {cajas.length === 1 ? "caja" : "cajas"} · {nodo.total.expedientes} exp.</span>
      </div>
      <div className="flex min-h-[9rem] items-end gap-3 overflow-x-auto px-4 pb-0 pt-2">
        {cajas.map((c) => (<CajaLomo key={c.id} lugar={c} resumen={nodos.get(c.id)!.total} />))}
        {puedeGestionar && <HuecoNuevo parentId={nodo.lugar.id} tipo="CAJA" volver={volver} etiqueta="Agregar caja" />}
        {!puedeGestionar && cajas.length === 0 && <p className="pb-6 text-xs text-amber-900/70">Estante sin cajas.</p>}
      </div>
      <div className="h-3 bg-amber-800" aria-hidden />
    </div>
  );
}

/** Armario dibujado: marco de madera, placa con su nombre y un estante por cada nivel. */
export function ArmarioVisual({ nodo, nodos, puedeGestionar, volver }: { nodo: NodoArmario; nodos: Map<string, NodoArmario>; puedeGestionar: boolean; volver: string }) {
  const estantes = nodo.hijos.filter((h) => h.tipo === "ESTANTE");
  const sueltos = nodo.hijos.filter((h) => h.tipo !== "ESTANTE");
  return (
    <div className="rounded-xl border-[10px] border-amber-900 bg-amber-100 shadow-soft">
      <div className="flex items-center justify-between gap-2 border-b-4 border-amber-900 bg-amber-800 px-4 py-2 text-amber-50">
        <p className="flex items-center gap-2 text-sm font-bold"><Warehouse className="h-4 w-4" aria-hidden /> {ETIQUETA_UBICACION[nodo.lugar.tipo]} {nodo.lugar.nombre}</p>
        <p className="text-xs text-amber-100/90">{estantes.length} {estantes.length === 1 ? "estante" : "estantes"} · {nodo.total.expedientes} expediente(s)</p>
      </div>
      {estantes.map((e) => (<EstanteVisual key={e.id} nodo={nodos.get(e.id)!} nodos={nodos} puedeGestionar={puedeGestionar} volver={volver} />))}
      {sueltos.length > 0 && (
        <div>
          <p className="px-3 pt-2 text-xs font-semibold uppercase tracking-wide text-amber-950">Sin estante</p>
          <div className="flex items-end gap-3 overflow-x-auto px-4 pt-2">{sueltos.map((c) => (<CajaLomo key={c.id} lugar={c} resumen={nodos.get(c.id)!.total} />))}</div>
          <div className="h-3 bg-amber-800" aria-hidden />
        </div>
      )}
      {estantes.length === 0 && sueltos.length === 0 && <p className="px-4 py-8 text-center text-sm text-amber-900/80">Armario vacío: agregue sus estantes con el formulario de abajo.</p>}
    </div>
  );
}

/** Tarjeta de un lugar contenedor (sede, depósito…): qué es, qué guarda y a dónde lleva. */
export function TarjetaLugar({ nodo }: { nodo: NodoArmario }) {
  const l = nodo.lugar;
  const Icono = l.tipo === "ARMARIO" ? Warehouse : l.tipo === "CAJA" ? Box : Folder;
  return (
    <Link href={enlaceLugar(l.id)} className="group block rounded-xl border border-stone-200 bg-white p-4 shadow-soft transition-colors hover:border-cdmb-300 hover:bg-cdmb-50/40">
      <p className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cdmb-50 text-cdmb-700"><Icono className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500">{ETIQUETA_UBICACION[l.tipo]}</span><span className="block truncate">{l.nombre}</span></span>
      </p>
      <p className="mt-2 text-xs text-stone-600">
        {nodo.hijos.length} {nodo.hijos.length === 1 ? "lugar" : "lugares"} dentro · <strong className="text-stone-900">{nodo.total.expedientes}</strong> expediente(s)
      </p>
      <div className="mt-2 flex min-h-[18px] flex-wrap gap-1"><Stickers series={nodo.total.series} max={5} /></div>
    </Link>
  );
}

/** Formulario para agregar lugares: uno con nombre propio o varios seguidos numerados. */
export function AgregarLugares({ parentId, tipoPadre, volver, tiposOfrecidos }: { parentId: string | null; tipoPadre: LugarFila["tipo"] | null; volver: string; tiposOfrecidos?: LugarFila["tipo"][] }) {
  const tipos = tiposOfrecidos ?? tiposPermitidos(tipoPadre);
  if (tipos.length === 0) return null;
  const sugerido = tipos.includes("ESTANTE") && tipoPadre === "ARMARIO" ? "ESTANTE" : tipos.includes("CAJA") && (tipoPadre === "ESTANTE") ? "CAJA" : tipos[0]!;
  return (
    <details className="rounded-xl border border-stone-200 bg-white shadow-soft" open={!parentId}>
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold text-cdmb-800"><Plus className="h-4 w-4" aria-hidden /> {parentId ? "Agregar a este lugar" : "Agregar sede, depósito o armario"}</summary>
      <form action={API} method="post" className="grid gap-3 border-t border-stone-100 p-4 sm:grid-cols-5">
        <input type="hidden" name="accion" value="agregar-lugares" />
        {parentId && <input type="hidden" name="parentId" value={parentId} />}
        <input type="hidden" name="volver" value={volver} />
        <Field label="Qué agregar" required>
          <select name="tipo" defaultValue={sugerido} className={CAMPO}>{tipos.map((t) => (<option key={t} value={t}>{ETIQUETA_UBICACION[t]}</option>))}</select>
        </Field>
        <Field label="Cuántos" help="Si agrega varios, se numeran solos a continuación de los que ya existen.">
          <input name="cantidad" type="number" min={1} max={200} defaultValue={1} className={CAMPO} />
        </Field>
        <Field label="Nombre o número" help="Déjelo vacío para que tome el siguiente número. Si agrega uno solo puede escribir un nombre, por ejemplo «Principal».">
          <input name="nombre" className={CAMPO} />
        </Field>
        <Field label="Código del rótulo" help="Opcional. Con varios, se le suma el número: «E-» da E-1, E-2…">
          <input name="prefijo" className={CAMPO} />
        </Field>
        <div className="flex items-end"><button className="w-full rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Agregar</button></div>
      </form>
    </details>
  );
}

/** Carpeta de un expediente, parada dentro de la caja: pestaña con el color de su serie y su número. */
export function CarpetaVisual({ e }: { e: { id: string; numero: string; asunto: string; folios: number; serie: { codigo: string; nombre: string } | null; digital: boolean; origenFisico: boolean } }) {
  const color = colorSerie(e.serie?.codigo ?? "SIN");
  return (
    <Link href={`/correspondencia/expedientes/${e.id}`} title={`${e.numero} · ${e.asunto}`} className="group relative -mx-0.5 block w-[7.75rem] shrink-0 transition-transform hover:-translate-y-2 focus-visible:-translate-y-2">
      <div className="ml-1 flex h-4 w-[4.5rem] items-center rounded-t-md px-1.5 text-[9px] font-bold text-stone-900" style={{ backgroundColor: color }}>{e.serie?.codigo ?? "—"}</div>
      <div className="flex h-44 flex-col rounded-b-sm rounded-tr-md border border-stone-300 bg-white p-1.5 shadow-md" style={{ borderTopColor: color, borderTopWidth: 3 }}>
        <p className="truncate font-mono text-[9px] font-bold text-stone-900">{e.numero}</p>
        <p className="mt-1 line-clamp-5 text-[10px] leading-snug text-stone-700">{e.asunto}</p>
        <div className="mt-auto flex items-center justify-between gap-1 text-[9px] text-stone-500">
          <span>{e.folios > 0 ? `${e.folios} fol.` : "—"}</span>
          {e.digital && <span title="Tiene copia digital" className="text-emerald-700"><FileCheck2 className="h-3.5 w-3.5" aria-hidden /></span>}
        </div>
      </div>
    </Link>
  );
}

/** Caja abierta de frente: las carpetas asoman por arriba y el rótulo con su nombre va al frente. */
export function CajaAbierta({ nombre, tipo, codigo, ruta, resumen, carpetas, hijos, children }: {
  nombre: string; tipo: string; codigo: string; ruta: string; resumen: Resumen;
  carpetas: Parameters<typeof CarpetaVisual>[0]["e"][]; hijos?: ReactNode; children?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="relative z-10 flex min-h-[12.5rem] items-end gap-1.5 overflow-x-auto px-10 pt-4" role="list" aria-label="Expedientes dentro de la caja">
        {carpetas.length === 0 && (
          <div className="mb-16 flex-1 rounded-lg border-2 border-dashed border-amber-300 bg-amber-50/60 px-4 py-6 text-center text-sm text-amber-900/80">Caja vacía: agregue expedientes con el panel «Guardar expedientes en esta caja».</div>
        )}
        {carpetas.map((c) => (<div role="listitem" key={c.id}><CarpetaVisual e={c} /></div>))}
        {hijos}
      </div>
      <div className="relative z-20 -mt-12 rounded-b-2xl border-2 border-amber-500 bg-amber-200 shadow-soft">
        <div className="h-4 rounded-t-sm border-b-2 border-amber-500 bg-amber-300" />
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="min-w-[14rem] rounded-md border border-stone-300 bg-white px-4 py-2 shadow-sm">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-stone-500">{tipo}</p>
            <p className="text-3xl font-bold leading-tight text-stone-900">{nombre}</p>
            <p className="font-mono text-[11px] text-stone-500">{codigo}</p>
          </div>
          <div className="max-w-sm flex-1 text-xs text-stone-800">
            <div className="flex flex-wrap gap-1"><Stickers series={resumen.series} max={8} />{resumen.series.size === 0 && <span className="text-amber-900/70">Sin stickers: se ponen solos con la serie de cada expediente.</span>}</div>
            <p className="mt-1.5"><strong>{resumen.expedientes}</strong> expediente(s) · <strong>{resumen.folios}</strong> folio(s)</p>
            <p className="mt-0.5 truncate text-amber-950/70">{ruta}</p>
          </div>
        </div>
        <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-amber-500/60" aria-hidden />
      </div>
      {children}
    </div>
  );
}

/** Crea de una vez los estantes de un armario y las cajas de cada estante. */
export function ArmarArmario({ armarioId, volver }: { armarioId: string; volver: string }) {
  return (
    <details className="rounded-xl border border-stone-200 bg-white shadow-soft">
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold text-cdmb-800"><Warehouse className="h-4 w-4" aria-hidden /> Armar el armario</summary>
      <form action={API} method="post" className="grid gap-3 border-t border-stone-100 p-4 sm:grid-cols-4">
        <input type="hidden" name="accion" value="armar-armario" />
        <input type="hidden" name="parentId" value={armarioId} />
        <input type="hidden" name="volver" value={volver} />
        <Field label="Estantes" required help="Se numeran a continuación de los existentes.">
          <input name="estantes" type="number" min={1} max={30} defaultValue={5} className={CAMPO} />
        </Field>
        <Field label="Cajas por estante" help="La numeración de las cajas es continua en todo el armario.">
          <input name="cajas" type="number" min={0} max={50} defaultValue={4} className={CAMPO} />
        </Field>
        <div className="flex items-end sm:col-span-2"><button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Crear estantes y cajas</button></div>
      </form>
    </details>
  );
}

function CajitaMini({ nodo }: { nodo: NodoArmario }) {
  const l = nodo.lugar;
  const primera = [...nodo.total.series.keys()][0];
  const vacia = nodo.total.expedientes === 0;
  return (
    <Link href={enlaceLugar(l.id)} title={`Caja ${l.nombre}: ${nodo.total.expedientes} expediente(s)`} className={`flex h-9 w-9 shrink-0 flex-col overflow-hidden rounded-[3px] border text-center shadow-sm transition-transform hover:-translate-y-0.5 ${vacia ? "border-dashed border-amber-400 bg-amber-100" : "border-amber-600 bg-amber-200"}`}>
      <span className="h-1.5 w-full" style={{ backgroundColor: primera ? colorSerie(primera) : "#d6a35a" }} aria-hidden />
      <span className="flex flex-1 items-center justify-center text-[11px] font-bold leading-none text-stone-900">{l.nombre}</span>
    </Link>
  );
}

/** Un armario visto de lejos: el mueble con sus estantes y, sobre cada uno, sus cajas. */
export function ArmarioMini({ nodo, nodos }: { nodo: NodoArmario; nodos: Map<string, NodoArmario> }) {
  const estantes = nodo.hijos.filter((h) => h.tipo === "ESTANTE").map((h) => nodos.get(h.id)!);
  const sueltas = nodo.hijos.filter((h) => h.tipo === "CAJA").map((h) => nodos.get(h.id)!);
  return (
    <div className="w-72 shrink-0 rounded-lg border-[6px] border-amber-900 bg-amber-100 shadow-soft">
      <Link href={enlaceLugar(nodo.lugar.id)} className="flex items-center justify-between gap-2 bg-amber-800 px-3 py-1.5 text-amber-50 hover:bg-amber-700">
        <span className="flex items-center gap-1.5 text-xs font-bold"><Warehouse className="h-3.5 w-3.5" aria-hidden /> {ETIQUETA_UBICACION[nodo.lugar.tipo]} {nodo.lugar.nombre}</span>
        <span className="text-[10px] text-amber-100/90">{nodo.total.expedientes} exp.</span>
      </Link>
      {estantes.length === 0 && sueltas.length === 0 && <p className="px-3 py-4 text-center text-[11px] text-amber-900/70">Sin estantes</p>}
      {estantes.map((e) => (
        <div key={e.lugar.id}>
          <p className="px-2 pt-1 text-[9px] font-semibold uppercase tracking-wide text-amber-950/80">Estante {e.lugar.nombre}</p>
          <div className="flex min-h-[2.75rem] flex-wrap items-end gap-1 px-2 pt-1">{e.hijos.map((c) => (<CajitaMini key={c.id} nodo={nodos.get(c.id)!} />))}</div>
          <div className="h-1.5 bg-amber-800" aria-hidden />
        </div>
      ))}
      {sueltas.length > 0 && (
        <div>
          <p className="px-2 pt-1 text-[9px] font-semibold uppercase tracking-wide text-amber-950/80">Sin estante</p>
          <div className="flex flex-wrap items-end gap-1 px-2 pt-1">{sueltas.map((c) => (<CajitaMini key={c.lugar.id} nodo={c} />))}</div>
          <div className="h-1.5 bg-amber-800" aria-hidden />
        </div>
      )}
    </div>
  );
}

/** Una sede o depósito visto como un salón: sus armarios en fila y, aparte, las cajas que aún no tienen armario. */
export function EscenaSala({ raiz, nodos }: { raiz: NodoArmario; nodos: Map<string, NodoArmario> }) {
  const todos = [...nodos.values()];
  const armarios = todos.filter((n) => n.lugar.tipo === "ARMARIO");
  const dentroDeArmario = (n: NodoArmario): boolean => {
    let p = n.lugar.parentId ? nodos.get(n.lugar.parentId) : undefined;
    while (p) {
      if (p.lugar.tipo === "ARMARIO") return true;
      p = p.lugar.parentId ? nodos.get(p.lugar.parentId) : undefined;
    }
    return false;
  };
  const cajasSueltas = todos.filter((n) => n.lugar.tipo === "CAJA" && !dentroDeArmario(n));
  const Icono = raiz.lugar.tipo === "ARMARIO" ? Warehouse : Folder;
  return (
    <section className="rounded-xl border border-stone-200 bg-stone-50 shadow-soft" aria-label={`${ETIQUETA_UBICACION[raiz.lugar.tipo]} ${raiz.lugar.nombre}`}>
      <Link href={enlaceLugar(raiz.lugar.id)} className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-4 py-2.5 hover:bg-white">
        <span className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Icono className="h-4 w-4 text-amber-800" aria-hidden /> <span><span className="mr-1.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500">{ETIQUETA_UBICACION[raiz.lugar.tipo]}</span>{raiz.lugar.nombre}</span></span>
        <span className="text-xs text-stone-600">{armarios.length} armario(s) · {todos.filter((n) => n.lugar.tipo === "CAJA").length} caja(s) · {raiz.total.expedientes} expediente(s)</span>
      </Link>
      <div className="flex gap-4 overflow-x-auto p-4">
        {raiz.lugar.tipo === "ARMARIO" ? <ArmarioMini nodo={raiz} nodos={nodos} /> : armarios.map((a) => (<ArmarioMini key={a.lugar.id} nodo={a} nodos={nodos} />))}
        {armarios.length === 0 && cajasSueltas.length === 0 && <p className="py-6 text-sm text-stone-500">Sin armarios: agréguelos desde este lugar.</p>}
      </div>
      {cajasSueltas.length > 0 && (
        <div className="border-t border-dashed border-amber-400 bg-amber-50/60 px-4 py-3">
          <p className="mb-1.5 text-xs font-semibold text-amber-900">Cajas sin armario ({cajasSueltas.length})</p>
          <div className="flex flex-wrap gap-1">{cajasSueltas.map((c) => (<CajitaMini key={c.lugar.id} nodo={c} />))}</div>
        </div>
      )}
    </section>
  );
}
