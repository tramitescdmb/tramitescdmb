"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

/** Botón flotante «Subir al inicio» para las páginas largas de GECON; aparece al bajar más de una pantalla (28-dic-2026). */
export function BotonSubirInicio() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const revisar = () => setVisible(window.scrollY > window.innerHeight);
    revisar();
    window.addEventListener("scroll", revisar, { passive: true });
    return () => window.removeEventListener("scroll", revisar);
  }, []);

  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Subir al inicio de la página"
      title="Subir al inicio"
      className="fixed bottom-5 right-5 z-40 flex items-center gap-1.5 rounded-full border border-cdmb-200 bg-white px-3 py-2 text-xs font-semibold text-cdmb-700 shadow-lg transition hover:border-cdmb-400 hover:bg-cdmb-50 print:hidden"
    >
      <ArrowUp className="h-4 w-4" aria-hidden />
      Subir al inicio
    </button>
  );
}
