import type { ReactNode } from "react";
import Link from "next/link";
import { FotoModulo } from "@/components/ambiente/FotoModulo";
import { MODULOS_AMBIENTE, NOMBRE_AMBIENTE, RUTA_AMBIENTE, type ModuloAmbiente } from "@/lib/ambiente";
import { accesoAmbiente } from "@/lib/ambiente-datos";

/** Marco de cada módulo. Los datos se piden en `contenido`, que no se ejecuta si el micrositio está cerrado. */
export async function PaginaAmbiente({ modulo, titulo, contenido }: { modulo: ModuloAmbiente; titulo: string; contenido: () => Promise<ReactNode> | ReactNode }) {
  if (!(await accesoAmbiente()).puede) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6">
      <nav aria-label="Ruta" className="text-sm font-semibold text-cdmb-700">
        <Link prefetch={false} href={RUTA_AMBIENTE} className="hover:underline">
          {NOMBRE_AMBIENTE}
        </Link>
        <span aria-hidden> › </span>
        <span aria-current="page">{MODULOS_AMBIENTE.find((m) => m.clave === modulo)!.nombre}</span>
      </nav>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-cdmb-900 sm:text-4xl">{titulo}</h1>
      <FotoModulo modulo={modulo} />
      {await contenido()}
    </div>
  );
}

export const Entrada = ({ children }: { children: ReactNode }) => <p className="mt-2 max-w-3xl text-base leading-relaxed text-stone-600">{children}</p>;
export const Nota = ({ children }: { children: ReactNode }) => <p className="mt-3 text-sm leading-relaxed text-stone-600">{children}</p>;
export const Tarjeta = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`rounded-xl border border-stone-200 bg-white p-4 ${className}`}>{children}</div>;
export const DosColumnas = ({ mapa, children }: { mapa: ReactNode; children: ReactNode }) => (
  <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
    {mapa}
    <div className="min-w-0">{children}</div>
  </div>
);
export const SinDatos = () => <Tarjeta className="mt-6 text-stone-600">Esta información no está disponible en este momento.</Tarjeta>;

export const mayuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);
export const cifra = (n: number, decimales = 0) => n.toLocaleString("es-CO", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
