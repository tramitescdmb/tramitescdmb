import { interpretarCarga } from "@/lib/red-monitoreo-interpretacion";
import type { Partes } from "@/lib/red-monitoreo-partes";
import { Calculator, ChevronDown, Factory } from "lucide-react";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { TarjetaTablero } from "@/components/tablero";
import { CargaAdmisible, LeyendaBarras, TOPE } from "@/components/red-monitoreo/CargaAdmisible";
import { FormulaCarga } from "@/components/red-monitoreo/FormulaCarga";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

const MAX = 8;

/** La carga de DBO5 de los puntos de un lugar, en dos tarjetas: la comparación de cada punto con su carga máxima, y el cálculo de uno. */
export function CargaLugar({ lugar, puntos, lectura, interno, conMunicipio, foco, parte }: { lugar: string; puntos: PuntoPanorama[]; lectura: Partes | null; interno: boolean; conMunicipio: boolean; /** El punto tocado en el mapa: la fórmula va con sus datos. */ foco?: string; /** Cuál de las dos tarjetas. */ parte: "comparacion" | "calculo" }) {
  const conCarga = puntos.flatMap((p) => (p.carga ? [{ ...p.carga, codigo: p.codigo, municipio: p.municipio }] : []));
  if (!conCarga.length)
    return (
      <TarjetaTablero icon={Factory} titulo={`${parte === "calculo" ? "Cálculo de la carga de DBO5" : "Carga de materia orgánica (DBO5)"} de ${lugar}`}>
        <Interpretacion lectura={lectura} className="rounded-md" />
      </TarjetaTablero>
    );
  const evaluados = conCarga.flatMap((c) => (c.admite === null ? [] : [{ ...c, carga: c.kg, admite: c.admite, exceso: c.kg - c.admite }])).sort((a, b) => b.exceso - a.exceso);
  const elegido = conCarga.find((c) => c.codigo === foco);
  // Sin punto elegido, el de mayor exceso y, si no hay objetivo con el que comparar, el de mayor carga.
  const ejemplo = elegido ?? evaluados[0] ?? conCarga.reduce((a, b) => (b.kg > a.kg ? b : a));
  const porQue = elegido ? "Punto elegido en el mapa" : evaluados.length ? (evaluados[0].exceso > 0 ? `El punto de ${lugar} con mayor exceso` : `El punto de ${lugar} con menor margen`) : `El punto de ${lugar} con mayor carga`;
  const detalle = (codigo: string) => { const c = evaluados.find((x) => x.codigo === codigo)!; return conMunicipio && c.municipio ? `${c.corriente}, ${c.municipio}` : c.corriente; };
  const resto = evaluados.slice(MAX);
  const pasan = evaluados.filter((c) => c.exceso > 0).length;
  const sinComparar = conCarga.length - evaluados.length;
  const calculo = (
    <TarjetaTablero key="calculo" icon={Calculator} titulo={`Cálculo de la carga de DBO5 en ${ejemplo.codigo}, ${ejemplo.corriente}`} descripcion={`${porQue}. Muestra del ${fechaTexto(ejemplo.fecha)}`} className="print:break-inside-auto!">
      <FormulaCarga punto={ejemplo} interno={interno} />
      <Interpretacion sobre={ejemplo.codigo} lectura={interpretarCarga(ejemplo)} className="mt-4 rounded-md" />
      {!elegido && <p className="mt-3 text-xs text-stone-600 print:hidden">Toque otro punto en el mapa para ver su cálculo.</p>}
    </TarjetaTablero>
  );
  const comparacion = (
    <TarjetaTablero key="comparacion" icon={Factory} titulo={`Carga de materia orgánica (DBO5) en ${lugar}: carga medida y carga máxima de cada punto`} descripcion={evaluados.length ? `DBO5, última muestra con caudal. ${pasan} de ${evaluados.length} ${evaluados.length === 1 ? "punto supera" : "puntos superan"} su carga máxima` : "DBO5, última muestra con caudal de cada punto"} className="print:break-inside-auto!">
      <Presentacion
        item={{
          algoritmo: "Comparación de la carga medida con la carga máxima según el objetivo de calidad",
          mide: "Kilogramos por día de DBO5 en cada punto, frente a los que podría transportar la corriente, con el mismo caudal, sin incumplir su objetivo de calidad.",
          objetivo: "Identificar los puntos con exceso de carga y cuantificarlo en kilogramos por día.",
        }}
      />
      <Interpretacion lectura={lectura} className="mt-4 rounded-md" />
      {evaluados.length > 0 ? (
        <>
          <div className="mb-2 mt-4 border-t border-stone-200 pt-3"><LeyendaBarras /></div>
          <CargaAdmisible puntos={evaluados.slice(0, MAX)} detalle={detalle} foco={elegido?.codigo} />
          {resto.length > 0 && (
            <details open={resto.some((c) => c.codigo === elegido?.codigo)} className="group mt-1 print:hidden">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-2 text-xs font-semibold text-cdmb-700 hover:underline [&::-webkit-details-marker]:hidden">
                {resto.length === 1 ? "Ver el punto restante" : `Ver los otros ${resto.length} puntos`}
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <CargaAdmisible puntos={resto} detalle={detalle} foco={elegido?.codigo} />
            </details>
          )}
          {resto.length > 0 && <div className="mt-1 hidden print:block"><CargaAdmisible puntos={resto} detalle={detalle} /></div>}
          <p className="mt-2 text-xs leading-relaxed text-stone-600">
            {evaluados[0].exceso > 0 ? "De mayor a menor exceso. " : "De menor a mayor margen. "}
            {sinComparar > 0 && `No ${sinComparar === 1 ? "aparece 1 punto que tiene" : `aparecen ${sinComparar} puntos que tienen`} carga pero no un objetivo de calidad para comparar${elegido && elegido.admite === null ? `${sinComparar === 1 ? ":" : ", entre ellos"} ${elegido.codigo}` : ""}. `}
            {evaluados.some((c) => c.kg > (c.admite * TOPE) / 100) && `La barra tiene un máximo de ${TOPE} %. `}
            Los excesos no se suman, porque la carga medida en un punto incluye la de los puntos ubicados aguas arriba.
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-stone-700">Los actos administrativos de la CDMB registrados en el SIC no fijan un objetivo de calidad de DBO5 para los puntos de {lugar}. Por esta razón, no se calcula una carga máxima.</p>
      )}
    </TarjetaTablero>
  );
  return parte === "calculo" ? calculo : comparacion;
}
