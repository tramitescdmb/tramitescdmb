"use client";

import { useEffect, useState } from "react";
import { PackagePlus, Search } from "lucide-react";

type Resultado = { id: string; numero: string; asunto: string; estado: string; fisico: boolean; serie: string | null; lugar: string | null };

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

/** Busca expedientes por número o asunto, marca los que van en este lugar y los guarda de una vez. */
export function AsignarExpedientes({ ubicacionId, volver, nuevoHref }: { ubicacionId: string; volver: string; nuevoHref: string }) {
  const [texto, setTexto] = useState("");
  const [soloSinLugar, setSoloSinLugar] = useState(false);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [elegidos, setElegidos] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (texto.trim().length < 2) return;
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await fetch(`/api/sgdea/archivo-fisico?q=${encodeURIComponent(texto)}${soloSinLugar ? "&sinLugar=1" : ""}`);
        const j = (await r.json()) as { expedientes?: Resultado[] };
        setResultados(j.expedientes ?? []);
      } catch {
        setResultados([]);
      } finally {
        setBuscando(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [texto, soloSinLugar]);

  function alternar(r: Resultado) {
    setElegidos((prev) => {
      const sig = new Map(prev);
      if (sig.has(r.id)) sig.delete(r.id);
      else sig.set(r.id, r.numero);
      return sig;
    });
  }

  return (
    <section className="rounded-2xl border border-cdmb-200 bg-cdmb-50/40 p-4 shadow-soft print:hidden" aria-labelledby="asignar-titulo">
      <h2 id="asignar-titulo" className="flex items-center gap-2 text-sm font-semibold text-cdmb-900"><PackagePlus className="h-4 w-4" aria-hidden /> Guardar expedientes en este lugar</h2>
      <p className="mt-0.5 text-xs text-stone-600">Escriba el número o parte del asunto, marque los expedientes que ya puso en la caja y guárdelos. Los que estén en otro lugar se mueven a este.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" aria-hidden />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Número o asunto del expediente…" aria-label="Buscar expedientes" className={`${CAMPO} pl-9`} />
        </div>
        <label className="flex items-center gap-2 text-xs text-stone-700"><input type="checkbox" checked={soloSinLugar} onChange={(e) => setSoloSinLugar(e.target.checked)} /> Solo los que no tienen lugar</label>
        <a href={nuevoHref} className="rounded-md border border-cdmb-300 bg-white px-3 py-2 text-sm font-medium text-cdmb-800 hover:bg-cdmb-50">Abrir un expediente físico nuevo</a>
      </div>

      {texto.trim().length >= 2 && (
        <ul className="mt-3 max-h-72 divide-y divide-stone-100 overflow-y-auto rounded-md border border-stone-200 bg-white" aria-live="polite">
          {resultados.length === 0 && <li className="px-3 py-3 text-sm text-stone-500">{buscando ? "Buscando…" : "Ningún expediente coincide."}</li>}
          {resultados.map((r) => (
            <li key={r.id}>
              <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-stone-50">
                <input type="checkbox" checked={elegidos.has(r.id)} onChange={() => alternar(r)} className="mt-1" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-mono font-semibold text-stone-900">{r.numero}</span>
                  {r.serie && <span className="ml-2 rounded-sm bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold text-stone-600">{r.serie}</span>}
                  {r.fisico && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">Físico</span>}
                  <span className="block truncate text-xs text-stone-600">{r.asunto}</span>
                  <span className="block text-[11px] text-stone-500">{r.lugar ? `Ahora en: ${r.lugar}` : "Sin lugar asignado"}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <form action="/api/sgdea/archivo-fisico" method="post" className="mt-3 flex flex-wrap items-end gap-3">
        <input type="hidden" name="accion" value="ubicar" />
        <input type="hidden" name="ubicacionId" value={ubicacionId} />
        <input type="hidden" name="volver" value={volver} />
        {[...elegidos.keys()].map((id) => (<input key={id} type="hidden" name="expedienteId" value={id} />))}
        <label className="min-w-[12rem] text-xs font-medium text-stone-700">Detalle (opcional)
          <input name="detalle" placeholder="Carpeta 4, tomo 2…" className={`${CAMPO} mt-1`} />
        </label>
        <button disabled={elegidos.size === 0} className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:cursor-not-allowed disabled:bg-stone-300">
          {elegidos.size === 0 ? "Marque expedientes para guardarlos" : `Guardar ${elegidos.size} en este lugar`}
        </button>
        {elegidos.size > 0 && <p className="w-full text-xs text-stone-600">{[...elegidos.values()].join(", ")}</p>}
      </form>
    </section>
  );
}
