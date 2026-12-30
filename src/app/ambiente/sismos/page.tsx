import type { Metadata } from "next";
import { MapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { cifra, DosColumnas, Entrada, Nota, PaginaAmbiente, SinDatos, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { KM_SISMOS } from "@/lib/ambiente";
import { resumenSismos } from "@/lib/ambiente-datos";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { fechaHora } from "@/lib/red-monitoreo-sismos";

export const metadata: Metadata = { title: "Sismos" };

const contenido = async () => {
  const datos = await resumenSismos();
  if (!datos?.sismos.length) return <SinDatos />;
  const puntos = datos.sismos.map((s) => ({
    lat: s.lat,
    lon: s.lon,
    titulo: `Magnitud ${cifra(s.magnitud, 1)}`,
    color: "#d9534a",
    radio: Math.max(5, (s.magnitud - 2) * 4),
    lineas: [s.lugar, fechaHora(s.fecha), `Profundidad: ${cifra(s.profundidad)} km`, "Fuente: USGS"],
  }));
  return (
    <>
      <Entrada>Los {datos.sismos.length} sismos más recientes a menos de {KM_SISMOS} km de Bucaramanga, hasta el {fechaTexto(datos.hasta)}. En el mapa, un círculo más grande es un sismo de mayor magnitud.</Entrada>
      <DosColumnas mapa={<MapaAmbiente rotulo="Mapa de sismos recientes" puntos={puntos} encuadre="puntos" />}>
        <Tarjeta className="relative lg:max-h-[30rem] lg:overflow-y-auto">
          <ul className="divide-y divide-stone-100" tabIndex={0} aria-label="Sismos recientes">
            {datos.sismos.map((s) => (
              <li key={`${s.fecha}${s.lat}`} className="flex items-center gap-4 py-2.5 first:pt-0 last:pb-0">
                <span className="w-11 flex-none text-2xl font-semibold tabular-nums text-cdmb-900">
                  <span className="sr-only">Magnitud </span>
                  {cifra(s.magnitud, 1)}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-stone-900">{s.lugar}</span>
                  <span className="block text-sm text-stone-500">{fechaHora(s.fecha)}</span>
                  <span className="block text-sm text-stone-500">Profundidad: {cifra(s.profundidad)} km</span>
                </span>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Nota>El número grande es la magnitud: mide la energía que liberó el sismo. La profundidad es la distancia desde la superficie hasta donde empezó.</Nota>
        <Nota>Horas de Colombia. Fuente: catálogo del USGS, el Servicio Geológico de los Estados Unidos. Su catálogo no incluye todos los sismos pequeños.</Nota>
      </DosColumnas>
    </>
  );
};

export default function SismosPage() {
  return <PaginaAmbiente modulo="sismos" titulo="Sismos recientes" contenido={contenido} />;
}
