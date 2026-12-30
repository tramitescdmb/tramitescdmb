import type { ReactNode } from "react";
import Link from "next/link";
import { REDES, type Red } from "@/lib/red-monitoreo";
import { accesoRedMonitoreo, catalogoRed, direccionRed, ultimosDatos } from "@/lib/red-monitoreo-datos";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { describir, SECCIONES } from "@/lib/red-monitoreo-secciones";
import { DescripcionSeccion } from "@/components/red-monitoreo/DescripcionSeccion";
import { Cita } from "@/components/red-monitoreo/Destacado";
import { Icono } from "@/components/red-monitoreo/iconos";
import { cifrasRedes } from "@/lib/red-monitoreo-portada";

/** Separación de las secciones y, al imprimir, escala para que quepan en hoja carta sin partirse. */
export const HOJA = "space-y-4 print:[zoom:0.75] print:[&_section]:break-inside-avoid";

const TITULOS = {
  "/red-monitoreo/tablero": "Tablero",
  "/red-monitoreo": "Consulta de datos",
  "/red-monitoreo/mineria": "Minería de datos",
} as const;

/** La descripción de una sección, con las tablas solo para quien inició sesión. */
export async function DescripcionDe({ seccion, red, className, alcance }: { seccion: string; red?: Red; className?: string; alcance?: string[] }) {
  const d = SECCIONES[seccion];
  return d ? <DescripcionSeccion descripcion={describir(d, (await accesoRedMonitoreo()).verTablas, red)} className={className} alcance={alcance} /> : null;
}

/** Título de una vista y, debajo, qué muestra en términos técnicos. La aplicación, la fuente y los términos se abren en el botón del lado. */
export function TituloVista({ titulo, muestra, seccion = titulo, red, alcance, acciones }: { titulo: string; muestra: string; seccion?: string; red?: Red; /** Qué evalúa y hasta dónde llega. */ alcance?: string[]; /** Descargas de la pantalla, a la derecha del título. */ acciones?: ReactNode }) {
  return (
    <div data-guia="titulo" className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <h1 className="flex items-center gap-2 text-[22px] font-semibold leading-tight text-stone-900">
          <Icono de={titulo} className="h-6 w-6 text-cdmb-600" />
          {titulo}
        </h1>
        <DescripcionDe seccion={seccion} red={red} alcance={alcance} />
        {acciones && <div className="ml-auto">{acciones}</div>}
      </div>
      <Cita>{muestra}</Cita>
    </div>
  );
}

/** Una vista por red: el cuadro de cada una dice hasta qué fecha tiene datos. `filtros` son los que se conservan al cambiar de red. */
/** `encabezado` reemplaza en pantalla el título de la vista; impreso sale el título. */
export async function MarcoRed({ vista, red, muestra, filtros, encabezado, seccion, acciones, children }: { acciones?: ReactNode; vista: keyof typeof TITULOS; red: Red; muestra: string; filtros?: Record<string, string | undefined>; encabezado?: ReactNode; /** Su descripción, si no es la de la vista. */ seccion?: string; children: ReactNode }) {
  const [{ series }, cifras] = await Promise.all([catalogoRed(), cifrasRedes()]);
  const ultimos = new Map(ultimosDatos(series).map((u) => [u.red, u]));
  // Las cifras de cada red son las del Tablero; en las demás pantallas solo se escoge la red.
  const conCifras = vista === "/red-monitoreo/tablero";
  return (
    <div className={HOJA}>
      {encabezado}
      <div className={encabezado ? "hidden print:block" : undefined}>
        <TituloVista titulo={TITULOS[vista]} seccion={seccion} muestra={muestra} red={red} acciones={acciones} />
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
              <span className={`min-w-0 px-3 ${conCifras ? "py-2" : "py-1.5"}`}>
              <span className={`flex items-center gap-2 text-sm font-semibold ${r === red ? "text-cdmb-700" : "text-stone-900"}`}>
                <Icono de={REDES[r].nombre} className="h-5 w-5 text-cdmb-600" />
                {REDES[r].nombre}
              </span>
              {conCifras && <span className="mt-0.5 block text-xs text-stone-600">
                {u ? `Último dato: ${fechaTexto(u.fecha)}` : "Sin datos"}
                {u?.parametro && `, ${u.parametro.replace(/^Material particulado /, "")}`}
              </span>}
              </span>
              {conCifras && x && (
                <span className="flex w-36 flex-none flex-col justify-center px-3 py-1.5 text-right" style={{ backgroundColor: x.fondo, color: x.texto }}>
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
