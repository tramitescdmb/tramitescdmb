import Link from "next/link";

/** Toda la jurisdicción primero y, después, cada municipio. `enlace` recibe null para la jurisdicción. */
export function FiltroMunicipio({ municipios, elegido, enlace }: { municipios: string[]; elegido: string | null; enlace: (municipio: string | null) => string }) {
  return (
    <nav aria-label="Jurisdicción o municipio" className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 bg-white p-1 print:hidden">
      {[null, ...municipios].map((m) => (
        <Link key={m ?? ""} prefetch={false} href={enlace(m)} aria-current={m === elegido ? "true" : undefined} className={`rounded px-2 py-1.5 text-[13px] font-medium ${m === elegido ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
          {m ?? "Toda la jurisdicción"}
        </Link>
      ))}
    </nav>
  );
}
