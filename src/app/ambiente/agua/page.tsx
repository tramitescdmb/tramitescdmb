import type { Metadata } from "next";
import { MapaAmbiente, type CapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { DosColumnas, Entrada, Nota, PaginaAmbiente, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { municipiosConRios } from "@/lib/ambiente";
import { riosPublicos } from "@/lib/ambiente-datos";
import { lista } from "@/lib/red-monitoreo-formato";

export const metadata: Metadata = { title: "Agua" };
const CAPAS: CapaAmbiente[] = ["rios"];

const contenido = () => {
  const rios = riosPublicos();
  return (
    <>
      <Entrada>Los {rios.length} ríos con mayor recorrido en los 13 municipios de la CDMB. Toque un río en el mapa para ver su nombre.</Entrada>
      <DosColumnas mapa={<MapaAmbiente rotulo="Mapa de ríos" capas={CAPAS} />}>
        <Tarjeta className="relative lg:max-h-[33rem] lg:overflow-y-auto">
          <ul className="divide-y divide-stone-100" tabIndex={0} aria-label="Ríos y municipios">
            {rios.map((r) => (
              <li key={r.nombre} className="py-2.5 first:pt-0 last:pb-0">
                <h2 className="font-semibold text-stone-900">{r.nombre}</h2>
                <p className="text-sm text-stone-600">{lista(r.municipios)}</p>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Nota>Debajo de cada río están los municipios que recorre o bordea. Fuente: cartografía del IDEAM, el Instituto de Hidrología, Meteorología y Estudios Ambientales.</Nota>
      </DosColumnas>
      <h2 className="mt-8 text-2xl font-bold text-cdmb-900">¿Qué ríos pasan por su municipio?</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {municipiosConRios(rios).map((m) => (
          <li key={m.municipio}>
            <Tarjeta className="h-full">
              <h3 className="flex items-baseline justify-between gap-3 font-semibold text-stone-900">
                {m.municipio}
                <span className="text-sm font-normal text-stone-500">{m.rios.length === 1 ? "1 río" : `${m.rios.length} ríos`}</span>
              </h3>
              <p className="mt-1 text-sm text-stone-600">{lista(m.rios)}</p>
            </Tarjeta>
          </li>
        ))}
      </ul>
    </>
  );
};

export default function AguaPage() {
  return <PaginaAmbiente modulo="agua" titulo="Ríos de la jurisdicción" contenido={contenido} />;
}
