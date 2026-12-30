import type { Metadata } from "next";
import { MapaAmbiente, type CapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { cifra, DosColumnas, Entrada, Nota, PaginaAmbiente, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { areasPublicas, HECTAREAS } from "@/lib/ambiente-datos";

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
    </>
  );
};

export default function NaturalezaPage() {
  return <PaginaAmbiente modulo="naturaleza" titulo="Páramos y áreas protegidas" contenido={contenido} />;
}
