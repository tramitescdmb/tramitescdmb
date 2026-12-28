import Link from "next/link";
import { ArrowRight, CalendarRange, Database, FlaskConical, MapPin } from "lucide-react";
import { Icono } from "@/components/red-monitoreo/iconos";
import { DescripcionDe } from "@/components/red-monitoreo/Marco";
import { Cita } from "@/components/red-monitoreo/Destacado";
import type { Red } from "@/lib/red-monitoreo";
import type { totalesRed } from "@/lib/red-monitoreo-portada";

const FUENTES = [
  ["Estado de la red", "Estaciones de la CDMB"],
  ["Incendios y calidad del aire", "Incendios: NASA FIRMS"],
  ["El Niño y La Niña", "El Niño y La Niña: NOAA"],
  ["Marco normativo", "Resolución 2254 de 2017 e ICA7 del IDEAM"],
];

const cifra = (n: number) => n.toLocaleString("es-CO");

/**
 * Entrada del análisis: qué muestra, cuánto hay cargado, con qué se cruza y las dos formas de verlo. La inferencia usa
 * la misma consulta que el análisis estadístico, por eso son dos opciones de una sola pantalla.
 */
export function PortadaAnalisis({ red, muestra, totales, inferencia, estadistico, tecnica }: { red: Red; muestra: string; totales: Awaited<ReturnType<typeof totalesRed>>; inferencia: boolean; estadistico: string; tecnica: string }) {
  const cifras = totales && [
    { icono: Database, valor: cifra(totales.registros), rotulo: "registros diarios medidos" },
    { icono: MapPin, valor: cifra(totales.estaciones), rotulo: "estaciones y puntos" },
    { icono: CalendarRange, valor: cifra(totales.hasta - totales.desde + 1), rotulo: `años de series, desde ${totales.desde}` },
    { icono: FlaskConical, valor: cifra(totales.parametros), rotulo: "parámetros medidos" },
  ];
  const opciones = [
    { href: estadistico, activa: !inferencia, nombre: "Análisis estadístico", texto: "Cifras, gráficas y comparaciones" },
    { href: tecnica, activa: inferencia, nombre: "Inferencia técnica", texto: "Explicación probable de cada resultado" },
  ];
  return (
    <section className="overflow-hidden rounded-xl border border-cdmb-200 bg-cdmb-100 print:hidden">
      <div className="grid items-center gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:px-6">
        <div className="min-w-0 space-y-2">
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold text-stone-900">
            <Icono de="Minería de datos" className="h-7 w-7 text-cdmb-600" />
            Minería de datos
          </h1>
          <Cita>{muestra}</Cita>
        </div>
        {cifras && (
          <dl className="grid grid-cols-2 gap-2.5">
            {cifras.map((x, i) => (
              <div key={x.rotulo} className="rm-entra flex items-center gap-3 rounded-lg bg-white/70 px-3 py-2.5" style={{ animationDelay: `${i * 90}ms` }}>
                <span className="hidden h-10 w-10 flex-none items-center justify-center rounded-full bg-cdmb-100 text-cdmb-700 sm:flex">
                  <x.icono className="h-5 w-5" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-col-reverse">
                  <dt className="text-xs leading-tight text-stone-600">{x.rotulo}</dt>
                  <dd className="text-2xl font-semibold leading-tight tabular-nums text-stone-900">{x.valor}</dd>
                </div>
              </div>
            ))}
          </dl>
        )}
      </div>
      <DescripcionDe seccion="Minería de datos" red={red} className="mx-5 mb-4 !bg-white/70 lg:mx-6" />
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-cdmb-200 bg-cdmb-50 px-5 py-2.5 text-xs text-stone-700 lg:px-6" aria-label="Fuentes y normas que se cruzan">
        <li className="font-semibold text-stone-900">Se cruzan</li>
        {FUENTES.map(([icono, nombre]) => (
          <li key={nombre} className="flex items-center gap-1.5">
            <Icono de={icono} className="h-3.5 w-3.5 text-cdmb-600" />
            {nombre}
          </li>
        ))}
      </ul>
      <nav className="grid gap-2 bg-white p-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center" aria-label="Análisis">
        {opciones.map((o, i) => (
          <div key={o.nombre} className="contents">
            {i > 0 && <ArrowRight className="hidden h-5 w-5 text-stone-400 sm:block" aria-hidden />}
            <Link
              prefetch={false}
              href={o.href}
              aria-current={o.activa ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg border-2 px-4 py-3 transition-colors ${o.activa ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950" : "border-stone-200 bg-white text-stone-900 hover:border-cdmb-600 hover:bg-cdmb-50"}`}
            >
              <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-full ${o.activa ? "bg-white text-cdmb-700" : "bg-cdmb-50 text-cdmb-700"}`}>
                <Icono de={o.nombre} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold leading-tight">{o.nombre}</span>
                <span className={`block text-xs ${o.activa ? "text-cdmb-900" : "text-stone-600"}`}>{o.texto}</span>
              </span>
            </Link>
          </div>
        ))}
      </nav>
    </section>
  );
}
