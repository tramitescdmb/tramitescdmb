import type { ReactNode } from "react";
import Link from "next/link";
import { REDES, type Red } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo, catalogoRed, direccionRed, ultimosDatos } from "@/lib/red-monitoreo-datos";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { describir, SECCIONES } from "@/lib/red-monitoreo-secciones";
import { DescripcionSeccion } from "@/components/red-monitoreo/DescripcionSeccion";
import { Cita, Parrafo } from "@/components/red-monitoreo/Destacado";
import { Icono } from "@/components/red-monitoreo/iconos";
import { cifrasRedes } from "@/lib/red-monitoreo-portada";

/** Separación de las secciones y, al imprimir, escala para que quepan en hoja carta sin partirse. */
export const HOJA = "space-y-5 print:[zoom:0.75] print:[&_section]:break-inside-avoid";

const TITULOS = {
  "/red-monitoreo/tablero": "Tablero",
  "/red-monitoreo": "Consulta de datos",
  "/red-monitoreo/mineria": "Minería de datos",
} as const;

/** La descripción de una sección, con las tablas solo para quien inició sesión. */
export async function DescripcionDe({ seccion, red, className }: { seccion: string; red?: Red; className?: string }) {
  const d = SECCIONES[seccion];
  return d ? <DescripcionSeccion descripcion={describir(d, (await accesoRedMonitoreo()).conSesion, red)} className={className} /> : null;
}

/** Título de una vista y qué muestra en términos técnicos: en pantallas anchas, uno al lado del otro. Debajo, para qué sirve y cómo se usa. */
export function TituloVista({ titulo, muestra, apilado = false, seccion = titulo, red }: { titulo: string; muestra: string; apilado?: boolean; seccion?: string; red?: Red }) {
  return (
    <div className="min-w-0 space-y-3">
    <div className={`space-y-2 ${apilado ? "" : "lg:flex lg:items-center lg:gap-5 lg:space-y-0 print:block print:space-y-2"}`}>
      <h1 className="flex flex-none items-center gap-2.5 text-2xl font-semibold text-stone-900">
        <Icono de={titulo} className="h-7 w-7 text-cdmb-600" />
        {titulo}
      </h1>
      <div className={apilado ? "" : "lg:border-l lg:border-stone-300 lg:pl-5 print:border-0 print:pl-0"}>
        <Cita>{muestra}</Cita>
      </div>
    </div>
    <DescripcionDe seccion={seccion} red={red} />
    </div>
  );
}

/** Abre una pantalla con su nombre, su objeto y, en prosa, qué evalúa y hasta dónde llega. */
export function Presentacion({ titulo, objeto, descripcion = [], accion, children }: { titulo: string; objeto: string; descripcion?: string[]; accion?: ReactNode; children?: ReactNode }) {
  return (
    <section className="rounded-md border border-stone-200 bg-white px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <TituloVista apilado titulo={titulo} muestra={objeto} />
        </div>
        {accion && <div className="flex-none print:hidden">{accion}</div>}
      </div>
      <div className="mt-3 space-y-2 border-t border-stone-100 pt-3 text-sm leading-relaxed text-stone-600">
        {/* En columnas: renglones más cortos. */}
        {descripcion.length > 0 && (
          <div className={`space-y-2 ${descripcion.length > 2 ? "lg:columns-3 lg:gap-10" : descripcion.length > 1 ? "lg:columns-2 lg:gap-10" : ""}`}>
            {descripcion.map((t) => (
              <Parrafo key={t}>{t}</Parrafo>
            ))}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

/** Una vista por red: el cuadro de cada una dice hasta qué fecha tiene datos. `filtros` son los que se conservan al cambiar de red. */
/** `encabezado` reemplaza en pantalla el título de la vista; impreso sale el título. */
export async function MarcoRed({ vista, red, muestra, filtros, encabezado, seccion, children }: { vista: keyof typeof TITULOS; red: Red; muestra: string; filtros?: Record<string, string | undefined>; encabezado?: ReactNode; /** Su descripción, si no es la de la vista. */ seccion?: string; children: ReactNode }) {
  const [{ series }, cifras] = await Promise.all([catalogoRed(), cifrasRedes()]);
  const ultimos = new Map(ultimosDatos(series).map((u) => [u.red, u]));
  return (
    <div className={HOJA}>
      {encabezado}
      <div className={encabezado ? "hidden print:block" : undefined}>
        <TituloVista titulo={TITULOS[vista]} seccion={seccion} muestra={muestra} red={red} />
      </div>
      <nav className="grid gap-2 sm:grid-cols-3 sm:gap-3 print:hidden" aria-label="Redes">
        {(Object.keys(REDES) as Red[]).map((r) => {
          const u = ultimos.get(r);
          const x = cifras[r];
          return (
            <Link
              key={r}
              prefetch={false}
              href={`${vista}?${direccionRed({ red: r, ...filtros })}`}
              aria-current={r === red ? "page" : undefined}
              className={`flex items-stretch justify-between overflow-hidden rounded-md border bg-white ${r === red ? "border-cdmb-600 ring-1 ring-cdmb-600" : "border-stone-200 hover:border-stone-400"}`}
            >
              <span className="min-w-0 px-4 py-2.5">
              <span className={`flex items-center gap-2 text-sm font-semibold ${r === red ? "text-cdmb-700" : "text-stone-900"}`}>
                <Icono de={REDES[r].nombre} className="h-5 w-5 text-cdmb-600" />
                {REDES[r].nombre}
              </span>
              <span className="mt-0.5 block text-xs text-stone-600">
                {u ? `Último dato: ${fechaTexto(u.fecha)}` : "Sin datos"}
                {u?.parametro && `, ${u.parametro.replace(/^Material particulado /, "")}`}
              </span>
              </span>
              {x && (
                <span className="flex w-36 flex-none flex-col justify-center px-3 py-2 text-right" style={{ backgroundColor: x.fondo, color: x.texto }}>
                  <span className="text-xl font-semibold leading-none tabular-nums">{x.valor}</span>
                  <span className="mt-1 text-xs font-semibold leading-tight">{x.categoria}</span>
                  <span className="text-[11px] leading-tight">{x.rotulo}</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
