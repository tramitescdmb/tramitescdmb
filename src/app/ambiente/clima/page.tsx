import type { Metadata } from "next";
import { cifra, Entrada, Nota, PaginaAmbiente, SinDatos, Tarjeta } from "@/components/ambiente/PaginaAmbiente";
import { frenteANormal } from "@/lib/ambiente";
import { resumenLluvia } from "@/lib/ambiente-datos";
import { nombreMes, soloMes } from "@/lib/red-monitoreo-satelite-calculos";

export const metadata: Metadata = { title: "Clima" };

const contenido = async () => {
  const lluvia = await resumenLluvia();
  if (!lluvia) return <SinDatos />;
  const mayor = Math.max(lluvia.mm, lluvia.normal);
  const barras = [
    { rotulo: `Llovió en ${nombreMes(lluvia.mes)}`, mm: lluvia.mm, color: "#2f8fd0" },
    { rotulo: `Lo normal en ${soloMes(lluvia.mes)}`, mm: lluvia.normal, color: "#a9bccb" },
  ];
  return (
    <>
      <Entrada>La lluvia de {nombreMes(lluvia.mes)} en los 13 municipios de la CDMB, frente a lo que llueve normalmente en ese mes.</Entrada>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <Tarjeta className="sm:p-7">
          <p className="text-3xl font-bold tracking-tight text-cdmb-900 sm:text-4xl">{frenteANormal(lluvia.mm, lluvia.normal)}</p>
          <dl className="mt-7 space-y-6">
            {barras.map((b) => (
              <div key={b.rotulo}>
                <dt className="text-base text-stone-600">{b.rotulo}</dt>
                <dd className="mt-1.5 flex items-center gap-3">
                  <span className="h-9 rounded-r-md" style={{ width: `${(b.mm / mayor) * 75}%`, background: b.color }} aria-hidden />
                  <span className="flex-none whitespace-nowrap text-right text-2xl font-semibold tabular-nums text-stone-900">{cifra(b.mm)} mm</span>
                </dd>
              </div>
            ))}
          </dl>
        </Tarjeta>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ambiente/img/clima.svg" alt="" className="w-full rounded-xl" />
          <Nota>Un milímetro (mm) de lluvia es un litro de agua sobre cada metro cuadrado de terreno.</Nota>
          <Nota>«Lo normal» es el promedio de lluvia de ese mes entre 1991 y 2020.</Nota>
          <Nota>Es una estimación del satélite de la NASA para toda la jurisdicción, ajustada con los promedios del IDEAM, el Instituto de Hidrología, Meteorología y Estudios Ambientales.</Nota>
        </div>
      </div>
    </>
  );
};

export default function ClimaPage() {
  return <PaginaAmbiente modulo="clima" titulo="Lluvia del mes" contenido={contenido} />;
}
