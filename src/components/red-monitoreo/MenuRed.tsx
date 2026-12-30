"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { esRed } from "@/lib/red-monitoreo";
import { Emblema } from "@/components/red-monitoreo/Emblema";
import { Icono } from "@/components/red-monitoreo/iconos";

type Vista = { href: string; nombre: string; /** Otras direcciones que son parte de la vista. */ incluye?: string[] };
type Grupo = { nombre: string; vistas: Vista[] };

const PANORAMA = "/red-monitoreo/panorama";
const FICHA = "/red-monitoreo/municipio";

/** Cinco opciones, en el orden en que se usan: primero el estado general, luego el dato, la norma, el análisis y el informe. */
const GRUPOS: Grupo[] = [
  {
    nombre: "Panorama",
    vistas: [
      { href: PANORAMA, nombre: "Jurisdicción y municipios" },
      { href: FICHA, nombre: "Ficha ambiental" },
      { href: "/red-monitoreo/tablero", nombre: "Tablero por red" },
      { href: "/red-monitoreo/sismos", nombre: "Sismos" },
      { href: "/red-monitoreo/visor", nombre: "Visor" },
    ],
  },
  { nombre: "Consulta de datos", vistas: [{ href: "/red-monitoreo", nombre: "Consulta de datos" }] },
  { nombre: "Cumplimiento normativo", vistas: [{ href: "/red-monitoreo/limites", nombre: "Cumplimiento normativo", incluye: ["/red-monitoreo/niveles", "/red-monitoreo/rios", "/red-monitoreo/normativa"] }] },
  {
    nombre: "Análisis",
    vistas: [
      { href: "/red-monitoreo/mineria", nombre: "Minería de datos", incluye: ["/red-monitoreo/avanzado"] },
      { href: "/red-monitoreo/satelite", nombre: "Datos satelitales" },
      { href: "/red-monitoreo/analisis-sismos", nombre: "Análisis de sismos" },
    ],
  },
  { nombre: "Informes", vistas: [{ href: "/red-monitoreo/informes", nombre: "Informes" }] },
];

const bajo = (ruta: string, base: string) => ruta === base || (base !== "/red-monitoreo" && ruta.startsWith(`${base}/`));
const esta = (ruta: string, { href, incluye = [] }: Vista) => [href, ...incluye].some((x) => bajo(ruta, x));

/** Lo que puede ver cada quien. Un grupo sin vistas no sale. */
export const gruposVisibles = (mineria: boolean, informes: boolean): Grupo[] => {
  const oculta = [...(mineria ? [] : ["/red-monitoreo/mineria"]), ...(informes ? [] : ["/red-monitoreo/informes"])];
  return GRUPOS.map((g) => ({ ...g, vistas: g.vistas.filter((v) => !oculta.includes(v.href)) })).filter((g) => g.vistas.length);
};

/** Las opciones del módulo. Estado de la red, sincronización y ayuda van aparte, en la parte de arriba del encabezado. */
export function MenuRed({ mineria, informes }: { mineria: boolean; informes: boolean }) {
  const ruta = usePathname();
  const red = useSearchParams().get("red");
  const consulta = esRed(red) ? `?red=${red}` : "";
  return (
    <nav className="-mx-1.5 grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:gap-2 print:hidden" aria-label="Red de monitoreo">
      {gruposVisibles(mineria, informes).map(({ nombre, vistas }) => {
        const activo = vistas.some((v) => esta(ruta, v));
        return (
          <Link key={nombre} data-seccion={nombre} prefetch={false} href={`${vistas[0].href}${consulta}`} aria-current={activo ? "page" : undefined} className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium leading-tight ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
            <Icono de={nombre} />
            {nombre}
          </Link>
        );
      })}
    </nav>
  );
}

/** Las vistas de la opción abierta, cuando tiene más de una. */
export function SubmenuRed({ mineria, informes }: { mineria: boolean; informes: boolean }) {
  const ruta = usePathname();
  const actual = useSearchParams();
  const red = actual.get("red");
  /** Entre el Panorama y la ficha se conservan el municipio y las fechas; entre las demás, la red. */
  const consulta = (href: string) => {
    if (href !== PANORAMA && href !== FICHA) return esRed(red) ? `?red=${red}` : "";
    const lugar = actual.get(ruta === FICHA ? "nombre" : "municipio");
    const fechas = [PANORAMA, FICHA].includes(ruta) ? ["desde", "hasta"].map((k) => [k, actual.get(k)]) : [];
    const q = new URLSearchParams([[href === FICHA ? "nombre" : "municipio", lugar], ...fechas].filter((x): x is [string, string] => Boolean(x[1])));
    return q.size ? `?${q}` : "";
  };
  const grupo = gruposVisibles(mineria, informes).find((g) => g.vistas.some((v) => esta(ruta, v)));
  if (!grupo || grupo.vistas.length < 2) return null;
  return (
    <nav className="mb-3 flex flex-wrap gap-2 print:hidden" aria-label={grupo.nombre}>
      {grupo.vistas.map((v) => {
        const activa = esta(ruta, v);
        const ficha = v.href === FICHA;
        return (
          <Link key={v.href} prefetch={false} href={`${v.href}${consulta(v.href)}`} aria-current={activa ? "page" : undefined} className={`inline-flex items-center gap-2 rounded-md border px-3 text-[13px] py-0.5 ${ficha ? "font-semibold" : "font-medium"} ${activa ? "border-cdmb-600 bg-cdmb-50 text-cdmb-800 ring-1 ring-cdmb-600" : ficha ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300" : "border-stone-300 bg-white text-stone-700 hover:border-cdmb-600 hover:bg-cdmb-50"}`}>
            <Emblema de={v.nombre} className="h-7 w-7" />
            {v.nombre}
          </Link>
        );
      })}
    </nav>
  );
}
