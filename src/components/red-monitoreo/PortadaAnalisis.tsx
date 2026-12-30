import Link from "next/link";
import { Emblema } from "@/components/red-monitoreo/Emblema";
import { Icono } from "@/components/red-monitoreo/iconos";
import { DescripcionDe } from "@/components/red-monitoreo/Marco";
import { Cita } from "@/components/red-monitoreo/Destacado";
import type { Red } from "@/lib/red-monitoreo";

const FUENTES = [
  ["Estado de la red", "Estaciones de la CDMB"],
  ["Incendios y calidad del aire", "Incendios: NASA FIRMS"],
  ["El Niño y La Niña", "El Niño y La Niña: NOAA"],
  ["Marco normativo", "Resolución 2254 de 2017 e ICA7 del IDEAM"],
];

/**
 * Entrada del análisis: las dos formas de verlo y qué muestra la elegida. La inferencia usa la misma consulta que el análisis
 * estadístico, por eso son dos opciones de una sola pantalla. Cuánto hay cargado está en Procesamiento.
 */
export function PortadaAnalisis({ red, muestra, inferencia, estadistico, tecnica }: { red: Red; muestra: string; inferencia: boolean; estadistico: string; tecnica: string }) {
  const opciones = [
    { href: estadistico, activa: !inferencia, nombre: "Análisis estadístico", texto: "Las cifras y las gráficas" },
    { href: tecnica, activa: inferencia, nombre: "Inferencia técnica", texto: "Explicaciones posibles de las cifras" },
  ];
  const actual = inferencia ? "Inferencia técnica" : "Análisis estadístico";
  return (
    <section className="overflow-hidden rounded-xl border border-cdmb-200 bg-cdmb-100 print:hidden">
      <nav className="grid gap-2 bg-white p-2 sm:grid-cols-2" aria-label="Tipo de análisis">
        {opciones.map((o) => (
          <Link
            key={o.nombre}
            prefetch={false}
            href={o.href}
            aria-current={o.activa ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg border-2 px-3 py-1.5 transition-colors ${o.activa ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950" : "border-stone-200 bg-white text-stone-900 hover:border-cdmb-600 hover:bg-cdmb-50"}`}
          >
            <Emblema de={o.nombre} className="h-10 w-10" />
            <span className="min-w-0">
              <span className="block text-base font-semibold leading-tight">{o.nombre}</span>
              <span className={`block text-xs ${o.activa ? "text-cdmb-900" : "text-stone-600"}`}>{o.texto}</span>
            </span>
          </Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <h1 className="sr-only">Minería de datos: {actual.toLowerCase()}</h1>
        <div className="min-w-0 flex-1 basis-96"><Cita>{muestra}</Cita></div>
        <DescripcionDe seccion={actual} red={red} className="!bg-white" />
      </div>
      {inferencia && (
        <ul className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-cdmb-200 bg-cdmb-50 px-4 py-1.5 text-xs text-stone-700" aria-label="Fuentes y normas que se cruzan">
          <li className="font-semibold text-stone-900">Se cruzan</li>
          {FUENTES.map(([icono, nombre]) => (
            <li key={nombre} className="flex items-center gap-1.5">
              <Icono de={icono} className="h-3.5 w-3.5 text-cdmb-600" />
              {nombre}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
