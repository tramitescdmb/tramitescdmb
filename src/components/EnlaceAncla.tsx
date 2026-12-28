"use client";

import type { ReactNode } from "react";

/**
 * Enlace a un ancla de la misma página que también funciona si ya se está en esa ancla: vuelve a abrir la pestaña y a
 * llevar la vista allí (las pestañas del expediente siguen el «hashchange», que no ocurre al repetir el mismo enlace).
 */
export function EnlaceAncla({ ancla, className, title, children }: { ancla: string; className?: string; title?: string; children: ReactNode }) {
  return (
    <a
      href={`#${ancla}`}
      title={title}
      className={className}
      onClick={(e) => {
        if (decodeURIComponent(window.location.hash.slice(1)) !== ancla) return;
        e.preventDefault();
        document.getElementById(ancla)?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }}
    >
      {children}
    </a>
  );
}
