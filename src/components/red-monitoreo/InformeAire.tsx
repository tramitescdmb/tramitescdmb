import { Wind } from "lucide-react";
import { TarjetaTablero } from "@/components/tablero";
import { cifra, lecturaContaminante, periodoEnFrase, porciento, representa, type Informe } from "@/lib/red-monitoreo-informe";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Lecturas } from "@/components/red-monitoreo/Destacado";
import { FICHAS_INFORMES } from "@/lib/red-monitoreo-fichas";
import { fechaTexto } from "@/lib/red-monitoreo-formato";

const COLUMNAS = ["Máxima", "Media", "Excedencias", "Representatividad"];

export function InformeAire({ informe }: { informe: Informe }) {
  const nombres = new Map(informe.estaciones.map((e) => [e.id, e.nombre]));
  return (
    <>
      <p className="text-sm text-stone-600">{FICHAS_INFORMES.aire}</p>
      <UnoALaVez rotulo="Contenido del informe del aire" resultados={informe.contaminantes.map((k) => ({ nombre: `${k.nombre}, ${k.tiempo}`, icono: k.codigo, contenido: (
        <TarjetaTablero icon={Wind} titulo={`${k.nombre}, ${k.tiempo}`} descripcion={`${k.tiempo === "24 horas" ? "Promedio de 24 horas" : `Máximo diario de ${k.tiempo}`} (µg/m³), ${periodoEnFrase(informe.periodo)}`} detalle={k.tiempo === "24 horas" ? undefined : "La media es la de los promedios diarios."}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-xs text-stone-500">
                <tr>
                  <th scope="col" className="py-2 pr-3 text-left font-medium">
                    Estación
                  </th>
                  {COLUMNAS.map((t) => (
                    <th key={t} scope="col" className="px-3 py-2 text-right font-medium">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {k.resumen.map((r) => (
                  <tr key={r.estacionId}>
                    <th scope="row" className="py-2 pr-3 text-left font-normal text-stone-800">
                      {nombres.get(r.estacionId)}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums" title={fechaTexto(r.maxima.fecha)}>
                      {cifra(r.maxima.valor)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{cifra(r.media)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.excedencias === 0 ? "0 %" : `${porciento(r.excedencias / r.dias)} (${r.excedencias} ${r.excedencias === 1 ? "día" : "días"})`}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${r.cumple ? "" : "font-semibold text-red-700"}`}>{representa(r.representatividad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Lecturas textos={lecturaContaminante(k, informe.tipo)} />
        </TarjetaTablero>
      ) }))} />
    </>
  );
}
