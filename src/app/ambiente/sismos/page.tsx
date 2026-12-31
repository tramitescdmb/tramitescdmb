import type { Metadata } from "next";
import { Barras } from "@/components/ambiente/Graficas";
import { MapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { cifra, DosColumnas, Entrada, Nota, PaginaAmbiente, SinDatos, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { resumenSismos } from "@/lib/ambiente-datos";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { fechaHora } from "@/lib/red-monitoreo-sismos";

export const metadata: Metadata = { title: "Sismos" };

const contenido = async () => {
  const datos = await resumenSismos();
  if (!datos) return <SinDatos />;
  const puntos = datos.sismos.map((s) => ({
    lat: s.lat,
    lon: s.lon,
    titulo: `Magnitud ${cifra(s.magnitud, 1)}`,
    color: "#d9534a",
    radio: Math.max(5, (s.magnitud - 2) * 4),
    lineas: [s.municipio, fechaHora(s.fecha), `Profundidad: ${cifra(s.profundidad)} km`, "Fuente: USGS"],
  }));
  const mayor = datos.sismos.reduce((m, s) => Math.max(m, s.magnitud), 0);
  return (
    <>
      <Entrada>
        Sismos de magnitud 3,5 o más con epicentro en los 13 municipios, según el catálogo del USGS, desde el {fechaTexto(datos.desde)} hasta el {fechaTexto(datos.hasta)}. Los de menor magnitud no aparecen aquí. En el mapa, un círculo más grande es un sismo de mayor magnitud.
      </Entrada>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md">
        {[
          { nombre: "Sismos de magnitud 3,5 o más", valor: cifra(datos.sismos.length) },
          { nombre: "Mayor magnitud", valor: datos.sismos.length ? cifra(mayor, 1) : "Ninguno" },
        ].map((x) => (
          <Tarjeta key={x.nombre}>
            <p className="text-sm text-stone-600">{x.nombre}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-cdmb-900">{x.valor}</p>
          </Tarjeta>
        ))}
      </div>
      <DosColumnas mapa={<MapaAmbiente rotulo="Mapa de sismos en la jurisdicción" puntos={puntos} />}>
        <Tarjeta className="relative lg:max-h-[30rem] lg:overflow-y-auto">
          <ul className="divide-y divide-stone-100" tabIndex={0} aria-label="Sismos en la jurisdicción">
            {datos.sismos.map((s) => (
              <li key={`${s.fecha}${s.lat}`} className="flex items-center gap-4 py-2.5 first:pt-0 last:pb-0">
                <span className="w-11 flex-none text-2xl font-semibold tabular-nums text-cdmb-900">
                  <span className="sr-only">Magnitud </span>
                  {cifra(s.magnitud, 1)}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-stone-900">{s.municipio}</span>
                  <span className="block text-sm text-stone-500">{fechaHora(s.fecha)}</span>
                  <span className="block text-sm text-stone-500">Profundidad: {cifra(s.profundidad)} km</span>
                </span>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Nota>El número grande es la magnitud: mide la energía que liberó el sismo. La profundidad es la distancia desde la superficie hasta donde empezó.</Nota>
        <Nota>Horas de Colombia. Fuente: catálogo del USGS, el Servicio Geológico de los Estados Unidos. El epicentro puede tener un margen de varios kilómetros.</Nota>
      </DosColumnas>
      {datos.municipios.length > 0 && (
        <Tarjeta className="mt-6 sm:p-6">
          <h2 className="text-xl font-bold text-cdmb-900">Dónde han sido los epicentros</h2>
          <div className="mt-4 gap-x-10 sm:columns-2 [&_li]:break-inside-avoid">
            <Barras color="#d9534a" filas={datos.municipios.map((m) => ({ nombre: m.municipio, valor: m.sismos }))} />
          </div>
        </Tarjeta>
      )}
    </>
  );
};

export default function SismosPage() {
  return <PaginaAmbiente modulo="sismos" titulo="Sismos en la jurisdicción" contenido={contenido} />;
}
