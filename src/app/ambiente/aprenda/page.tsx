import type { Metadata } from "next";
import { Entrada, PaginaAmbiente, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { rutaFoto } from "@/lib/ambiente";
import { CATEGORIAS_ICA } from "@/lib/red-monitoreo";

export const metadata: Metadata = { title: "Aprenda" };

const TEMAS = [
  {
    modulo: "aire",
    titulo: "El aire",
    puntos: [
      ["PM2.5", "Partículas tan pequeñas que pueden llegar hasta lo profundo de los pulmones. Miden menos de 2,5 milésimas de milímetro."],
      ["PM10", "Partículas de menos de 10 milésimas de milímetro, como el polvo fino. Pueden irritar la nariz y la garganta."],
      ["Ozono", "Un gas que se forma cerca del suelo cuando el sol actúa sobre otros gases del aire."],
      ["Cómo se mide", "Las estaciones toman aire durante todo el día y calculan un promedio. Un mes se publica cuando tiene datos de tres de cada cuatro días o más."],
    ],
  },
  {
    modulo: "clima",
    titulo: "La lluvia",
    puntos: [
      ["Milímetro de lluvia", "Un litro de agua sobre cada metro cuadrado de terreno."],
      ["Lo normal", "El promedio de lluvia de un mes durante 30 años, de 1991 a 2020. Sirve para saber si un mes fue seco o lluvioso."],
      ["Cómo se mide", "Un satélite estima la lluvia de toda la región y el resultado se ajusta con los promedios de las estaciones del IDEAM."],
    ],
  },
  {
    modulo: "sismos",
    titulo: "Los sismos",
    puntos: [
      ["Magnitud", "La energía que libera el sismo. Cada punto más equivale a unas 32 veces más energía."],
      ["Profundidad", "La distancia desde la superficie hasta donde empieza el sismo. Con la misma magnitud, uno profundo suele sentirse con menos fuerza."],
      ["Epicentro", "El lugar de la superficie que queda justo encima de donde empezó el sismo."],
      ["Cómo se ubica", "Varias estaciones registran las ondas del sismo y con la hora de llegada a cada una se calcula dónde empezó."],
    ],
  },
  {
    modulo: "naturaleza",
    titulo: "El territorio",
    puntos: [
      ["Páramo", "Ecosistema de alta montaña que guarda y regula el agua. El frailejón es una de sus plantas propias."],
      ["Área protegida", "Lugar con límites y reglas de uso definidos para conservar su naturaleza."],
      ["Jurisdicción", "Los 13 municipios donde la CDMB es la autoridad ambiental."],
    ],
  },
] as const;

const contenido = () => (
  <>
    <Entrada>Qué significan las palabras, las cifras y los colores de este sitio.</Entrada>
    <Tarjeta className="mt-6 sm:p-6">
      <h2 className="text-xl font-bold text-cdmb-900">Los colores del aire</h2>
      <p className="mt-1 text-stone-600">El índice de calidad del aire va de 0 a 500. Mientras más alto, mayor es el riesgo para la salud.</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIAS_ICA.map((c) => (
          <li key={c.nombre} className="flex items-center gap-3">
            <span className="flex h-11 w-24 flex-none items-center justify-center rounded-md text-sm font-semibold" style={{ background: c.fondo, color: c.texto }}>
              {c.rango}
            </span>
            <span className="text-stone-800">{c.nombre}</span>
          </li>
        ))}
      </ul>
    </Tarjeta>
    <div className="mt-5 grid gap-5 md:grid-cols-2">
      {TEMAS.map((t) => (
        <section key={t.modulo} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={rutaFoto(t.modulo)} alt="" className="block aspect-[16/9] w-full object-cover" />
          <div className="p-5">
            <h2 className="text-xl font-bold text-cdmb-900">{t.titulo}</h2>
            <dl className="mt-2 space-y-3">
              {t.puntos.map(([nombre, texto]) => (
                <div key={nombre}>
                  <dt className="font-semibold text-stone-900">{nombre}</dt>
                  <dd className="text-stone-600">{texto}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ))}
    </div>
  </>
);

export default function AprendaPage() {
  return <PaginaAmbiente modulo="aprenda" titulo="Aprenda a leer los datos" contenido={contenido} />;
}
