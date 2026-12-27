import Link from "next/link";
import type { ReactNode } from "react";
import { Leaf } from "lucide-react";

/** Encabezado de «Solicitud ambiental» y del catálogo de trámites, con el verde suave de la portada de Minería de datos. */
export function EncabezadoSolicitud({
  titulo,
  children,
  acciones,
  antetitulo = "CDMB · Trámites ambientales en línea",
}: {
  titulo: string;
  children: ReactNode;
  acciones?: ReactNode;
  antetitulo?: string;
}) {
  return (
    <section className="relative overflow-hidden rounded-xl border border-cdmb-200 bg-cdmb-100 px-5 py-7 sm:px-8 sm:py-9">
      <Leaf className="pointer-events-none absolute -right-6 -top-6 h-40 w-40 rotate-12 text-cdmb-600/10 sm:h-52 sm:w-52" aria-hidden />
      <div className="relative">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-cdmb-800">
          <Leaf className="h-3.5 w-3.5" aria-hidden /> {antetitulo}
        </p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">{titulo}</h1>
        <div className="mt-2 max-w-xl text-sm leading-relaxed text-stone-700">{children}</div>
        {acciones && <div className="mt-5 flex flex-wrap gap-2">{acciones}</div>}
      </div>
    </section>
  );
}

export function BotonEncabezado({ href, children, principal = false }: { href: string; children: ReactNode; principal?: boolean }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cdmb-600 ${
        principal ? "bg-acento-200 text-acento-950 shadow-sm hover:bg-acento-300" : "bg-white text-cdmb-800 ring-1 ring-cdmb-300 hover:bg-cdmb-50"
      }`}
    >
      {children}
    </Link>
  );
}

/** Pasos del proceso; resalta el actual. */
export function PasosSolicitud({ actual }: { actual?: 1 | 2 | 3 }) {
  const pasos = [
    { n: 1, titulo: "Elija el trámite", texto: "Busque por nombre o explore por recurso natural." },
    { n: 2, titulo: "Ingrese y diligencie", texto: "Con su correo (código, sin contraseña); luego datos y documentos." },
    { n: 3, titulo: "Reciba su número", texto: "Con él y su cédula o NIT consulta el estado." },
  ];
  return (
    <ol className="grid gap-2 sm:grid-cols-3" aria-label="Pasos de la solicitud">
      {pasos.map((p) => {
        const esActual = actual === p.n;
        const hecho = actual !== undefined && p.n < actual;
        return (
          <li
            key={p.n}
            aria-current={esActual ? "step" : undefined}
            className={`flex items-start gap-3 rounded-2xl border p-3 ${esActual ? "border-cdmb-300 bg-cdmb-50" : "border-stone-200 bg-white"} ${hecho ? "opacity-70" : ""}`}
          >
            <span
              className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs font-bold ${
                esActual || hecho ? "bg-cdmb-200 text-cdmb-950" : "bg-stone-100 text-stone-600"
              }`}
            >
              {p.n}
            </span>
            <span>
              <span className="block text-sm font-semibold text-stone-900">{p.titulo}</span>
              <span className="block text-xs text-stone-500">{p.texto}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
