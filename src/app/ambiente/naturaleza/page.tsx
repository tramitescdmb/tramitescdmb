import type { Metadata } from "next";
import { MapaAmbiente, type CapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { cifra, DosColumnas, Entrada, Nota, PaginaAmbiente, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { Barras } from "@/components/ambiente/Graficas";
import { FOTOS_FAUNA } from "@/lib/ambiente";
import { areasPublicas, HECTAREAS, NATURALEZA_MUNICIPIOS } from "@/lib/ambiente-datos";

export const metadata: Metadata = { title: "Naturaleza" };
const CAPAS: CapaAmbiente[] = ["areas", "paramos"];

const contenido = () => {
  const areas = areasPublicas();
  return (
    <>
      <Entrada>{cifra(HECTAREAS.total)} hectáreas de los 13 municipios son páramo o área protegida. Toque un área en el mapa para ver su nombre.</Entrada>
      <DosColumnas mapa={<MapaAmbiente rotulo="Mapa de páramos y áreas protegidas" capas={CAPAS} />}>
        <div className="grid grid-cols-2 gap-3">
          {[
            { nombre: "Páramos", valor: HECTAREAS.paramo, color: "#5e35b1" },
            { nombre: "Áreas protegidas", valor: HECTAREAS.protegida, color: "#3f8f3a" },
          ].map((x) => (
            <Tarjeta key={x.nombre}>
              <p className="flex items-center gap-2 text-sm text-stone-600">
                <span className="h-3.5 w-3.5 flex-none rounded-sm" style={{ background: x.color }} aria-hidden />
                {x.nombre}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{cifra(x.valor)}</p>
              <p className="text-sm text-stone-500">hectáreas</p>
            </Tarjeta>
          ))}
        </div>
        <Tarjeta className="mt-3">
          <h2 className="font-semibold text-cdmb-900">Áreas protegidas que administra la CDMB</h2>
          <ul className="mt-2 divide-y divide-stone-100">
            {areas.map((a) => (
              <li key={a.nombre} className="py-2 last:pb-0">
                <span className="block font-medium text-stone-900">{a.nombre}</span>
                <span className="block text-sm text-stone-500">{a.categoria}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Nota>Una parte de los páramos también es área protegida; en el total se cuenta una sola vez.</Nota>
        <Nota>Fuentes: páramos delimitados por el Ministerio de Ambiente y Registro Único Nacional de Áreas Protegidas (RUNAP).</Nota>
      </DosColumnas>
      <Tarjeta className="mt-6 sm:p-6">
        <h2 className="text-xl font-bold text-cdmb-900">Páramo y área protegida en cada municipio</h2>
        <p className="mt-1 text-sm text-stone-600">Hectáreas que son páramo, área protegida o las dos cosas.</p>
        <div className="mt-4 gap-x-10 sm:columns-2 [&_li]:break-inside-avoid">
          <Barras
            color="#3f8f3a"
            unidad="ha"
            filas={NATURALEZA_MUNICIPIOS.map((m) => ({ nombre: m.municipio, valor: m.total, detalle: `${cifra(m.parte * 100)} % del municipio. Páramo: ${cifra(m.paramo)} ha. Área protegida: ${cifra(m.protegida)} ha.` }))}
          />
        </div>
      </Tarjeta>
      <h2 className="mt-8 text-2xl font-bold text-cdmb-900">Fauna silvestre</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-3">
        {FOTOS_FAUNA.map((f) => (
          <li key={f.archivo}>
            <figure className="overflow-hidden rounded-xl border border-stone-200 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/ambiente/fotos/${f.archivo}.jpg`} alt="" loading="lazy" className="block aspect-[4/3] w-full object-cover" />
              <figcaption className="p-3 text-sm text-stone-700">{f.titulo}. Foto: CDMB.</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </>
  );
};

export default function NaturalezaPage() {
  return <PaginaAmbiente modulo="naturaleza" titulo="Páramos y áreas protegidas" contenido={contenido} />;
}
