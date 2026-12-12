"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { ProgresoCopia } from "@/lib/sgdea-respaldo";

type Estado = { progreso: ProgresoCopia | null; ultima: { id: string; fin: string | null; ok: boolean | null } | null };

/**
 * Muestra en vivo el avance de la copia del SGDEA. Consulta cada 2 segundos mientras hay una copia en curso
 * (o recién pedida) y, al terminar, actualiza la página para mostrar el resultado.
 */
export function ProgresoCopiaSgdea({ enCursoInicial, recienPedida }: { enCursoInicial: boolean; recienPedida: boolean }) {
  const router = useRouter();
  const [progreso, setProgreso] = useState<ProgresoCopia | null>(null);
  const [activo, setActivo] = useState(enCursoInicial || recienPedida);
  const vioCopia = useRef(enCursoInicial);

  useEffect(() => {
    if (!activo) return;
    const desde = Date.now();
    let cancelado = false;
    const consultar = async () => {
      try {
        const r = await fetch("/api/sgdea/respaldo/estado", { cache: "no-store" });
        if (!r.ok || cancelado) return;
        const e = (await r.json()) as Estado;
        const corriendo = Boolean(e.progreso) || Boolean(e.ultima && !e.ultima.fin);
        if (corriendo) {
          vioCopia.current = true;
          setProgreso(e.progreso);
          return;
        }
        // Terminó (o nunca arrancó tras 20 s): se recarga la página con el resultado.
        if (vioCopia.current || Date.now() - desde > 20_000) {
          cancelado = true;
          setActivo(false);
          router.replace("/correspondencia/copias-seguridad?terminada=1");
          router.refresh();
        }
      } catch {
        /* se reintenta en la siguiente vuelta */
      }
    };
    void consultar();
    const id = setInterval(consultar, 2000);
    return () => {
      cancelado = true;
      clearInterval(id);
    };
  }, [activo, router]);

  if (!activo) return null;
  const p = progreso;
  const total = p ? p.tablasTotal + p.documentosTotal : 0;
  const hechos = p ? p.tablas + p.documentos : 0;
  const pct = p && total > 0 ? Math.min(100, Math.round((hechos / total) * 100)) : 0;
  const texto = !p
    ? "Preparando la copia…"
    : p.fase === "tablas"
      ? `Copiando las tablas del SGDEA: ${p.tablas} de ${p.tablasTotal}`
      : p.fase === "documentos"
        ? `Copiando documentos: ${p.documentos.toLocaleString("es-CO")} de ${p.documentosTotal.toLocaleString("es-CO")}`
        : "Cerrando la copia y aplicando la retención…";

  return (
    <div role="status" aria-live="polite" className="rounded-md border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
      <p className="flex items-center gap-2 font-medium">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Copia en curso · {texto}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-sky-100" aria-hidden>
        <div className="h-full rounded-full bg-sky-600 transition-all duration-500" style={{ width: `${p ? Math.max(pct, 3) : 3}%` }} />
      </div>
      <p className="mt-1 text-xs text-sky-800">La página se actualiza sola al terminar.</p>
    </div>
  );
}
