import type { Metadata } from "next";
import { MapaAmbiente, type CapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { DosColumnas, Entrada, Nota, PaginaAmbiente, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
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
    </>
  );
};

export default function AguaPage() {
  return <PaginaAmbiente modulo="agua" titulo="Ríos de la jurisdicción" contenido={contenido} />;
}
