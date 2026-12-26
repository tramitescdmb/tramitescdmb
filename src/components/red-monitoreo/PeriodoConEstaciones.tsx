import { Suspense } from "react";
import { MUNICIPIOS } from "@/lib/red-monitoreo-satelite";
import { PeriodoMes } from "@/components/red-monitoreo/Satelite";

type Props = { ruta: string; mes: string; primero: string; ultimo: string; municipio?: string };
type Medir = (mes: string) => Promise<{ municipio?: string }[] | null>;

/** El periodo y el municipio en las pantallas que solo tienen municipio con estaciones: el que no registró ese mes va en gris. */
export function PeriodoConEstaciones({ medir, ...props }: Props & { medir: Medir }) {
  return (
    <Suspense key={`${props.mes}${props.municipio ?? ""}`} fallback={<PeriodoMes {...props} municipios={MUNICIPIOS.map((nombre) => ({ nombre }))} />}>
      <ConRegistro medir={medir} {...props} />
    </Suspense>
  );
}

async function ConRegistro({ medir, ...props }: Props & { medir: Medir }) {
  const filas = await medir(props.mes);
  const conDato = new Set(filas?.map((f) => f.municipio));
  // Si el IDEAM no responde no se apaga ninguno: no se sabe cuáles tienen dato.
  return <PeriodoMes {...props} municipios={MUNICIPIOS.map((nombre) => ({ nombre, sinDatos: Boolean(filas) && !conDato.has(nombre) }))} />;
}
