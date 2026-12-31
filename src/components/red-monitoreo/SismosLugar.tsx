import Link from "next/link";
import { AudioWaveform } from "lucide-react";
import { TarjetaTablero } from "@/components/tablero";
import { NivelSismo } from "@/components/red-monitoreo/TablaSismos";
import { fechaHora, nivelDe } from "@/lib/red-monitoreo-sismos";
import type { SismosLugar as Datos } from "@/lib/red-monitoreo-sismos-panel";

const EN_LISTA = 10;

/** Los sismos más recientes de la jurisdicción o del municipio, para la ficha ambiental. */
export function SismosLugar({ datos, lugar, municipio }: { datos: Datos; lugar: string; municipio: string | null }) {
  const lista = datos.sismos.slice(0, EN_LISTA);
  const enlace = new URLSearchParams({ ...(datos.cuando && { desde: datos.rango.desde, hasta: datos.rango.hasta }), ...(municipio && datos.conEstacion && { municipio }) });
  return (
    <TarjetaTablero icon={AudioWaveform} titulo={datos.conEstacion ? `Sismos registrados en ${lugar}` : `Sismos con epicentro en ${lugar}`} descripcion={datos.cuando ? `${datos.cuando}. Fuente: USGS${datos.conEstacion ? " y registros de las estaciones de la jurisdicción" : ""}.` : undefined}>
      {!datos.conEstacion && <p className="mb-2 text-sm text-stone-700">El municipio no tiene estación sísmica; por esta razón, no se dispone de medición del movimiento del suelo.</p>}
      {lista.length ? (
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
            <tr>{["Fecha y hora", "Magnitud", "Lugar", "Epicentro", ...(datos.conEstacion ? ["Movimiento máximo"] : [])].map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {lista.map((s) => (
              <tr key={s.id}>
                <th scope="row" className="px-3 py-1.5 text-left font-medium text-stone-900">{fechaHora(s.fecha)}</th>
                <td className="px-3 py-1.5 tabular-nums">{s.magnitud.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                <td className="px-3 py-1.5">{s.donde}</td>
                <td className="px-3 py-1.5">{s.epicentro ? `En ${s.epicentro}` : "Fuera de la jurisdicción"}</td>
                {datos.conEstacion && <td className="px-3 py-1.5">{s.maxima ? <><NivelSismo nivel={nivelDe(s.maxima.pga)} /> <span className="text-xs text-stone-600">{s.maxima.donde.nombre}</span></> : <span className="text-xs text-stone-600">Sin registro en dos estaciones</span>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-stone-600">{datos.cuando ? "Sin sismos en el periodo elegido." : "Los registros de sismos empiezan en 2024."}</p>
      )}
      <p className="mt-3 text-xs print:hidden">
        {datos.sismos.length > EN_LISTA && <span className="text-stone-600">Los {EN_LISTA} más recientes de {datos.sismos.length}. </span>}
        <Link prefetch={false} href={`/red-monitoreo/sismos${enlace.size ? `?${enlace}` : ""}`} className="font-medium text-cdmb-700 hover:underline">Ver el mapa y la lista completa en Sismos</Link>
      </p>
    </TarjetaTablero>
  );
}
