import type { ReactNode } from "react";
import { DESCRIPCION_PASO } from "@/lib/red-monitoreo-secciones";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";

/** 0 es el resumen para decidir. */
export type Paso = 0 | 1 | 2 | 3 | 4 | 5;
const ORDEN: Paso[] = [0, 1, 5, 2, 3, 4];
const PASOS: Record<Paso, { nombre: string; icono: string }> = {
  0: { nombre: "Resumen para decidir", icono: "Interpretación" },
  1: { nombre: "Exceso de carga", icono: "Carga contaminante" },
  5: { nombre: "Cálculo en un punto", icono: "Fórmula" },
  2: { nombre: "Tramo donde aumenta", icono: "De aguas arriba a aguas abajo" },
  3: { nombre: "Trámites cercanos", icono: "Ubicación" },
  4: { nombre: "Escenario de reducción", icono: "red-simulador" },
};

/** Los análisis de la carga contaminante, uno a la vez. Los que no aplican llegan nulos y no salen en la lista. */
export function PasosCarga({ paso, alCambiar, contenidos }: { paso: Paso; alCambiar: (p: Paso) => void; contenidos: Record<Paso, ReactNode | null> }) {
  const pasos = ORDEN.filter((p) => contenidos[p] !== null);
  return (
    <div id="pasos" className="scroll-mt-4">
      <UnoALaVez
        soloElegido
        rotulo="Análisis de la carga"
        mando={{ elegido: PASOS[paso].nombre, alElegir: (nombre) => alCambiar(pasos.find((p) => PASOS[p].nombre === nombre) ?? 1) }}
        resultados={pasos.map((p) => ({
          ...PASOS[p],
          contenido: (
            <div className="space-y-5">
              {p > 0 && <p className="rounded-md bg-cdmb-50 px-4 py-3 text-sm leading-relaxed text-stone-800 [print-color-adjust:exact]">{DESCRIPCION_PASO[p as Exclude<Paso, 0>]}</p>}
              {contenidos[p]}
            </div>
          ),
        }))}
      />
    </div>
  );
}
