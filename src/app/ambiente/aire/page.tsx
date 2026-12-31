import type { Metadata } from "next";
import { Columnas } from "@/components/ambiente/Graficas";
import { MapaAmbiente } from "@/components/ambiente/MapaAmbiente";
import { cifra, DosColumnas, Entrada, Nota, PaginaAmbiente, SinDatos, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { resumenAire } from "@/lib/ambiente-datos";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { mesCorto, nombreMes } from "@/lib/red-monitoreo-satelite-calculos";

export const metadata: Metadata = { title: "Aire" };

const contenido = async () => {
  const aire = await resumenAire();
  if (!aire) return <SinDatos />;
  const mes = nombreMes(aire.mes);
  const fechas = [...new Set(aire.estaciones.flatMap((e) => (e.ica ? [e.ica.fecha] : [])))];
  const puntos = aire.estaciones.map((e) => ({
    lat: e.lat,
    lon: e.lon,
    titulo: e.nombre,
    color: e.ica?.fondo ?? "#d6d3d1",
    lineas: [
      e.ica ? `Calidad del aire: ${e.ica.categoria} (${e.ica.valor}), ${fechaTexto(e.ica.fecha)}` : "Datos en revisión",
      ...e.promedios.flatMap((p) => (p.valor === null ? [] : [`${p.nombre}, promedio de ${mes}: ${cifra(p.valor, 1)} µg/m³`])),
      "Fuente: CDMB",
    ],
  }));
  return (
    <>
      <Entrada>Lo que midieron las estaciones de la CDMB en {mes}, el último mes con datos completos.</Entrada>
      <DosColumnas mapa={<MapaAmbiente rotulo="Mapa de estaciones de calidad del aire" puntos={puntos} encuadre="puntos" />}>
        <ul className="space-y-3">
          {aire.estaciones.map((e) => (
            <li key={e.nombre}>
              <Tarjeta>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-stone-900">{e.nombre}</h2>
                    {e.municipio && e.municipio !== e.nombre && <p className="text-sm text-stone-500">{e.municipio}</p>}
                  </div>
                  {e.ica && (
                    <span className="rounded-md px-3 py-1.5 text-center text-sm font-semibold" style={{ background: e.ica.fondo, color: e.ica.texto }}>
                      {e.ica.categoria}
                    </span>
                  )}
                </div>
                {e.enRevision ? (
                  <p className="mt-2 text-sm text-stone-600">Datos de {mes} en revisión.</p>
                ) : (
                  <dl className="mt-3 grid grid-cols-3 gap-2">
                    {e.promedios.map((p) => (
                      <div key={p.nombre}>
                        <dt className="text-xs text-stone-500">{p.nombre}</dt>
                        <dd className="text-lg font-semibold tabular-nums text-stone-900">{p.valor === null ? <span className="text-sm font-normal text-stone-500">Sin dato</span> : cifra(p.valor, 1)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {e.dias.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs text-stone-500">Días de {mes} según la calidad del aire</p>
                    <div className="mt-1 flex h-3 overflow-hidden rounded-sm" aria-hidden>
                      {e.dias.map((d) => (
                        <span key={d.categoria} style={{ flexGrow: d.dias, background: d.fondo }} />
                      ))}
                    </div>
                    <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-700">
                      {e.dias.map((d) => (
                        <li key={d.categoria} className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.fondo }} aria-hidden />
                          {d.categoria}: {d.dias}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Tarjeta>
            </li>
          ))}
        </ul>
        <Nota>Las cifras son el promedio del mes en µg/m³: microgramos por metro cúbico de aire.</Nota>
        <Nota>
          El color es el índice de calidad del aire del último día medido del mes{fechas.length === 1 && `, el ${fechaTexto(fechas[0]!)}`}. Se calcula con PM2.5, PM10 y ozono, y se toma el más alto. No describe el aire de hoy.
        </Nota>
        <Nota>Fuente: estaciones de calidad del aire de la CDMB.</Nota>
      </DosColumnas>
      {aire.estaciones.some((e) => e.historia) && (
        <>
          <h2 className="mt-8 text-2xl font-bold text-cdmb-900">Los últimos 12 meses</h2>
          <p className="mt-1 text-sm text-stone-600">Promedio de cada mes en µg/m³. Un mes sin barra no tiene datos suficientes o está en revisión.</p>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            {aire.estaciones.map(
              (e) =>
                e.historia && (
                  <Tarjeta key={e.nombre}>
                    <h3 className="mb-2 font-semibold text-stone-900">
                      {e.nombre} <span className="font-normal text-stone-500">· {e.historia.nombre}</span>
                    </h3>
                    <Columnas rotulos={aire.meses.map(mesCorto)} series={[{ nombre: e.historia.nombre, color: "#4f9e8f", valores: e.historia.valores }]} />
                  </Tarjeta>
                ),
            )}
          </div>
        </>
      )}
    </>
  );
};

export default function AirePage() {
  return <PaginaAmbiente modulo="aire" titulo="Calidad del aire" contenido={contenido} />;
}
