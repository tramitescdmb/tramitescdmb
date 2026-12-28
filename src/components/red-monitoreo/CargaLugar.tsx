import { Factory } from "lucide-react";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { TarjetaTablero } from "@/components/tablero";
import { CABE, CargaAdmisible, PASA } from "@/components/red-monitoreo/CargaAdmisible";
import { FormulaCarga } from "@/components/red-monitoreo/FormulaCarga";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

const MAX = 12;

/** La carga de DBO5 de los puntos de un lugar: la fórmula con sus datos, lo que lleva y admite cada punto y qué quiere decir. */
export function CargaLugar({ lugar, puntos, frases, interno, conMunicipio, conLectura = false, foco }: { lugar: string; puntos: PuntoPanorama[]; frases: string[]; interno: boolean; conMunicipio: boolean; /** En Panorama la interpretación ya va bajo el mapa. */ conLectura?: boolean; /** El punto tocado en el mapa: la fórmula va con sus datos. */ foco?: string }) {
  const conCarga = puntos.flatMap((p) => (p.carga ? [{ ...p.carga, codigo: p.codigo, municipio: p.municipio }] : []));
  if (!conCarga.length)
    return (
      <TarjetaTablero icon={Factory} titulo={`Carga contaminante de ${lugar}`}>
        <Interpretacion frases={frases} className="rounded-md" />
      </TarjetaTablero>
    );
  const evaluados = conCarga.flatMap((c) => (c.admite === null ? [] : [{ ...c, carga: c.kg, admite: c.admite, exceso: c.kg - c.admite }])).sort((a, b) => b.exceso - a.exceso);
  const mostrados = evaluados.slice(0, MAX);
  // El de mayor exceso y, si no hay objetivo con el que comparar, el de mayor carga.
  const ejemplo = conCarga.find((c) => c.codigo === foco) ?? evaluados[0] ?? conCarga.reduce((a, b) => (b.kg > a.kg ? b : a));
  return (
    <TarjetaTablero icon={Factory} titulo={`Carga contaminante de ${lugar}: cuánta lleva y cuánta admite cada punto`} descripcion="DBO5, última muestra con caudal de cada punto" className="print:break-inside-auto!">
      <Presentacion
        item={{
          algoritmo: "Carga: caudal × concentración × 0,0864 (Decreto 1553 de 2024)",
          mide: "Kilogramos de DBO5 que pasan por el punto en un día. La carga que admite usa la misma fórmula con el objetivo de calidad del tramo.",
          objetivo: "Señalar en qué puntos sobra carga contaminante y cuántos kilogramos por día habría que reducir.",
        }}
      />
      {conLectura && <Interpretacion frases={frases} className="mt-4 rounded-md" />}
      {mostrados.length > 0 && (
        <>
          <div className="mt-4"><CargaAdmisible puntos={mostrados} detalle={(codigo) => { const c = mostrados.find((x) => x.codigo === codigo)!; return conMunicipio && c.municipio ? `${c.corriente}, ${c.municipio}` : c.corriente; }} /></div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
            {[[PASA, "Lleva más de lo que admite"], [CABE, "Lleva menos de lo que admite"]].map(([color, texto]) => (
              <li key={texto} className="flex items-center gap-1.5"><span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: color }} aria-hidden />{texto}</li>
            ))}
            <li className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 flex-none bg-stone-900 [print-color-adjust:exact]" aria-hidden />Carga que admite</li>
          </ul>
          <p className="mt-2 text-xs text-stone-600">{mostrados[0].exceso > 0 ? "De mayor a menor exceso" : "De menor a mayor margen"}{evaluados.length > MAX ? `: ${MAX} de ${evaluados.length} puntos con objetivo de calidad` : ""}. Los excesos no se suman, porque la carga de arriba pasa también por los puntos de abajo.</p>
        </>
      )}
      <div className="mt-5"><FormulaCarga punto={ejemplo} interno={interno} /></div>
    </TarjetaTablero>
  );
}
