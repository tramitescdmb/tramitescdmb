"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type DragEvent } from "react";
import { Box, FolderOpen, GripVertical, Hand, Plus, Search, Warehouse } from "lucide-react";
import { StickerTrd, colorSerie } from "@/components/sgdea/CajaArchivo";

type Serie = { codigo: string; nombre: string };
type CajaZona = { id: string; nombre: string; codigo: string | null; expedientes: number; folios: number; series: Serie[] };
type Zona = { id: string; titulo: string; codigo: string | null; cajas: CajaZona[] };
type CajaLibre = { id: string; nombre: string; codigo: string | null; ruta: string; expedientes: number; series: Serie[] };
type ExpLibre = { id: string; numero: string; asunto: string; serie: Serie | null; fisico: boolean };
type Carga = { kind: "caja" | "exp"; ids: string[] };

const BASE = "/correspondencia/archivo-fisico";

/**
 * Escenario para distribuir el archivo: a la izquierda lo que está por colocar (cajas sueltas y expedientes sin lugar),
 * a la derecha el armario con sus estantes. Las cajas se arrastran a un estante y los expedientes a una caja;
 * también se puede marcar y usar el botón «Poner aquí».
 */
export function Distribuidor({ tituloArmario, armarioId, zonas, cajasLibres, expedientesLibres, nuevaCajaDe }: {
  tituloArmario: string;
  armarioId: string;
  zonas: Zona[];
  cajasLibres: CajaLibre[];
  expedientesLibres: ExpLibre[];
  /** Estante donde «Agregar caja» crea una nueva (cada caja nueva se crea ya con su lugar). */
  nuevaCajaDe: { id: string; titulo: string }[];
}) {
  const router = useRouter();
  const [pestana, setPestana] = useState<"cajas" | "exp">(cajasLibres.length > 0 || expedientesLibres.length === 0 ? "cajas" : "exp");
  const [elegidos, setElegidos] = useState<Carga>({ kind: "caja", ids: [] });
  const [sobre, setSobre] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [texto, setTexto] = useState("");
  const [encontrados, setEncontrados] = useState<ExpLibre[] | null>(null);

  useEffect(() => {
    if (texto.trim().length < 2) return;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/sgdea/archivo-fisico?q=${encodeURIComponent(texto)}&sinLugar=1`);
        const j = (await r.json()) as { expedientes?: { id: string; numero: string; asunto: string; fisico: boolean; serie: string | null }[] };
        setEncontrados((j.expedientes ?? []).map((e) => ({ id: e.id, numero: e.numero, asunto: e.asunto, fisico: e.fisico, serie: e.serie ? { codigo: e.serie, nombre: e.serie } : null })));
      } catch {
        setEncontrados([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [texto]);

  const listaExp = texto.trim().length >= 2 && encontrados ? encontrados : expedientesLibres;

  async function enviar(carga: Carga, destinoId: string) {
    setOcupado(true);
    setMensaje(null);
    try {
      const r = await fetch("/api/sgdea/archivo-fisico/distribuir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: carga.kind === "caja" ? "cajas" : "expedientes", ids: carga.ids, destinoId }),
      });
      const j = (await r.json()) as { ok: boolean; mensaje: string };
      setMensaje({ ok: j.ok, texto: j.mensaje });
      if (j.ok) {
        setElegidos({ kind: carga.kind, ids: [] });
        router.refresh();
      }
    } catch {
      setMensaje({ ok: false, texto: "No se pudo completar: revise la conexión e intente de nuevo." });
    } finally {
      setOcupado(false);
    }
  }

  function alternar(kind: "caja" | "exp", id: string) {
    setElegidos((p) => {
      const base = p.kind === kind ? p.ids : [];
      return { kind, ids: base.includes(id) ? base.filter((x) => x !== id) : [...base, id] };
    });
  }

  function empezarArrastre(e: DragEvent, kind: "caja" | "exp", id: string) {
    const ids = elegidos.kind === kind && elegidos.ids.includes(id) ? elegidos.ids : [id];
    e.dataTransfer.setData("text/plain", JSON.stringify({ kind, ids }));
    e.dataTransfer.effectAllowed = "move";
  }

  function leer(e: DragEvent): Carga | null {
    try {
      const c = JSON.parse(e.dataTransfer.getData("text/plain")) as Carga;
      return c && (c.kind === "caja" || c.kind === "exp") && Array.isArray(c.ids) ? c : null;
    } catch {
      return null;
    }
  }

  function soltarEnEstante(e: DragEvent, zonaId: string) {
    e.preventDefault();
    setSobre(null);
    const c = leer(e);
    if (!c) return;
    if (c.kind === "caja") void enviar(c, zonaId);
    else setMensaje({ ok: false, texto: "Los expedientes se sueltan sobre una caja, no sobre el estante." });
  }

  function soltarEnCaja(e: DragEvent, cajaId: string) {
    e.preventDefault();
    e.stopPropagation();
    setSobre(null);
    const c = leer(e);
    if (!c) return;
    if (c.kind === "exp") void enviar(c, cajaId);
    else setMensaje({ ok: false, texto: "Las cajas se sueltan sobre un estante, no sobre otra caja." });
  }

  const permitir = (e: DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setSobre(id);
  };

  const cajasElegidas = elegidos.kind === "caja" ? elegidos.ids.length : 0;
  const expElegidos = elegidos.kind === "exp" ? elegidos.ids.length : 0;

  return (
    <section aria-label="Distribuir el archivo" className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      {/* Lo que falta por colocar */}
      <aside className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 shadow-soft lg:self-start">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Hand className="h-4 w-4 text-cdmb-600" aria-hidden /> Por colocar</h2>
        <p className="text-xs text-stone-500">Arrastre o marque y use «Poner aquí»: cajas a un estante, expedientes a una caja.</p>
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1 text-xs font-medium">
          <button role="tab" aria-selected={pestana === "cajas"} onClick={() => setPestana("cajas")} className={`rounded-md px-2 py-1.5 ${pestana === "cajas" ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"}`}>Cajas ({cajasLibres.length})</button>
          <button role="tab" aria-selected={pestana === "exp"} onClick={() => setPestana("exp")} className={`rounded-md px-2 py-1.5 ${pestana === "exp" ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"}`}>Expedientes ({expedientesLibres.length})</button>
        </div>

        {pestana === "cajas" ? (
          cajasLibres.length === 0 ? (
            <p className="rounded-md bg-stone-50 px-3 py-4 text-center text-xs text-stone-500">No hay cajas fuera de este armario. Cree cajas nuevas directamente en un estante con «Agregar caja».</p>
          ) : (
            <ul className="grid max-h-[28rem] grid-cols-2 gap-2 overflow-y-auto pr-1">
              {cajasLibres.map((c) => {
                const marcada = elegidos.kind === "caja" && elegidos.ids.includes(c.id);
                return (
                  <li key={c.id}>
                    <button type="button" draggable onDragStart={(e) => empezarArrastre(e, "caja", c.id)} onClick={() => alternar("caja", c.id)} aria-pressed={marcada} title={`Ahora en: ${c.ruta}`}
                      className={`group block w-full cursor-grab rounded-md border bg-amber-200 text-left shadow-sm active:cursor-grabbing ${marcada ? "border-vivo-500 ring-2 ring-vivo-400" : "border-amber-500"}`}>
                      <span className="block h-2 rounded-t-[5px] border-b border-amber-400 bg-amber-300" />
                      <span className="block px-1.5 pb-1.5 pt-1">
                        <span className="block rounded border border-stone-300 bg-white px-1 py-0.5 text-center"><span className="block text-[8px] font-semibold uppercase text-stone-500">Caja</span><span className="block text-lg font-bold leading-none text-stone-900">{c.nombre}</span></span>
                        <span className="mt-1 flex min-h-[16px] flex-wrap justify-center gap-0.5">{c.series.slice(0, 2).map((s) => (<StickerTrd key={s.codigo} codigo={s.codigo} titulo={s.nombre} />))}</span>
                        <span className="block text-center text-[10px] text-stone-700">{c.expedientes} exp.</span>
                      </span>
                    </button>
                    <p className="mt-0.5 truncate text-[10px] text-stone-400" title={c.ruta}>{c.ruta.includes("›") ? c.ruta.split(" › ").slice(0, -1).join(" › ") : "Sin lugar"}</p>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-stone-400" aria-hidden />
              <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar expediente sin lugar…" aria-label="Buscar expedientes sin lugar" className="w-full rounded-md border border-stone-200 py-2 pl-8 pr-2 text-xs focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500" />
            </div>
            {listaExp.length === 0 ? (
              <p className="rounded-md bg-stone-50 px-3 py-4 text-center text-xs text-stone-500">No hay expedientes físicos sin lugar.</p>
            ) : (
              <ul className="max-h-[26rem] space-y-1.5 overflow-y-auto pr-1">
                {listaExp.map((x) => {
                  const marcado = elegidos.kind === "exp" && elegidos.ids.includes(x.id);
                  const color = colorSerie(x.serie?.codigo ?? "SIN");
                  return (
                    <li key={x.id}>
                      <button type="button" draggable onDragStart={(e) => empezarArrastre(e, "exp", x.id)} onClick={() => alternar("exp", x.id)} aria-pressed={marcado}
                        className={`flex w-full cursor-grab items-stretch overflow-hidden rounded-md border bg-white text-left text-xs shadow-sm active:cursor-grabbing ${marcado ? "border-vivo-500 ring-2 ring-vivo-400" : "border-stone-200"}`}>
                        <span className="w-1.5 shrink-0" style={{ backgroundColor: color }} aria-hidden />
                        <span className="min-w-0 px-2 py-1.5"><span className="block font-mono font-semibold text-stone-900">{x.numero}</span><span className="block truncate text-[11px] text-stone-500">{x.asunto}</span></span>
                        <GripVertical className="ml-auto mr-1 h-4 w-4 shrink-0 self-center text-stone-300" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        {(cajasElegidas > 0 || expElegidos > 0) && (
          <p className="rounded-md bg-vivo-50 px-2.5 py-1.5 text-xs text-vivo-800">{cajasElegidas > 0 ? `${cajasElegidas} caja(s) marcada(s)` : `${expElegidos} expediente(s) marcado(s)`}: suéltelos en {cajasElegidas > 0 ? "un estante" : "una caja"} o pulse «Poner aquí».</p>
        )}
      </aside>

      {/* El armario */}
      <div className="min-w-0 space-y-2">
        {mensaje && <div role="status" className={`rounded-md px-3 py-2 text-sm ${mensaje.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{mensaje.texto}</div>}
        <div className={`rounded-xl border-[10px] border-amber-900 bg-amber-100 shadow-soft ${ocupado ? "opacity-70" : ""}`} aria-busy={ocupado}>
          <div className="flex items-center justify-between gap-2 border-b-4 border-amber-900 bg-amber-800 px-4 py-2 text-amber-50">
            <p className="flex items-center gap-2 text-sm font-bold"><Warehouse className="h-4 w-4" aria-hidden /> {tituloArmario}</p>
            <p className="text-xs text-amber-100/90">{zonas.length} {zonas.length === 1 ? "estante" : "estantes"} · {zonas.reduce((a, z) => a + z.cajas.length, 0)} caja(s)</p>
          </div>
          {zonas.length === 0 && <p className="px-4 py-10 text-center text-sm text-amber-900/80">Armario vacío: use «Armar el armario de una vez» para crear sus estantes y cajas.</p>}
          {zonas.map((z) => {
            const activo = sobre === z.id;
            return (
              <div key={z.id} onDragOver={(e) => permitir(e, z.id)} onDragLeave={() => setSobre((s) => (s === z.id ? null : s))} onDrop={(e) => soltarEnEstante(e, z.id)} className={`transition-colors ${activo ? "bg-vivo-100" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-1 pt-2">
                  <Link href={`${BASE}/lugar/${z.id}`} className="text-xs font-semibold uppercase tracking-wide text-amber-950 hover:underline">
                    {z.titulo}{z.codigo && <span className="ml-1.5 font-mono font-normal normal-case text-amber-900/70">{z.codigo}</span>}
                  </Link>
                  <span className="flex items-center gap-2 text-[11px] text-amber-900/80">
                    {z.cajas.length} {z.cajas.length === 1 ? "caja" : "cajas"}
                    {cajasElegidas > 0 && (
                      <button type="button" onClick={() => void enviar(elegidos, z.id)} disabled={ocupado} className="rounded bg-cdmb-200 px-2 py-0.5 font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50">Poner aquí {cajasElegidas}</button>
                    )}
                  </span>
                </div>
                <div className={`flex min-h-[9rem] items-end gap-3 overflow-x-auto px-4 pt-2 ${activo ? "outline-dashed outline-2 -outline-offset-4 outline-vivo-500" : ""}`}>
                  {z.cajas.map((c) => {
                    const cajaActiva = sobre === c.id;
                    return (
                      <div key={c.id} className="relative w-[7.25rem] shrink-0" onDragOver={(e) => permitir(e, c.id)} onDragLeave={() => setSobre((s) => (s === c.id ? null : s))} onDrop={(e) => soltarEnCaja(e, c.id)}>
                        <Link href={`${BASE}/lugar/${c.id}`} draggable onDragStart={(e) => empezarArrastre(e, "caja", c.id)} title="Abrir la caja o arrastrarla a otro estante"
                          className={`group block rounded-md border bg-amber-200 shadow-md transition-transform hover:-translate-y-1 ${cajaActiva ? "border-vivo-500 ring-4 ring-vivo-400" : c.expedientes === 0 ? "border-dashed border-amber-400" : "border-amber-500"}`}>
                          <span className="block h-2.5 rounded-t-[5px] border-b border-amber-400 bg-amber-300" />
                          <span className="block px-2 pb-2 pt-1.5">
                            <span className="mx-auto block h-1.5 w-10 rounded-full bg-amber-500/60" aria-hidden />
                            <span className="mt-1.5 block rounded border border-stone-300 bg-white px-1.5 py-1 text-center"><span className="block text-[9px] font-semibold uppercase tracking-wide text-stone-500">Caja</span><span className="block text-xl font-bold leading-none text-stone-900">{c.nombre}</span></span>
                            <span className="mt-1.5 flex min-h-[18px] flex-wrap justify-center gap-0.5">{c.series.slice(0, 3).map((s) => (<StickerTrd key={s.codigo} codigo={s.codigo} titulo={s.nombre} />))}</span>
                            <span className="mt-1 block text-center text-[10px] font-medium text-stone-700">{c.expedientes === 0 ? "Vacía" : `${c.expedientes} exp. · ${c.folios} fol.`}</span>
                          </span>
                        </Link>
                        {expElegidos > 0 && (
                          <button type="button" onClick={() => void enviar(elegidos, c.id)} disabled={ocupado} className="absolute inset-x-1 -top-3 z-10 flex items-center justify-center gap-1 rounded bg-cdmb-200 px-1 py-0.5 text-[10px] font-medium text-cdmb-950 shadow hover:bg-cdmb-300 disabled:opacity-50">
                            <FolderOpen className="h-3 w-3" aria-hidden /> Poner aquí {expElegidos}
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {z.cajas.length === 0 && <p className="pb-6 text-xs text-amber-900/70">Estante sin cajas: arrastre una desde «Por colocar» o agregue una nueva.</p>}
                </div>
                <div className="h-3 bg-amber-800" aria-hidden />
              </div>
            );
          })}
        </div>
        {nuevaCajaDe.length > 0 && (
          <form action="/api/sgdea/archivo-fisico" method="post" className="flex flex-wrap items-end gap-2 rounded-lg border border-stone-200 bg-white p-3 text-sm">
            <input type="hidden" name="accion" value="lote" />
            <input type="hidden" name="tipo" value="CAJA" />
            <input type="hidden" name="volver" value={`${BASE}/lugar/${armarioId}`} />
            <label className="text-xs font-medium text-stone-700">Cajas nuevas<span className="block text-[10px] font-normal text-stone-500">Cada caja nueva se crea ya dentro de un estante</span>
              <input name="cantidad" type="number" min={1} max={50} defaultValue={1} className="mt-1 w-20 rounded-md border border-stone-200 px-2 py-1.5 text-sm" aria-label="Cuántas cajas" />
            </label>
            <label className="text-xs font-medium text-stone-700">¿En qué estante?
              <select name="parentId" required defaultValue={nuevaCajaDe[0]!.id} className="mt-1 block rounded-md border border-stone-200 px-2 py-1.5 text-sm">
                {nuevaCajaDe.map((n) => (<option key={n.id} value={n.id}>{n.titulo}</option>))}
              </select>
            </label>
            <button className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300"><Plus className="h-4 w-4" aria-hidden /><Box className="h-4 w-4" aria-hidden /> Agregar cajas</button>
          </form>
        )}
      </div>
    </section>
  );
}
