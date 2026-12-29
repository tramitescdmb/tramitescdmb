import { useState, type ReactNode } from "react";
import { DESCRIPCION_PASO } from "@/lib/red-monitoreo-secciones";
import { UnoALaVez, type Resultado } from "@/components/red-monitoreo/UnoALaVez";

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
export function PasosCarga({ paso, alCambiar, contenidos, extras }: { paso: Paso; alCambiar: (p: Paso) => void; contenidos: Record<Paso, ReactNode | null>; /** Análisis propios del lugar elegido. */ extras: Resultado[] }) {
  const pasos = ORDEN.filter((p) => contenidos[p] !== null);
  // El análisis propio vale mientras no se elija un paso desde otra parte de la pantalla.
  const [extra, setExtra] = useState<{ nombre: string; paso: Paso } | null>(null);
  const abierto = extra?.paso === paso && extras.some((x) => x.nombre === extra.nombre) ? extra.nombre : null;
  return (
    <div id="pasos" className="scroll-mt-4">
      <UnoALaVez
        soloElegido
        rotulo="Análisis de la carga"
        mando={{
          elegido: abierto ?? PASOS[paso].nombre,
          alElegir: (nombre) => {
            const suyo = extras.some((x) => x.nombre === nombre);
            setExtra(suyo ? { nombre, paso } : null);
            if (!suyo) alCambiar(pasos.find((p) => PASOS[p].nombre === nombre) ?? 1);
          },
        }}
        resultados={[...pasos.map((p) => ({
          ...PASOS[p],
          contenido: (
            <div className="space-y-5">
              {p > 0 && <p className="rounded-md bg-cdmb-50 px-4 py-3 text-sm leading-relaxed text-stone-800 [print-color-adjust:exact]">{DESCRIPCION_PASO[p as Exclude<Paso, 0>]}</p>}
              {contenidos[p]}
            </div>
          ),
        })), ...extras]}
      />
    </div>
  );
}
